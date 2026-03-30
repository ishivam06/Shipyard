import "dotenv/config";
import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { generate } from "./util/generateId";
import { getAllFiles } from "./util/pathUtils";
import { uploadFile } from "./util/ulpoadFile";
import simpleGit from "simple-git";
import fs from "fs";
import path from "path";
import { createClient } from "redis";

// Configuration
const PORT = parseInt(process.env.PORT || "3000", 10);
const MAX_DEPLOYMENTS_PER_HOUR = parseInt(process.env.MAX_DEPLOYMENTS_PER_HOUR || "10", 10);
const GIT_CLONE_TIMEOUT = parseInt(process.env.GIT_CLONE_TIMEOUT || "300000", 10); // 5 minutes default
const CLEANUP_DELAY = parseInt(process.env.CLEANUP_DELAY || "3600000", 10); // 1 hour default

// Redis client
const redisClient = createClient({
  url: process.env.REDIS_URL,
});

// Track active deployments for cleanup
const activeDeployments = new Map<string, { dir: string; timestamp: number }>();

// Rate limiter for deploy endpoint
const deployLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: MAX_DEPLOYMENTS_PER_HOUR,
  message: {
    error: "Too many deployment requests. Please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Validates a Git repository URL
 */
function isValidGitUrl(url: string): boolean {
  // Basic validation - allows https, ssh, and git protocols
  const gitUrlPattern = /^(https?|git|ssh):\/\/[\w\-._~:/?#\[\]@!$&'()*+,;=%]+$/;
  const gitSshPattern = /^[\w\-]+@[\w\-]+:[\w\-./]+$/;
  
  if (!url || url.length > 500) {
    return false;
  }
  
  // Check for path traversal attempts
  if (url.includes("..") || url.includes("//")) {
    return false;
  }
  
  return gitUrlPattern.test(url) || gitSshPattern.test(url);
}

/**
 * Cleans up a deployment directory after a delay
 */
function scheduleCleanup(id: string, dir: string): void {
  setTimeout(() => {
    try {
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
        console.log(`Cleaned up deployment directory: ${dir}`);
        activeDeployments.delete(id);
      }
    } catch (err) {
      console.error(`Error cleaning up directory ${dir}:`, err);
    }
  }, CLEANUP_DELAY);
}

/**
 * Clones a Git repository with timeout
 */
async function cloneRepository(repoUrl: string, dir: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const git = simpleGit({
      timeout: {
        block: GIT_CLONE_TIMEOUT,
      },
    });

    let childProcess: any = null;

    const timeoutId = setTimeout(() => {
      if (childProcess) {
        childProcess.kill("SIGKILL");
      }
      reject(new Error(`Git clone timed out after ${GIT_CLONE_TIMEOUT / 1000} seconds`));
    }, GIT_CLONE_TIMEOUT);

    git.outputHandler((_, process) => {
      childProcess = process;
    });

    git.clone(repoUrl, dir, ["--depth", "1"], (err) => {
      clearTimeout(timeoutId);
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
  });
}

async function startServer() {
  try {
    // Connect to Redis with retry logic
    redisClient.on("error", (err) => console.error("Redis Client Error:", err));
    redisClient.on("connect", () => console.log("Redis client connected"));
    
    await redisClient.connect();
  } catch (err) {
    console.error("Failed to connect to Redis:", err);
    process.exit(1);
  }

  const app = express();
  
  // Middleware
  app.use(cors());
  app.use(express.json({ limit: "1mb" })); // Limit JSON body size

  // Request logging middleware
  app.use((req: Request, res: Response, next: NextFunction) => {
    const start = Date.now();
    res.on("finish", () => {
      const duration = Date.now() - start;
      console.log(`${req.method} ${req.path} ${res.statusCode} - ${duration}ms`);
    });
    next();
  });

  /**
   * Health check endpoint
   */
  app.get("/health", (req: Request, res: Response) => {
    res.status(200).json({
      status: "healthy",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      activeDeployments: activeDeployments.size,
    });
  });

  /**
   * Deploy endpoint
   */
  app.post("/deploy", deployLimiter, async (req: Request, res: Response) => {
    const requestId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    try {
      const { repoUrl } = req.body;

      // Validate input
      if (!repoUrl) {
        return res.status(400).json({ error: "repoUrl is required" });
      }

      if (!isValidGitUrl(repoUrl)) {
        return res.status(400).json({ 
          error: "Invalid repository URL. Please provide a valid Git repository URL." 
        });
      }

      const id = generate();
      const dir = path.join(process.cwd(), "output", id);

      console.log(`[Deploy ${id}] Starting deployment for: ${repoUrl}`);

      // Create directory
      fs.mkdirSync(dir, { recursive: true });

      // Update status
      await redisClient.hSet("status", id, "cloning");

      // Clone repository with timeout
      console.log(`[Deploy ${id}] Cloning repository...`);
      await cloneRepository(repoUrl, dir);
      console.log(`[Deploy ${id}] Repository cloned successfully`);

      // Get all files (excludes .git and node_modules)
      const files = getAllFiles(dir);
      console.log(`[Deploy ${id}] Found ${files.length} files to upload`);

      // Update status
      await redisClient.hSet("status", id, "uploading");

      // Upload files to S3
      console.log(`[Deploy ${id}] Uploading files to S3...`);
      await Promise.all(
        files.map((file) =>
          uploadFile(`${id}/${file.relativePath}`, file.fullPath)
        )
      );
      console.log(`[Deploy ${id}] Files uploaded successfully`);

      // Schedule cleanup
      activeDeployments.set(id, { dir, timestamp: Date.now() });
      scheduleCleanup(id, dir);

      // Push to build queue
      await redisClient.lPush("build-queue", id);
      await redisClient.hSet("status", id, "queued");

      console.log(`[Deploy ${id}] Deployment queued successfully`);

      res.json({ 
        id,
        message: "Deployment initiated successfully",
        status: "queued"
      });

    } catch (err: any) {
      console.error(`[Deploy ${requestId}] Error:`, err);
      
      // Clean up on error
      const id = req.body.id;
      if (id && activeDeployments.has(id)) {
        const deployment = activeDeployments.get(id)!;
        try {
          if (fs.existsSync(deployment.dir)) {
            fs.rmSync(deployment.dir, { recursive: true, force: true });
          }
        } catch (cleanupErr) {
          console.error(`Error cleaning up after failure:`, cleanupErr);
        }
        activeDeployments.delete(id);
      }

      // Update status to failed if we have an id
      if (err.message?.includes("timed out")) {
        return res.status(408).json({ error: "Repository clone timed out. Please try again." });
      }

      res.status(500).json({ 
        error: "Deployment failed",
        details: process.env.NODE_ENV === "development" ? err.message : undefined
      });
    }
  });

  /**
   * Status check endpoint
   */
  app.get("/status", async (req: Request, res: Response) => {
    try {
      const id = req.query.id as string;

      if (!id) {
        return res.status(400).json({ error: "Deployment ID is required" });
      }

      // Validate ID format
      if (!/^[a-zA-Z0-9\-]+$/.test(id)) {
        return res.status(400).json({ error: "Invalid deployment ID format" });
      }

      const status = await redisClient.hGet("status", id);

      if (!status) {
        return res.status(404).json({ error: "Deployment not found" });
      }

      res.json({
        id,
        status,
      });

    } catch (err: any) {
      console.error("Error fetching status:", err);
      res.status(500).json({ error: "Failed to fetch deployment status" });
    }
  });

  /**
   * List active deployments endpoint
   */
  app.get("/deployments", (req: Request, res: Response) => {
    const deployments = Array.from(activeDeployments.entries()).map(([id, data]) => ({
      id,
      directory: data.dir,
      startedAt: new Date(data.timestamp).toISOString(),
    }));

    res.json({
      count: deployments.length,
      deployments,
    });
  });

  // Error handling middleware
  app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
    console.error("Unhandled error:", err);
    res.status(500).json({ error: "Internal server error" });
  });

  // 404 handler
  app.use((req: Request, res: Response) => {
    res.status(404).json({ error: "Endpoint not found" });
  });

  const server = app.listen(PORT, () => {
    console.log(`UploadServer listening on port ${PORT}`);
    console.log(`Health check: http://localhost:${PORT}/health`);
    console.log(`Rate limit: ${MAX_DEPLOYMENTS_PER_HOUR} deployments per hour`);
  });

  /**
   * Graceful shutdown
   */
  process.on("SIGTERM", async () => {
    console.log("SIGTERM received. Shutting down gracefully...");
    server.close(async () => {
      await redisClient.quit();
      console.log("Server closed");
      process.exit(0);
    });
  });

  process.on("SIGINT", async () => {
    console.log("SIGINT received. Shutting down gracefully...");
    server.close(async () => {
      await redisClient.quit();
      console.log("Server closed");
      process.exit(0);
    });
  });
}

// Start the server
startServer().catch(err => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
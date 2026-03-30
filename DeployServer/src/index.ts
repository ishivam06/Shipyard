import { createClient } from "redis";
import { copyFinalDist, downloadS3Folder } from "./aws";
import { buildProject } from "./utils";

// Configuration
const MAX_CONCURRENT_WORKERS = parseInt(process.env.MAX_CONCURRENT_WORKERS || "3", 10);
const RECONNECT_INTERVAL = 5000; // 5 seconds

// State management
let isShuttingDown = false;
let activeWorkers = 0;
let subscriber: ReturnType<typeof createClient>;
let publisher: ReturnType<typeof createClient>;

/**
 * Creates and connects a Redis client with retry logic
 */
async function createRedisClient() {
  const client = createClient({
    url: process.env.REDIS_URL,
  });

  client.on("error", (err) => console.error("Redis Client Error:", err));
  client.on("connect", () => console.log("Redis client connected"));
  client.on("reconnecting", () => console.log("Redis client reconnecting"));
  client.on("end", () => console.log("Redis client connection closed"));

  await client.connect();
  return client;
}

/**
 * Updates the deployment status in Redis
 */
async function updateStatus(id: string, status: string): Promise<void> {
  try {
    await publisher.hSet("status", id, status);
    console.log(`Status updated for ${id}: ${status}`);
  } catch (err) {
    console.error(`Failed to update status for ${id}:`, err);
  }
}

/**
 * Processes a single deployment job
 */
async function processJob(id: string): Promise<void> {
  console.log(`Processing deployment: ${id} (Active workers: ${activeWorkers})`);
  
  try {
    // Step 1: Download files from S3 / R2
    console.log(`[${id}] Step 1/4: Downloading files from S3...`);
    await downloadS3Folder(`output/${id}`);
    console.log(`[${id}] Files downloaded successfully`);

    // Step 2: Build project
    console.log(`[${id}] Step 2/4: Building project...`);
    await buildProject(id);
    console.log(`[${id}] Build completed successfully`);

    // Step 3: Copy dist to final location
    console.log(`[${id}] Step 3/4: Uploading dist files...`);
    await copyFinalDist(id);
    console.log(`[${id}] Dist files uploaded successfully`);

    // Step 4: Update status
    console.log(`[${id}] Step 4/4: Updating status...`);
    await updateStatus(id, "deployed");

    console.log(`Deployment completed: ${id}`);
  } catch (err) {
    console.error(`Error processing deployment ${id}:`, err);
    await updateStatus(id, "failed");
    throw err;
  } finally {
    activeWorkers--;
    console.log(`Worker released for ${id}. Active workers: ${activeWorkers}`);
  }
}

/**
 * Main worker loop that processes jobs from the queue
 */
async function workerLoop(): Promise<void> {
  while (!isShuttingDown) {
    // Check if we can spawn more workers
    if (activeWorkers >= MAX_CONCURRENT_WORKERS) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      continue;
    }

    try {
      // Wait for a job from the queue (blocking pop with timeout)
      const res = await subscriber.brPop("build-queue", 5);

      if (!res || !res.element) {
        // No job available, continue checking
        continue;
      }

      const id = res.element;
      activeWorkers++;

      // Update status to building
      await updateStatus(id, "building");

      // Process the job (don't await - let it run concurrently)
      processJob(id).catch(err => {
        console.error(`Job ${id} failed:`, err);
      });

    } catch (err) {
      if (isShuttingDown) break;
      console.error("Error in worker loop:", err);
      await new Promise(resolve => setTimeout(resolve, RECONNECT_INTERVAL));
    }
  }

  console.log("Worker loop stopped");
}

/**
 * Graceful shutdown handler
 */
async function gracefulShutdown(signal: string): Promise<void> {
  console.log(`\nReceived ${signal}. Initiating graceful shutdown...`);
  isShuttingDown = true;

  console.log(`Waiting for ${activeWorkers} active workers to complete...`);
  
  // Wait for active workers to finish (with timeout)
  const shutdownTimeout = 30000; // 30 seconds
  const startTime = Date.now();
  
  while (activeWorkers > 0 && Date.now() - startTime < shutdownTimeout) {
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  if (activeWorkers > 0) {
    console.warn(`Force shutdown: ${activeWorkers} workers still active`);
  }

  // Close Redis connections
  try {
    await subscriber.quit();
    await publisher.quit();
    console.log("Redis connections closed");
  } catch (err) {
    console.error("Error closing Redis connections:", err);
  }

  console.log("Graceful shutdown completed");
  process.exit(0);
}

/**
 * Main initialization function
 */
async function main(): Promise<void> {
  console.log("Starting DeployServer worker...");
  console.log(`Max concurrent workers: ${MAX_CONCURRENT_WORKERS}`);

  try {
    // Initialize Redis clients
    subscriber = await createRedisClient();
    publisher = await createRedisClient();

    // Set up graceful shutdown handlers
    process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
    process.on("SIGINT", () => gracefulShutdown("SIGINT"));

    // Handle uncaught errors
    process.on("uncaughtException", (err) => {
      console.error("Uncaught Exception:", err);
      gracefulShutdown("uncaughtException");
    });

    process.on("unhandledRejection", (reason, promise) => {
      console.error("Unhandled Rejection at:", promise, "reason:", reason);
    });

    console.log("Worker started, waiting for jobs...");
    
    // Start the worker loop
    await workerLoop();

  } catch (err) {
    console.error("Failed to start worker:", err);
    process.exit(1);
  }
}

// Start the application
main().catch(err => {
  console.error("Fatal error:", err);
  process.exit(1);
});
import express, { Request, Response } from "express";
import { S3 } from "aws-sdk";

// Configuration
const PORT = parseInt(process.env.PORT || "3001", 10);
const BUCKET_NAME = process.env.S3_BUCKET || "vercel";
const CACHE_MAX_AGE = parseInt(process.env.CACHE_MAX_AGE || "31536000", 10); // 1 year default

// S3 Client configuration
const s3 = new S3({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  endpoint: process.env.S3_ENDPOINT,
  s3ForcePathStyle: true,
  signatureVersion: "v4",
});

const app = express();

/**
 * Determines the content type based on file extension
 * @param filePath - The file path
 * @returns The MIME type
 */
function getContentType(filePath: string): string {
  const ext = filePath.split(".").pop()?.toLowerCase() || "";
  
  const contentTypeMap: { [key: string]: string } = {
    // HTML
    "html": "text/html",
    "htm": "text/html",
    // CSS
    "css": "text/css",
    "scss": "text/x-scss",
    "sass": "text/x-sass",
    // JavaScript/TypeScript
    "js": "application/javascript",
    "mjs": "application/javascript",
    "jsx": "application/javascript",
    "ts": "application/typescript",
    "tsx": "application/typescript",
    // JSON and XML
    "json": "application/json",
    "xml": "application/xml",
    "xsl": "application/xml",
    "xslt": "application/xslt+xml",
    // Images
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "gif": "image/gif",
    "svg": "image/svg+xml",
    "ico": "image/x-icon",
    "webp": "image/webp",
    "avif": "image/avif",
    "bmp": "image/bmp",
    // Fonts
    "woff": "font/woff",
    "woff2": "font/woff2",
    "ttf": "font/ttf",
    "eot": "application/vnd.ms-fontobject",
    "otf": "font/otf",
    // Documents
    "pdf": "application/pdf",
    "txt": "text/plain",
    "csv": "text/csv",
    "md": "text/markdown",
    // Archives
    "zip": "application/zip",
    "gz": "application/gzip",
    // WebAssembly
    "wasm": "application/wasm",
    // Manifest
    "webmanifest": "application/manifest+json",
    "map": "application/json",
  };

  return contentTypeMap[ext] || "application/octet-stream";
}

/**
 * Determines if a file should have immutable caching
 * Generally, files with hashes in their names can be cached indefinitely
 */
function isImmutableFile(filePath: string): boolean {
  // Check for common hash patterns in filenames
  const hashPatterns = [
    /\.[a-f0-9]{8}\./,      // .abc12345.
    /\.[a-f0-9]{20}\./,     // .abc12345678901234567.
    /^static\//,            // static/ directory
    /^assets\//,            // assets/ directory
  ];
  
  return hashPatterns.some(pattern => pattern.test(filePath));
}

/**
 * Extracts the deployment ID from the hostname
 * Expected format: {id}.{domain}.{tld}
 */
function extractDeploymentId(hostname: string): string | null {
  const parts = hostname.split(".");
  if (parts.length >= 1) {
    return parts[0];
  }
  return null;
}

/**
 * Health check endpoint
 */
app.get("/health", (req: Request, res: Response) => {
  res.status(200).json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

/**
 * Main catch-all route for serving static files
 */
app.get("/*", async (req: Request, res: Response) => {
  const requestId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  
  try {
    const host = req.hostname;
    const filePath = req.path;
    
    // Extract deployment ID from hostname
    const id = extractDeploymentId(host);
    if (!id) {
      res.status(400).send("Invalid hostname format");
      return;
    }

    // Build the S3 key
    const s3Key = `dist/${id}${filePath}`;

    // Check if file exists and get its metadata
    let headResponse;
    let actualKey = s3Key;
    
    try {
      headResponse = await s3.headObject({
        Bucket: BUCKET_NAME,
        Key: s3Key,
      }).promise();
    } catch (err: any) {
      if (err.code === "NotFound" || err.code === "404") {
        // Try index.html for directory requests
        if (filePath.endsWith("/")) {
          const indexKey = `dist/${id}${filePath}index.html`;
          try {
            headResponse = await s3.headObject({
              Bucket: BUCKET_NAME,
              Key: indexKey,
            }).promise();
            actualKey = indexKey;
          } catch {
            res.status(404).send("Not Found");
            return;
          }
        } else {
          res.status(404).send("Not Found");
          return;
        }
      } else {
        throw err;
      }
    }

    // Get the object from S3
    const contents = await s3.getObject({
      Bucket: BUCKET_NAME,
      Key: actualKey,
    }).promise();

    // Determine content type
    const contentType = getContentType(filePath);
    
    // Set response headers
    res.set("Content-Type", contentType);
    
    // Set cache control headers
    if (isImmutableFile(filePath)) {
      res.set("Cache-Control", `public, max-age=${CACHE_MAX_AGE}, immutable`);
    } else {
      res.set("Cache-Control", "public, max-age=0, must-revalidate");
    }
    
    // Set ETag if available from S3
    if (headResponse?.ETag) {
      res.set("ETag", headResponse.ETag);
    }
    
    // Set last modified if available
    if (headResponse?.LastModified) {
      res.set("Last-Modified", headResponse.LastModified.toUTCString());
    }

    // Send the response
    res.send(contents.Body);

  } catch (err: any) {
    console.error(`[Request ${requestId}] Error:`, err);
    
    // Don't expose internal errors to clients
    if (err.code === "NoSuchKey" || err.code === "404") {
      res.status(404).send("Not Found");
    } else {
      res.status(500).send("Internal Server Error");
    }
  }
});

/**
 * 404 handler for non-GET requests
 */
app.all("*", (req: Request, res: Response) => {
  res.status(405).send("Method Not Allowed");
});

/**
 * Error handling middleware
 */
app.use((err: Error, req: Request, res: Response, next: any) => {
  console.error("Unhandled error:", err);
  res.status(500).send("Internal Server Error");
});

/**
 * Start the server
 */
const server = app.listen(PORT, () => {
  console.log(`RequestHandlerServer listening on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
});

/**
 * Graceful shutdown handler
 */
process.on("SIGTERM", () => {
  console.log("SIGTERM received. Shutting down gracefully...");
  server.close(() => {
    console.log("Server closed");
    process.exit(0);
  });
});

process.on("SIGINT", () => {
  console.log("SIGINT received. Shutting down gracefully...");
  server.close(() => {
    console.log("Server closed");
    process.exit(0);
  });
});
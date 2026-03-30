import { S3 } from "aws-sdk";
import fs from "fs";
import path from "path";

const s3 = new S3({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  endpoint: process.env.S3_ENDPOINT,
  s3ForcePathStyle: true,
  signatureVersion: "v4",
});

/**
 * Determines the content type based on file extension
 * @param filePath - The file path
 * @returns The MIME type
 */
function getContentType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  
  const contentTypeMap: { [key: string]: string } = {
    ".html": "text/html",
    ".htm": "text/html",
    ".css": "text/css",
    ".js": "application/javascript",
    ".jsx": "application/javascript",
    ".ts": "application/typescript",
    ".tsx": "application/typescript",
    ".json": "application/json",
    ".xml": "application/xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".eot": "application/vnd.ms-fontobject",
    ".otf": "font/otf",
    ".txt": "text/plain",
    ".pdf": "application/pdf",
    ".zip": "application/zip",
  };

  return contentTypeMap[ext] || "application/octet-stream";
}

/**
 * Uploads a file to S3 using streams for memory efficiency
 * @param key - The S3 key (destination path)
 * @param localFilePath - The local file path to upload
 */
export const uploadFile = async (key: string, localFilePath: string): Promise<void> => {
  // Normalize path separators for S3 key
  const normalizedKey = key.replace(/\\/g, "/");
  
  try {
    // Use createReadStream for memory efficiency instead of readFileSync
    const fileStream = fs.createReadStream(localFilePath);
    
    const response = await s3.upload({
      Body: fileStream,
      Bucket: "vercel",
      Key: normalizedKey,
      ContentType: getContentType(localFilePath),
    }).promise();
    
    console.log(`Uploaded: ${normalizedKey}`);
  } catch (err) {
    console.error(`Error uploading ${localFilePath}:`, err);
    throw err;
  }
};

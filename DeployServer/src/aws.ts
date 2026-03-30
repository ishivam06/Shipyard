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

const BUCKET_NAME = "vercel";

/**
 * Downloads all files from an S3 folder with the given prefix
 * @param prefix - The S3 prefix (folder path) to download
 */
export async function downloadS3Folder(prefix: string): Promise<void> {
  try {
    const allFiles = await s3.listObjectsV2({
      Bucket: BUCKET_NAME,
      Prefix: prefix,
    }).promise();

    if (!allFiles.Contents || allFiles.Contents.length === 0) {
      console.log(`No files found for prefix: ${prefix}`);
      return;
    }

    // Download files with concurrency limit to avoid overwhelming the system
    const CONCURRENCY_LIMIT = 5;
    for (let i = 0; i < allFiles.Contents.length; i += CONCURRENCY_LIMIT) {
      const batch = allFiles.Contents.slice(i, i + CONCURRENCY_LIMIT);
      await Promise.all(
        batch.map(async ({ Key }) => {
          if (!Key) return;
          
          const finalOutputPath = path.join(__dirname, Key);
          const dirName = path.dirname(finalOutputPath);
          
          // Ensure directory exists
          if (!fs.existsSync(dirName)) {
            fs.mkdirSync(dirName, { recursive: true });
          }

          // Use stream for memory efficiency
          await new Promise<void>((resolve, reject) => {
            const outputFile = fs.createWriteStream(finalOutputPath);
            s3.getObject({
              Bucket: BUCKET_NAME,
              Key,
            })
              .createReadStream()
              .pipe(outputFile)
              .on("finish", () => resolve())
              .on("error", (err) => reject(err));
          });
        })
      );
    }

    console.log(`Downloaded ${allFiles.Contents.length} files from ${prefix}`);
  } catch (err) {
    console.error(`Error downloading S3 folder ${prefix}:`, err);
    throw err;
  }
}

/**
 * Recursively gets all files in a directory (synchronous version for local filesystem)
 * @param folderPath - The folder path to scan
 * @returns Array of file paths
 */
export function getAllFiles(folderPath: string): string[] {
  let response: string[] = [];

  if (!fs.existsSync(folderPath)) {
    console.warn(`Folder does not exist: ${folderPath}`);
    return response;
  }

  const allFilesAndFolders = fs.readdirSync(folderPath);
  
  for (const file of allFilesAndFolders) {
    const fullFilePath = path.join(folderPath, file);
    if (fs.statSync(fullFilePath).isDirectory()) {
      response = response.concat(getAllFiles(fullFilePath));
    } else {
      response.push(fullFilePath);
    }
  }

  return response;
}

/**
 * Uploads all files from the dist folder to S3
 * @param id - The deployment ID
 */
export async function copyFinalDist(id: string): Promise<void> {
  const folderPath = path.join(__dirname, `output/${id}/dist`);
  
  if (!fs.existsSync(folderPath)) {
    throw new Error(`Dist folder not found for id: ${id}`);
  }

  const allFiles = getAllFiles(folderPath);
  
  if (allFiles.length === 0) {
    throw new Error(`No files found in dist folder for id: ${id}`);
  }

  console.log(`Uploading ${allFiles.length} files for deployment ${id}`);

  // Upload with concurrency limit
  const CONCURRENCY_LIMIT = 5;
  for (let i = 0; i < allFiles.length; i += CONCURRENCY_LIMIT) {
    const batch = allFiles.slice(i, i + CONCURRENCY_LIMIT);
    await Promise.all(
      batch.map(file => 
        uploadFile(`dist/${id}/` + file.slice(folderPath.length + 1), file)
      )
    );
  }

  console.log(`Successfully uploaded ${allFiles.length} files for deployment ${id}`);
}

/**
 * Uploads a single file to S3
 * @param fileName - The S3 key (destination path)
 * @param localFilePath - The local file path to upload
 */
async function uploadFile(fileName: string, localFilePath: string): Promise<void> {
  // Normalize path separators for S3 key
  const normalizedKey = fileName.replace(/\\/g, "/");
  
  try {
    const response = await s3.upload({
      Body: fs.createReadStream(localFilePath), // Use stream for memory efficiency
      Bucket: BUCKET_NAME,
      Key: normalizedKey,
      ContentType: getContentType(localFilePath),
    }).promise();
    
    console.log(`Uploaded: ${normalizedKey} -> ${response.Location}`);
  } catch (err) {
    console.error(`Error uploading ${localFilePath}:`, err);
    throw err;
  }
}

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
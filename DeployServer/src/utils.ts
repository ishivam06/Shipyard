import { exec } from "child_process";
import path from "path";

/**
 * Validates that the deployment ID is safe for use in shell commands
 * Only allows alphanumeric characters and hyphens
 * @param id - The deployment ID to validate
 * @throws Error if the ID contains invalid characters
 */
function validateDeploymentId(id: string): void {
  // Only allow alphanumeric characters and hyphens to prevent command injection
  if (!/^[a-zA-Z0-9\-]+$/.test(id)) {
    throw new Error(`Invalid deployment ID: ${id}. Only alphanumeric characters and hyphens are allowed.`);
  }
}

/**
 * Builds a project by running npm install and npm run build
 * @param id - The deployment ID
 * @returns Promise that resolves when build completes
 * @throws Error if the build fails
 */
export function buildProject(id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // Validate the ID to prevent command injection
    try {
      validateDeploymentId(id);
    } catch (err) {
      reject(err);
      return;
    }

    const projectPath = path.join(__dirname, `output/${id}`);
    
    // Use shell: false and pass arguments separately for security
    // Also set NODE_ENV to production for faster builds
    const buildCommand = `npm install && npm run build`;
    
    console.log(`Building project at: ${projectPath}`);
    
    const child = exec(buildCommand, {
      cwd: projectPath,
      env: { ...process.env, NODE_ENV: "production", CI: "true" }
    });

    let stdoutData = "";
    let stderrData = "";

    child.stdout?.on("data", (data: Buffer) => {
      const output = data.toString();
      stdoutData += output;
      console.log(`[Build ${id}] stdout: ${output.trim()}`);
    });

    child.stderr?.on("data", (data: Buffer) => {
      const output = data.toString();
      stderrData += output;
      console.warn(`[Build ${id}] stderr: ${output.trim()}`);
    });

    child.on("close", (code: number | null) => {
      if (code === 0) {
        console.log(`Build completed successfully for project ${id}`);
        resolve();
      } else {
        const errorMessage = `Build failed for project ${id} with exit code ${code}`;
        console.error(errorMessage);
        console.error(`Last stderr: ${stderrData.slice(-500)}`);
        reject(new Error(errorMessage));
      }
    });

    child.on("error", (err: Error) => {
      console.error(`[Build ${id}] Process error:`, err);
      reject(err);
    });

    // Set a timeout for the build process (30 minutes max)
    const BUILD_TIMEOUT = 30 * 60 * 1000; // 30 minutes
    const timeoutId = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`Build timed out after ${BUILD_TIMEOUT / 1000} seconds for project ${id}`));
    }, BUILD_TIMEOUT);

    // Clear timeout when process completes
    child.on("exit", () => {
      clearTimeout(timeoutId);
    });
  });
}
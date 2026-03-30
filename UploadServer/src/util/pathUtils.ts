import fs from "fs";
import path from "path";

export const getAllFiles = (
    folderPath: string,
    basePath: string = folderPath ) => {
    let response: { fullPath: string; relativePath: string }[] = [];

    const items = fs.readdirSync(folderPath);

    items.forEach((item) => {
        const fullPath = path.join(folderPath, item);

        if (
            fullPath.includes(".git") ||
            fullPath.includes("node_modules")
        ) {
            return;
        }

        if (fs.statSync(fullPath).isDirectory()) {
            response = response.concat(getAllFiles(fullPath, basePath));
        } else {
            response.push({
                fullPath,
                relativePath: path.relative(basePath, fullPath),
            });
        }
    });

    return response;
};
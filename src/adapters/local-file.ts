/**
 * @file src/adapters/local-file.ts
 * 
 * ## Summary
 * The I/O adapter responsible for reading token files from the local filesystem using Bun's native APIs.
 * It handles file discovery, concurrent JSON parsing, and metadata extraction (Brand, Tier).
 * 
 * ## Responsibilities
 * - Recursively find `.json` files in the tokens directory using optimized recursive scanning.
 * - Parse JSON content concurrently using `Bun.file(path).json()`.
 * - Infer **Brand** and **Tier** from directory path hierarchy.
 * - Provide a list of available brands via high-speed directory listing.
 */

import { readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import type { Tier } from "../core/types";

/**
 * Represents a normalized token file structure ready for ingestion.
 */
export interface TokenFile {
  /** The relative path to the source file. */
  source: string;
  /** The parsed JSON content of the token file. */
  content: any;
  /** The brand identifier inferred from the directory structure. */
  brand: string;
  /** The architectural tier (Shared, Core, Semantic, Component). */
  tier: Tier;
}

/**
 * Recursively finds all JSON files in a directory using an optimized asynchronous walker.
 * 
 * @param dir - The absolute or relative path to the directory to scan.
 * @returns A promise resolving to an array of absolute file paths.
 */
async function getJsonFiles(dir: string): Promise<string[]> {
  const dirents = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    dirents.map((dirent) => {
      const res = join(dir, dirent.name);
      return dirent.isDirectory() ? getJsonFiles(res) : res;
    })
  );
  return Array.prototype.concat(...files).filter((f) => f.endsWith(".json"));
}

/**
 * Reads and categorizes all token files concurrently using Bun's native File I/O.
 * Implements Phase 2 concurrency refactor for multi-brand ingestion.
 * 
 * @param dir - The root tokens directory (default: 'tokens').
 * @returns A promise resolving to an array of TokenFile objects.
 */
export async function readLocalTokens(dir: string = "tokens"): Promise<TokenFile[]> {
  const filePaths = await getJsonFiles(dir);

  /**
   * Processes a single file path, parsing its content and inferring metadata.
   * 
   * @param filePath - Absolute path to the token file.
   * @returns A promise resolving to a TokenFile object.
   */
  const processFile = async (filePath: string): Promise<TokenFile> => {
    const file = Bun.file(filePath);
    const content = await file.json();
    const relativePath = relative(dir, filePath);
    const parts = relativePath.split(sep);

    let brand = "shared";
    let tier: Tier = "shared";

    // Brand Detection: tokens/brands/{brandName}/...
    if (parts[0] === "brands" && parts.length > 1) {
      brand = parts[1];
    }

    // Tier Detection (Strict Folder-Based Inference)
    if (parts.includes("core")) {
      tier = "core";
    } else if (parts.includes("semantic")) {
      tier = "semantic";
    } else if (parts.includes("components") || parts.includes("component")) {
      tier = "component";
    } else if (parts.includes("global") || parts.includes("shared")) {
      tier = "shared";
    } else {
      // Default to core with a runtime warning if hierarchy is ambiguous
      tier = "core";
      console.warn(`[Synapse] Warning: Ambiguous tier for '${relativePath}'. Defaulting to 'core'.`);
    }

    return { source: relativePath, content, brand, tier };
  };

  // Phase 2: Parallelize ingestion across all detected files
  return Promise.all(filePaths.map(processFile));
}

/**
 * Discovers available brands by scanning the 'tokens/brands' directory.
 * Optimized for Bun's runtime.
 * 
 * @param dir - The directory where brand folders are stored.
 * @returns A promise resolving to an array of unique brand names.
 */
export async function getAvailableBrands(dir: string = "tokens/brands"): Promise<string[]> {
  try {
    const dirents = await readdir(dir, { withFileTypes: true });
    return dirents
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
  } catch (error) {
    // Return empty array if brands directory doesn't exist
    return [];
  }
}

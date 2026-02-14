/**
 * @file src/adapters/local-file.ts
 *
 * ## Summary
 * The I/O adapter responsible for reading token files from the local filesystem.
 * It handles file discovery, JSON parsing, and initial metadata extraction (Brand, Tier) based on directory structure.
 *
 * ## Responsibilities
 * - Recursively find `.json` files in the tokens directory.
 * - Parse JSON content.
 * - Infer **Brand** from directory path (`tokens/brands/<brand-name>`).
 * - Infer **Tier** from directory path (`core`, `semantic`, `component`, `shared`).
 * - Provide list of available brands.
 *
 * ## Inputs
 * - `dir`: The root directory to scan (default: 'tokens').
 *
 * ## Outputs
 * - Array of raw file objects `{ source, content, brand, tier }`.
 *
 * ## Side Effects
 * - File system reads.
 *
 * ## Error Behavior
 * - Warns if a file is outside strictly known tier folders.
 * - Returns empty lists on errors (e.g., directory missing).
 *
 * ## Dependencies
 * - `fs-extra`: For filesystem operations.
 * - `path`: For path manipulation.
 * - `../core/types`: Tier type.
 *
 * ## Technical Docs
 * `readLocalTokens` uses `getJsonFiles` (recursive readdir) to get all paths.
 * It splits the path to check for keywords:
 * - `brands/X` -> Brand = X
 * - `core` -> Tier = Core
 * - `global` or `shared` -> Tier = Shared
 * - `semantic` -> Tier = Semantic
 * - `component` -> Tier = Component
 *
 * ## Layman’s Terms
 * The "Reader". It looks at your `tokens/` folder, finds all the JSON files, and figures out
 * "This file belongs to Brand A" and "This file contains Core tokens" just by looking at where the file is.
 *
 * ## Visual Flow
 * [FileSystem] -> [readLocalTokens] -> [List of File Objects] -> [Ingestion Loop]
 */

import fs from 'fs-extra';
import path from 'path';
import { Tier } from '../core/types';

/**
 * Recursively finds all JSON files in a directory.
 *
 * @param dir - The directory to search.
 * @returns Array of absolute file paths.
 */
async function getJsonFiles(dir: string): Promise<string[]> {
  const dirents = await fs.readdir(dir, { withFileTypes: true });
  const files = await Promise.all(dirents.map((dirent) => {
    const res = path.resolve(dir, dirent.name);
    return dirent.isDirectory() ? getJsonFiles(res) : res;
  }));
  return Array.prototype.concat(...files).filter(f => f.endsWith('.json'));
}

/**
 * Reads and categorizes all token files from the local file system.
 * Implements strict folder-based tier and brand detection.
 *
 * @param dir - The root tokens directory.
 * @returns Array of file objects with parsed content and inferred metadata.
 */
export async function readLocalTokens(dir: string = 'tokens') {
  const tokenFiles = await getJsonFiles(dir);
  const tokens: any[] = [];

  for (const filePath of tokenFiles) {
      const content = await fs.readJson(filePath);
      const relativePath = path.relative(dir, filePath);
      const parts = relativePath.split(path.sep);
      
      let brand = 'shared';
      let tier: Tier = 'shared';

      // Brand Detection
      if (parts[0] === 'brands' && parts.length > 1) {
          brand = parts[1];
      }

      // Tier Detection (Strict)
      if (parts.includes('core')) {
          tier = 'core';
      } else if (parts.includes('semantic')) {
          tier = 'semantic';
      } else if (parts.includes('components') || parts.includes('component')) {
          tier = 'component';
      } else if (parts.includes('global')) {
          // Legacy support: map 'global' folder to 'shared' tier
          tier = 'shared';
      } else if (parts.includes('shared')) {
          tier = 'shared';
      } else {
          // Default logic/Warning
          tier = 'core';
          console.warn(`Warning: File '${relativePath}' is outside of strict tier folders. Defaulting to 'core'.`);
      }

      tokens.push({ source: relativePath, content, brand, tier });
  }
  return tokens;
}

/**
 * Discovers available brands by listing subdirectories in `tokens/brands`.
 *
 * @param dir - The brands directory.
 * @returns Array of brand names.
 */
export async function getAvailableBrands(dir: string = 'tokens/brands'): Promise<string[]> {
    try {
        if (!await fs.pathExists(dir)) return [];
        const dirents = await fs.readdir(dir, { withFileTypes: true });
        return dirents
            .filter(d => d.isDirectory())
            .map(d => d.name);
    } catch (e) {
        return [];
    }
}
/**
 * @file src/core/normalizer.ts
 *
 * ## Summary
 * Responsible for flattening arbitrary JSON token structures into a linear list of `SynapseToken` objects.
 * Handles different token formats including W3C Design Tokens, legacy formats, and implicit/primitive definitions.
 *
 * ## Responsibilities
 * - Traverse nested JSON objects.
 * - Identify token nodes vs groups.
 * - Generate consistent names and IDs based on path nesting.
 * - Extract metadata (type, description, extensions).
 * - Normalize values into string format.
 *
 * ## Inputs
 * - `raw`: The raw JSON object from a token file.
 * - `parentPath`: Recursion path state.
 * - `forcedTier`: (Optional) Tier to apply to all discovered tokens.
 *
 * ## Outputs
 * - Array of `SynapseToken` objects.
 *
 * ## Side Effects
 * - None (pure function).
 *
 * ## Error Behavior
 * - Returns empty array for invalid inputs.
 * - Skips special keys like `$description`.
 *
 * ## Dependencies
 * - `./types`: SynapseToken, TokenType, Tier.
 * - `./infer`: For type inference during normalization.
 *
 * ## Technical Docs
 * Recursive function `normalizeTokens`.
 * 1. Checks if current node is a token (has `$value` or `value`).
 *    If yes, creates a `SynapseToken`.
 * 2. If not, iterates over keys and recurses.
 * 3. Generates names using `generateName` which creates CSS-var style kebab-case strings.
 *
 * ## Layman’s Terms
 * The "Flattener". You might organize your tokens in deep nested folders or objects.
 * This takes that complex tree structure and turns it into a simple flat list of tokens,
 * giving each one a proper name like `--color-brand-primary` based on where it lived in the tree.
 *
 * ## Visual Flow
 * [Nested JSON] -> [normalizeTokens()] -> [Recursive Traversal] -> [Flat SynapseToken[]]
 */

import { SynapseToken, TokenType, Tier } from './types';
import { inferType } from './infer';

/**
 * Infers the Brand and Tier from a file path.
 * Supports the "Base" inheritance model.
 * 
 * @param path - Relative file path (e.g., "tokens/base/core/color.json")
 * @returns Object containing inferred brand and tier.
 */
export function inferContextFromPath(path: string): { brand: string; tier: Tier } {
  const parts = path.split(/[\/\\]/); // Split by / or \
  
  // Default fallback
  let brand = 'base';
  let tier: Tier = 'core';

  // 1. Detect Brand
  if (parts.includes('brands')) {
    const brandIndex = parts.indexOf('brands');
    if (parts[brandIndex + 1]) {
      brand = parts[brandIndex + 1];
    }
  }

  // 2. Detect Tier
  if (parts.includes('core')) {
    tier = 'core';
  } else if (parts.includes('semantic')) {
    tier = 'semantic';
  } else if (parts.includes('components') || parts.includes('component')) {
    tier = 'component';
  }

  return { brand, tier };
}

/**
 * Generates a normalized CSS variable name from the path.
 * Converts path segments to kebab-case.
 *
 * @param path - Array of path segments (e.g., ["Color", "Brand", "Primary"]).
 * @returns Kebab-case string (e.g., "--color-brand-primary").
 */
function generateName(path: string[]): string {
  return '--' + path.map(segment => 
    segment.toLowerCase()
           .replace(/[^a-z0-9-]/g, '-') // Replace non-alphanumeric chars with hyphen
  ).join('-');
}

/**
 * Recursively flattens a raw token object into SynapseTokens.
 * Handles W3C ($value), Legacy (value), and Implicit (primitive) formats.
 *
 * @param raw - The raw JSON object or primitive value.
 * @param parentPath - The path accumulated so far (for recursion).
 * @param forcedTier - The architectural tier to assign to discovered tokens.
 * @param brand - The brand this token belongs to.
 * @returns An array of normalized SynapseToken objects.
 *
 * @example
 * ```ts
 * const tokens = normalizeTokens(jsonContent, [], 'core', 'neon-tech');
 * ```
 */
export function normalizeTokens(raw: any, parentPath: string[] = [], forcedTier?: Tier, brand: string = 'base'): SynapseToken[] {
  let tokens: SynapseToken[] = [];

  if (!raw || typeof raw !== 'object') {
    return [];
  }

  // 1. Check for Explicit Token Node (W3C or Legacy)
  let tokenValue: any = undefined;
  let tokenType: string | undefined = undefined;
  let isTokenNode = false;

  if ('$value' in raw) {
    tokenValue = raw.$value;
    tokenType = raw.$type;
    isTokenNode = true;
  } else if ('value' in raw) {
    tokenValue = raw.value;
    tokenType = raw.type;
    isTokenNode = true;
  }

  if (isTokenNode) {
    const id = parentPath.join('.');
    const name = generateName(parentPath);
    const resolvedType = inferType(tokenValue, tokenType);

    const token: SynapseToken = {
      id,
      name,
      value: String(tokenValue),
      originalValue: String(tokenValue),
      path: parentPath,
      type: resolvedType,
      tier: forcedTier || 'core',
      isSource: true,
      brand, // Assign brand
      modes: raw.$extensions?.mode || raw.modes || undefined 
    };

    tokens.push(token);
    return tokens;
  }

  // 2. Traversal
  for (const key in raw) {
    if (!Object.prototype.hasOwnProperty.call(raw, key)) continue;
    if (key === '$description' || key === 'description' || key === '$extensions') continue;

    const value = raw[key];
    const currentPath = [...parentPath, key];

    if (typeof value !== 'object' || value === null) {
      const id = currentPath.join('.');
      const name = generateName(currentPath);
      const resolvedType = inferType(value);

      tokens.push({
        id,
        name,
        value: String(value),
        originalValue: String(value),
        path: currentPath,
        type: resolvedType,
        tier: forcedTier || 'core',
        isSource: true,
        brand // Assign brand
      });
    } else {
      tokens = tokens.concat(normalizeTokens(value, currentPath, forcedTier, brand));
    }
  }

  return tokens;
}
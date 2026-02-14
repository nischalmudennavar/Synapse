/**
 * @file src/core/infer.ts
 *
 * ## Summary
 * Provides logic to infer the `TokenType` of a value based on heuristics.
 *
 * ## Responsibilities
 * - Analyze a token's value string to determine if it is a color, dimension, etc.
 * - Respect explicit type definitions if provided.
 *
 * ## Inputs
 * - `value`: The raw value of the token.
 * - `explicitType`: (Optional) The type provided in the source file.
 *
 * ## Outputs
 * - A valid `TokenType` (e.g., 'color', 'dimension', 'string').
 *
 * ## Side Effects
 * - None.
 *
 * ## Error Behavior
 * - Defaults to 'string' if no heuristics match.
 *
 * ## Dependencies
 * - `./types`: SynapseToken, TokenType.
 *
 * ## Technical Docs
 * Simple heuristic-based inference:
 * - Colors: Checks for '#', 'rgb', 'hsl'.
 * - Dimensions: Checks for 'px', 'rem', 'em', '%'.
 *
 * ## Layman’s Terms
 * The "Guesser". If you don't tell the system what kind of token this is,
 * it looks at the value (like "#FF0000") and guesses "Oh, that's a color".
 *
 * ## Visual Flow
 * [Raw Value] -> [inferType()] -> [TokenType]
 */

import { SynapseToken, TokenType } from './types';

/**
 * Infers the token type based on the value or explicit type.
 *
 * @param value - The raw value of the token.
 * @param explicitType - An optional type string provided in the source.
 * @returns The inferred or explicit TokenType.
 */
export function inferType(value: any, explicitType?: string): SynapseToken['type'] {
  if (explicitType) {
    return explicitType as SynapseToken['type'];
  }

  const v = String(value).trim();

  // Color heuristics
  if (v.startsWith('#') || v.startsWith('rgb') || v.startsWith('hsl')) {
    return 'color';
  }

  // Dimension heuristics
  if (v.endsWith('px') || v.endsWith('rem') || v.endsWith('em') || v.endsWith('%')) {
    return 'dimension';
  }

  // Default fallback
  return 'string';
}
/**
 * @file src/core/schema.ts
 *
 * ## Summary
 * Defines the runtime validation schemas using Zod for the Synapse Design Token System.
 * Ensures data integrity for tokens entering the system.
 *
 * ## Responsibilities
 * - Define allowed Token Types and Tiers.
 * - Validate raw data against the `SynapseTokenSchema`.
 *
 * ## Inputs
 * - Unknown data objects (usually from parsed JSON files).
 *
 * ## Outputs
 * - Validated `SynapseToken` objects or validation errors.
 *
 * ## Side Effects
 * - None.
 *
 * ## Error Behavior
 * - `validateToken` throws a ZodError if the input data does not match the schema.
 *
 * ## Dependencies
 * - `zod`: For schema definition and validation.
 *
 * ## Technical Docs
 * Uses Zod to define strict enums for `TokenType` and `Tier`.
 * The `SynapseTokenSchema` mirrors the `SynapseToken` interface but adds runtime checks,
 * such as regex validation for IDs.
 *
 * ## Layman’s Terms
 * The "Security Guard" of the system. It checks every token to make sure it follows the rules
 * (e.g., has a valid ID, belongs to a known tier) before letting it into the compiler.
 *
 * ## Visual Flow
 * [Raw JSON Data] -> [validateToken()] -> [Valid SynapseToken] OR [Error]
 */

import { z } from 'zod';

/**
 * Enumeration of supported design token types.
 * Aligns with W3C Design Token Community Group recommendations where possible.
 */
export const TokenTypeEnum = z.enum([
  'color',
  'dimension',
  'font',
  'fontFamily',
  'fontWeight',
  'duration',
  'shadow',
  'cubic-bezier',
  'spacing',
  'borderRadius',
  'typography',
  'zIndex',
  'string',
  'unknown',
]);

/**
 * Enumeration of architectural tiers for tokens.
 * Enforces the strict hierarchy: Shared -> Core -> Semantic -> Component.
 */
export const TierEnum = z.enum(['shared', 'core', 'semantic', 'component']);

/**
 * Zod schema for validating a SynapseToken.
 * Ensures strict typing and ID formats.
 */
export const SynapseTokenSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9.-]+$/),
  value: z.union([z.string(), z.number(), z.record(z.string(), z.any())]),
  type: TokenTypeEnum,
  tier: TierEnum,
  originalValue: z.string().optional(),
  description: z.string().optional(),
});

// Infer types from Zod schemas for TypeScript usage
export type SynapseToken = z.infer<typeof SynapseTokenSchema>;
export type TokenType = z.infer<typeof TokenTypeEnum>;
export type Tier = z.infer<typeof TierEnum>;

/**
 * Validates raw data against the SynapseToken schema.
 *
 * @param data - The unknown data object to validate.
 * @returns The validated SynapseToken object.
 * @throws {ZodError} If validation fails.
 *
 * @example
 * ```ts
 * try {
 *   const token = validateToken(rawData);
 *   console.log("Valid token:", token.id);
 * } catch (error) {
 *   console.error("Invalid token data:", error);
 * }
 * ```
 */
export function validateToken(data: unknown): SynapseToken {
  return SynapseTokenSchema.parse(data);
}
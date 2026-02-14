/**
 * @file src/core/types.ts
 *
 * ## Summary
 * Defines the core TypeScript interfaces and types for the Synapse Design Token System.
 * This file serves as the source of truth for the token data structure used throughout the pipeline.
 *
 * ## Responsibilities
 * - Define the `SynapseToken` interface.
 * - Re-export shared types from the schema validation layer.
 *
 * ## Inputs
 * - None (Type definitions only).
 *
 * ## Outputs
 * - Exports `SynapseToken` interface.
 * - Re-exports `TokenType`, `Tier`.
 *
 * ## Side Effects
 * - None.
 *
 * ## Error Behavior
 * - None (Type definitions only).
 *
 * ## Dependencies
 * - `./schema.ts`: Imports enum-derived types.
 *
 * ## Technical Docs
 * The `SynapseToken` interface is the normalized internal representation of a design token.
 * All parsers and adapters must convert raw input into this structure before the graph
 * or generator layers can process it.
 *
 * ## Layman’s Terms
 * This is the "blueprint" for what a design token looks like inside Synapse.
 * It ensures every part of the system agrees on what a token is (name, value, type, etc.).
 *
 * ## Visual Flow
 * [Schema Definitions] -> [Types] -> [System-wide Usage]
 */

import { TokenType, Tier } from './schema';

export { TokenType, Tier };

/**
 * Represents a single, normalized design token within the Synapse system.
 * This is the primary data structure flowed through the compiler.
 */
export interface SynapseToken {
  /**
   * Unique dot-notation identifier for the token (e.g., "color.brand.primary").
   * Used for graph resolution and deduplication.
   */
  id: string;

  /**
   * Normalized CSS variable name (e.g., "--brand-primary").
   * Generated from the token path and usually kebab-cased.
   */
  name: string;

  /**
   * The fully resolved value of the token (e.g., "#3b82f6" or "2rem").
   * If the token was an alias, this holds the final resolved value after graph processing.
   */
  value: string;
  
  // --- Metadata for Orchestration ---

  /**
   * The raw value from the source, preserving aliases (e.g., "{color.blue.500}").
   * Used for debugging and by the dependency graph to establish edges.
   */
  originalValue?: string;

  /**
   * The hierarchical path segments of the token (e.g., ["semantic", "action", "primary"]).
   */
  path: string[];

  /**
   * The data type of the token.
   * Can be 'string' or 'unknown' temporarily during ingestion before inference or validation.
   */
  type: TokenType | 'string' | 'unknown';

  /**
   * Optional description of the token's purpose, often from the source JSON.
   */
  description?: string;
  
  // --- Hierarchy Flags ---

  /**
   * The architectural tier this token belongs to.
   * Critical for enforcing the dependency direction (Shared -> Core -> Semantic -> Component).
   */
  tier: Tier;

  /**
   * Flag indicating if this token is a primitive definition from a source file,
   * as opposed to a generated or computed token.
   */
  isSource: boolean;
  
  // --- Platform Specifics ---

  /**
   * Optional brand identifier if the token belongs to a specific brand override (e.g., "brand-a").
   */
  brand?: string;

  /**
   * Optional theme identifier (e.g., "light", "dark").
   */
  theme?: string;

  /**
   * Experimental support for mode-specific values (e.g., light/dark mode overrides).
   */
  modes?: {
    light: string;
    dark: string;
  };
}
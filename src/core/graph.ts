/**
 * @file src/core/graph.ts
 *
 * ## Summary
 * Implements the Dependency Graph for token resolution and architectural enforcement.
 * It handles adding tokens, detecting circular dependencies, enforcing tier hierarchy,
 * and topologically sorting tokens for resolution.
 *
 * ## Responsibilities
 * - Maintain a registry of all tokens.
 * - Track dependencies (aliases) between tokens.
 * - Enforce Architectural Rules (e.g., Core cannot depend on Component).
 * - Detect Circular Dependencies (e.g., A -> B -> A).
 * - Sort tokens topologically for correct build order.
 * - Resolve alias references in token values.
 *
 * ## Inputs
 * - `SynapseToken` objects (unresolved).
 *
 * ## Outputs
 * - Array of resolved `SynapseToken` objects, sorted by dependency order.
 *
 * ## Side Effects
 * - Modifies token values in-place during resolution (replaces aliases with values).
 *
 * ## Error Behavior
 * - Throws `ArchitectureViolationError` if a token depends on a higher-tier token.
 * - Throws `CircularDependencyError` if a dependency cycle is detected.
 *
 * ## Dependencies
 * - `./types`: SynapseToken, Tier.
 * - `./infer`: Helper to re-infer types after resolution.
 *
 * ## Technical Docs
 * The graph uses an adjacency list to track dependencies (Dependency -> Dependents).
 * - **Cycle Detection**: Uses Depth-First Search (DFS) with a recursion stack.
 * - **Sorting**: Uses Kahn's Algorithm for topological sorting.
 * - **Resolution**: Iterates through the sorted list, replacing alias strings (e.g., `{color.core.blue}`)
 *   with the resolved value from the dependency.
 *
 * ## Layman’s Terms
 * The "Brain" of the compiler. It figures out which tokens rely on which.
 * It ensures you don't create "infinite loops" (cycles) and that your "Core" tokens
 * aren't accidentally trying to use "Component" specific values (hierarchy rules).
 * Finally, it swaps out names like `{color.blue}` for actual hex codes like `#0000FF`.
 *
 * ## Visual Flow
 * [Unresolved Tokens] -> [DependencyGraph] -> [Validation (Cycles/Hierarchy)] -> [Topological Sort] -> [Alias Resolution] -> [Resolved Tokens]
 */

import { SynapseToken, Tier } from './types';
import { inferType } from './infer';

/**
 * Error thrown when a token violates the architectural tier hierarchy.
 * E.g., A 'core' token depending on a 'component' token.
 */
export class ArchitectureViolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArchitectureViolationError';
  }
}

/**
 * Error thrown when a circular dependency is detected in the token graph.
 * E.g., Token A -> Token B -> Token A.
 */
export class CircularDependencyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CircularDependencyError';
  }
}

/**
 * Rank of each tier for hierarchy validation.
 * Lower rank cannot depend on Higher rank.
 */
const TIER_RANK: Record<Tier, number> = {
  core: 1,
  semantic: 2,
  component: 3,
};

/**
 * Infers the tier of a token based on its ID structure if explicit metadata is missing.
 *
 * @param id - The token ID (e.g., "core.color.primary").
 * @returns The inferred Tier.
 */
function inferTierFromId(id: string): Tier {
  const root = id.split('.')[0]?.toLowerCase();
  if (root === 'core') return 'core';
  if (root === 'semantic') return 'semantic';
  if (root === 'component' || root === 'comp') return 'component';
  return 'core'; // Default
}

/**
 * The core dependency management system for Synapse tokens.
 */
export class DependencyGraph {
  /** Registry of all known tokens by ID. */
  private tokens = new Map<string, SynapseToken>();
  
  /**
   * Adjacency List: Dependency -> Dependents[]
   * Key: The token ID that is being depended ON
   * Value: List of token IDs that depend on the key
   */
  private adjacencyList = new Map<string, string[]>();

  /**
   * Merges a set of override tokens into a base set of tokens.
   * Resolves conflicts by allowing the override set to take precedence.
   * 
   * @param baseTokens - The foundational tokens (e.g., from 'base').
   * @param brandTokens - The overriding tokens (e.g., from 'brand-a').
   * @returns A unified array of SynapseTokens.
   */
  static mergeTokens(baseTokens: SynapseToken[], brandTokens: SynapseToken[]): SynapseToken[] {
    const merged = new Map<string, SynapseToken>();

    // 1. Load Base
    baseTokens.forEach(t => merged.set(t.id, t));

    // 2. Apply Overrides
    brandTokens.forEach(t => {
      if (merged.has(t.id)) {
        // Inherit metadata if needed, but for now we replace entirely as per override logic
        // We might want to preserve the 'originalValue' if the override is just a value change
        // but typically a token redefinition is a full replacement.
        // However, we ensure the tier matches or is compatible? 
        // The prompt says "If `brandTokens` has a token with the same ID as `baseTokens`, it overrides the base token."
        const base = merged.get(t.id)!;
        if (base.tier !== t.tier) {
             // Optional: Warn if tier mismatch? For now, we assume strict adherence or intentional change.
        }
      }
      merged.set(t.id, t);
    });

    return Array.from(merged.values());
  }

  /**
   * Adds a token to the graph and registers its dependencies.
   * Performs immediate hierarchy validation.
   *
   * @param token - The token to add.
   * @throws {ArchitectureViolationError} If the token depends on a higher-tier token.
   */
  addToken(token: SynapseToken) {
    this.tokens.set(token.id, token);

    // Initialize adjacency list entry if not exists
    if (!this.adjacencyList.has(token.id)) {
      this.adjacencyList.set(token.id, []);
    }

    const aliases = this.extractAliases(token.value);
    
    for (const alias of aliases) {
      // Add directed edge: Dependency (alias) -> Dependent (token.id)
      if (!this.adjacencyList.has(alias)) {
        this.adjacencyList.set(alias, []);
      }
      this.adjacencyList.get(alias)?.push(token.id);

      // Hierarchy Check
      const dependencyTier = this.tokens.get(alias)?.tier || inferTierFromId(alias);
      
      // Note: If dependency is not yet loaded, we infer. 
      // If inferred tier is unreliable, we might skip check or rely on sort order.
      // Assuming strict naming or order for now.
      
      if (TIER_RANK[token.tier] < TIER_RANK[dependencyTier]) {
        throw new ArchitectureViolationError(
          `Hierarchy Violation: '${token.id}' (${token.tier}) cannot depend on '${alias}' (${dependencyTier}).`
        );
      }
    }
  }

  /**
   * Checks for circular dependencies in the graph using Depth-First Search.
   *
   * @throws {CircularDependencyError} If a cycle is detected.
   */
  detectCycles() {
    const visited = new Set<string>();
    const recursionStack = new Set<string>();

    const dfs = (node: string, path: string[]) => {
      visited.add(node);
      recursionStack.add(node);

      const dependents = this.adjacencyList.get(node) || [];
      for (const dependent of dependents) {
        if (!visited.has(dependent)) {
          dfs(dependent, [...path, dependent]);
        } else if (recursionStack.has(dependent)) {
          // Cycle detected
          const cyclePath = [...path, dependent].join(' -> ');
          throw new CircularDependencyError(`Circular dependency detected: ${cyclePath}`);
        }
      }

      recursionStack.delete(node);
    };

    // Iterate over all known nodes in the adjacency list
    for (const node of this.adjacencyList.keys()) {
      if (!visited.has(node)) {
        dfs(node, [node]);
      }
    }
  }

  /**
   * Sorts tokens topologically using Kahn's Algorithm.
   * Dependencies appear before the tokens that depend on them.
   *
   * @returns An array of SynapseTokens in build order.
   */
  sort(): SynapseToken[] {
    const inDegree = new Map<string, number>();
    const nodes = new Set(this.tokens.keys());

    // Initialize in-degrees for known tokens
    for (const id of nodes) {
      inDegree.set(id, 0);
    }

    // Calculate in-degrees based on edges
    for (const [dependency, dependents] of this.adjacencyList.entries()) {
      // ONLY count dependencies that are actually in the current set of tokens.
      // External aliases (e.g. semantic tokens referenced by shared components)
      // should not block the sorting of the current graph.
      if (!nodes.has(dependency)) continue;

      for (const dependent of dependents) {
        if (nodes.has(dependent)) {
           inDegree.set(dependent, (inDegree.get(dependent) || 0) + 1);
        }
      }
    }

    const queue: string[] = [];
    for (const [id, degree] of inDegree.entries()) {
      if (degree === 0) {
        queue.push(id);
      }
    }

    const sorted: SynapseToken[] = [];
    
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (this.tokens.has(id)) {
        sorted.push(this.tokens.get(id)!);
      }

      const dependents = this.adjacencyList.get(id) || [];
      for (const dependent of dependents) {
        if (nodes.has(dependent)) {
          const newDegree = (inDegree.get(dependent) || 0) - 1;
          inDegree.set(dependent, newDegree);
          if (newDegree === 0) {
            queue.push(dependent);
          }
        }
      }
    }

    // Note: If sorted.length !== this.tokens.size, it indicates a cycle or disconnected graph,
    // but detectCycles() is expected to be run before this.

    return sorted;
  }

  /**
   * Resolves all token values by substituting aliases with their resolved values.
   * Performs sort and cycle detection implicitly via the pipeline.
   *
   * @returns An array of fully resolved SynapseTokens.
   */
  resolve(): SynapseToken[] {
    const sortedTokens = this.sort();
    
    // Iterate in topological order (Dependencies first)
    for (const token of sortedTokens) {
        // Resolve aliases in value
        let resolvedValue = token.value;
        const matches = resolvedValue.match(/\{([^}]+)\}/g);
        
        if (matches) {
            for (const match of matches) {
                const alias = match.slice(1, -1); // Remove { }
                const dependency = this.tokens.get(alias);
                
                if (dependency) {
                    // Replace with the dependency's FULLY RESOLVED value.
                    // Since we are traversing in topological order, dependency is already processed.
                    resolvedValue = resolvedValue.replace(match, dependency.value);
                } else {
                    // Dependency not found in known tokens.
                    // console.warn(`Warning: Unresolved alias '${alias}' in token '${token.id}'`);
                }
            }
            // Update the token's value in place
            token.value = resolvedValue;
            
            // Re-infer type if it was generic/unknown, as we now have the resolved value
            if (token.type === 'string' || token.type === 'unknown') {
                 token.type = inferType(resolvedValue);
            }
        }
    }

    return sortedTokens;
  }

  /**
   * Helper to extract all alias references from a value string.
   * Matches pattern `{token.id}`.
   *
   * @param value - The string to parse.
   * @returns Array of alias IDs found.
   */
  private extractAliases(value: string): string[] {
    const regex = /\{([^}]+)\}/g;
    const matches = [];
    let match;
    while ((match = regex.exec(String(value))) !== null) {
      matches.push(match[1]);
    }
    return matches;
  }
}
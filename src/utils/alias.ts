/**
 * @file src/utils/alias.ts
 *
 * ## Summary
 * Utility for handling alias strings in the final artifact generation phase.
 * It converts internal Synapse alias references back into valid CSS `var()` syntax.
 *
 * ## Responsibilities
 * - Detect alias patterns in token values.
 * - Convert `{token.id}` to `var(--token-id)`.
 * - Ensure consistent naming with the Normalizer.
 *
 * ## Inputs
 * - `token`: The `SynapseToken` containing `originalValue`.
 *
 * ## Outputs
 * - `string | null`: The value with CSS `var()` syntax if aliases existed, otherwise null.
 *
 * ## Side Effects
 * - None.
 *
 * ## Error Behavior
 * - Returns `null` if no aliases found.
 * - Assumes strict dot-notation IDs.
 *
 * ## Dependencies
 * - `../core/types`: SynapseToken.
 *
 * ## Technical Docs
 * Uses regex `\{([^}]+)\}` to find aliases.
 * Maps the captured ID parts to kebab-case to match `generateName` in `normalizer.ts`.
 *
 * ## Layman’s Terms
 * The "Linker". If a token says "I am equal to `{color.blue}`", this utility changes it
 * to "I am equal to `var(--color-blue)`" so the browser understands the reference.
 *
 * ## Visual Flow
 * [Token with Alias] -> [restoreAliases()] -> ["var(...)" string]
 */

import { SynapseToken } from '../core/types';

/**
 * Converts internal alias syntax {token.id} to CSS variable syntax var(--token-id).
 * Used when generating CSS artifacts to maintain live references in the browser.
 *
 * @param token - The token object to process.
 * @returns The value string with `var()` replacements, or `null` if no aliases were found.
 */
export function restoreAliases(token: SynapseToken): string | null {
    if (!token.originalValue || !token.originalValue.includes('{')) {
        return null;
    }

    // Replace {path.to.token} with var(--path-to-token)
    // We assume the standard naming convention used in normalizer.ts
    return token.originalValue.replace(/\{([^}]+)\}/g, (_, aliasId) => {
        const varName = '--' + aliasId
            .split('.')
            .map((segment: string) => 
                segment.toLowerCase().replace(/[^a-z0-9-]/g, '-')
            )
            .join('-');
        return `var(${varName})`;
    });
}
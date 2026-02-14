/**
 * @file src/generators/css.ts
 *
 * ## Summary
 * The primary artifact generator for Synapse.
 * Produces CSS files (and Tailwind CSS configuration support) from resolved tokens.
 *
 * ## Responsibilities
 * - Filter and organize tokens by Tier and Type.
 * - Transform resolved token values into CSS syntax (colors, dimensions).
 * - Restore aliases as `var(--name)` where applicable.
 * - Generate output files in either "Detailed" (split by tier) or "Single" (one file) structure.
 * - Generate Tailwind v4 `@theme` blocks.
 *
 * ## Inputs
 * - `tokens`: Resolved `SynapseToken` array.
 * - `options`: Configuration for color format, units, file structure, etc.
 *
 * ## Outputs
 * - Writes `.css` files to the filesystem.
 *
 * ## Side Effects
 * - File system writes.
 *
 * ## Error Behavior
 * - None explicit (file write errors propagate).
 *
 * ## Dependencies
 * - `fs-extra`: File IO.
 * - `../utils/transform`: Value transformation.
 * - `../utils/alias`: Alias restoration.
 *
 * ## Technical Docs
 * 1. **Preprocessing**: Tokens are sorted by tier (Shared -> Core -> Semantic -> Component) and ID. Values are transformed (hex -> rgb, px -> rem).
 * 2. **Detailed Mode**: Splits tokens into `core.css` and `semantic.css`. Generates an aggregator `index.css` or `theme.css`.
 * 3. **Single Mode**: Dumps all tokens into one file with comments separating tiers.
 * 4. **Tailwind Support**: Maps specific token types (color, spacing, radius) to Tailwind theme keys (e.g., `--color-*`, `--spacing-*`).
 *
 * ## Layman’s Terms
 * The "Printer". It takes the finished list of tokens and prints them into actual CSS files.
 * It decides whether to put everything in one big file or split them up nicely.
 * It also translates the tokens into a language Tailwind CSS understands if you asked for that.
 *
 * ## Visual Flow
 * [Resolved Tokens] -> [Value Transformation] -> [Sorting] -> [Formatting (CSS/Tailwind)] -> [File Write]
 */

import fs from 'fs-extra';
import path from 'path';
import { SynapseToken, Tier } from '../core/types';
import { ColorFormat, DimensionUnit, transformColor, transformDimension } from '../utils/transform';
import { restoreAliases } from '../utils/alias';

/**
 * Configuration options for the artifact generator.
 */
export interface CSSBuildOptions {
    /** Output color format (e.g., 'hex', 'oklch'). */
    colorFormat: ColorFormat;
    /** Output dimension unit (e.g., 'px', 'rem'). */
    dimensionUnit: DimensionUnit;
    /** Directory to write files to. */
    outputDir: string;
    /** Target framework/purpose. */
    purpose: 'css' | 'tailwind';
    /** File organization strategy. */
    structure: 'detailed' | 'single';
    /** Optional filename override for single structure. */
    filename?: string;
}

/** Sort order for tiers in output files. */
const TIER_ORDER: Record<Tier, number> = {
    shared: 0,
    core: 1,
    semantic: 2,
    component: 3
};

/**
 * Maps a token to its corresponding Tailwind v4 theme variable name.
 * e.g., "color.brand.primary" -> "--color-brand-primary"
 *
 * @param token - The token to map.
 * @returns The tailwind theme key/variable name.
 */
function getTailwindName(token: SynapseToken): string {
    let tailwindName = token.name;
    const cleanId = token.id.toLowerCase();
    
    // Mapping logic for Tailwind v4 @theme blocks
    if (token.type === 'color') {
        tailwindName = token.name.replace('--core-', '--color-').replace('--semantic-', '--color-');
    } else if (cleanId.includes('spacing') || cleanId.includes('space')) {
            tailwindName = token.name.replace('--core-', '--spacing-').replace('--semantic-', '--spacing-').replace('--space-', '--spacing-');
    } else if (cleanId.includes('radius')) {
            tailwindName = token.name.replace('--core-', '--radius-').replace('--semantic-', '--radius-');
    } else if (token.type === 'fontFamily' || cleanId.includes('fontfamily')) {
            tailwindName = token.name.replace('--core-', '--font-').replace('--semantic-', '--font-').replace('--typography-fontfamily-', '--font-');
    } else if (cleanId.includes('fontsize') || cleanId.includes('size')) {
            tailwindName = token.name.replace('--core-', '--text-').replace('--semantic-', '--text-').replace('--typography-fontsize-', '--text-').replace('--size-', '--text-');
    }

    // Ensure correct prefixing
    if (token.type === 'color' && !tailwindName.startsWith('--color-')) tailwindName = '--color-' + tailwindName.slice(2);
    
    return tailwindName;
}

/**
 * Main entry point for generating CSS artifacts.
 * Handles preprocessing and dispatching to specific generators.
 *
 * @param tokens - The full list of resolved tokens.
 * @param options - Build configuration.
 */
export async function generateArtifacts(
    tokens: SynapseToken[],
    options: CSSBuildOptions
) {
    // 1. Sort & Transform
    const sortedTokens = [...tokens].sort((a, b) => {
        const tierDiff = TIER_ORDER[a.tier] - TIER_ORDER[b.tier];
        if (tierDiff !== 0) return tierDiff;
        return a.id.localeCompare(b.id);
    });

    const processedTokens = sortedTokens.map(token => {
        const aliasedValue = restoreAliases(token);
        if (aliasedValue) return { ...token, value: aliasedValue };

        let value = token.value;
        if (token.type === 'color') {
            value = transformColor(value, options.colorFormat);
        } else if (token.type === 'dimension' || token.type === 'spacing' || token.type === 'borderRadius' || token.type === 'typography') {
            value = transformDimension(value, options.dimensionUnit);
        }
        return { ...token, value };
    });

    await fs.ensureDir(options.outputDir);

    // 2. Logic Branch: Detailed vs Single
    if (options.structure === 'detailed') {
        await generateDetailed(processedTokens, options);
    } else {
        await generateSingle(processedTokens, options);
    }
}

/**
 * Generates artifacts using the 'detailed' structure (split files).
 */
async function generateDetailed(tokens: SynapseToken[], options: CSSBuildOptions) {
    const tiers: Tier[] = ['core', 'semantic'];
    
    // A. Write Core & Semantic files (Standard CSS)
    for (const tier of tiers) {
        const tierTokens = tokens.filter(t => t.tier === tier || (tier === 'core' && t.tier === 'shared'));
        if (tierTokens.length === 0) continue;

        const lines = [':root {'];
        lines.push(`  /* ${tier.toUpperCase()} */`);
        tierTokens.forEach(t => lines.push(`  ${t.name}: ${t.value};`));
        lines.push('}');
        
        await fs.writeFile(path.join(options.outputDir, `${tier}.css`), lines.join('\n'));
    }

    // B. Write Theme / Aggregator File
    if (options.purpose === 'tailwind') {
        const lines = [
            '@import "../../components/index.css";',
            '@import "./core.css";',
            '@import "./semantic.css";',
            '',
            '@theme {'
        ];
        
        // Map tokens to Tailwind utilities
        tokens.forEach(t => {
            if (t.tier === 'core' || t.tier === 'semantic') {
                lines.push(`  ${getTailwindName(t)}: var(${t.name});`);
            }
        });
        
        lines.push('}');
        await fs.writeFile(path.join(options.outputDir, 'theme.css'), lines.join('\n'));
    } else {
        // Standard CSS Aggregator
        const lines = [
            '@import "../../components/index.css";',
            '@import "./core.css";',
            '@import "./semantic.css";'
        ];
        await fs.writeFile(path.join(options.outputDir, 'index.css'), lines.join('\n'));
    }
}

/**
 * Generates artifacts using the 'single' structure (one file).
 */
async function generateSingle(tokens: SynapseToken[], options: CSSBuildOptions) {
    const lines = [':root {'];
    
    // 1. Write all standard CSS variables
    let currentTier: Tier | null = null;
    tokens.forEach(t => {
        if (t.tier !== currentTier) {
            currentTier = t.tier;
            lines.push(`\n  /* ${t.tier.toUpperCase()} */`);
        }
        lines.push(`  ${t.name}: ${t.value};`);
    });
    lines.push('}');

    // 2. Append Tailwind Theme Block if needed
    if (options.purpose === 'tailwind') {
        lines.push('\n@theme {');
        tokens.forEach(t => {
             if (t.tier === 'core' || t.tier === 'semantic') {
                lines.push(`  ${getTailwindName(t)}: var(${t.name});`);
            }
        });
        lines.push('}');
    }

    await fs.writeFile(path.join(options.outputDir, options.filename || 'vars.css'), lines.join('\n'));
}

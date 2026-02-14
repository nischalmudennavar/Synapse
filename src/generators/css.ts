/**
 * @file src/generators/css.ts
 * 
 * ## Summary
 * The primary artifact generator for Synapse, refactored for Bun's high-performance I/O.
 * Produces CSS files and Tailwind CSS v4 @theme blocks from resolved design tokens.
 * 
 * ## Responsibilities
 * - Organizes and transforms tokens for final artifact delivery.
 * - Utilizes `Bun.write` for atomic and high-speed filesystem writes.
 * - Supports multiple output structures: Detailed (split) and Single (bundled).
 * - Maps architectural tiers to Tailwind CSS theme variables.
 */

import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { SynapseToken, Tier } from "../core/types";
import { ColorFormat, DimensionUnit, transformColor, transformDimension } from "../utils/transform";
import { restoreAliases } from "../utils/alias";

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
  /** Target framework/purpose ('css' or 'tailwind'). */
  purpose: "css" | "tailwind";
  /** File organization strategy ('detailed' or 'single'). */
  structure: "detailed" | "single";
  /** Optional filename override for single structure. */
  filename?: string;
}

/** 
 * Sort order for architectural tiers in output artifacts.
 * Shared (0) -> Core (1) -> Semantic (2) -> Component (3)
 */
const TIER_ORDER: Record<Tier, number> = {
  shared: 0,
  core: 1,
  semantic: 2,
  component: 3,
};

/**
 * Maps a token name to its corresponding Tailwind v4 theme utility.
 * 
 * @param token - The SynapseToken to map.
 * @returns The transformed tailwind variable name (e.g., --color-primary).
 */
function getTailwindName(token: SynapseToken): string {
  let tailwindName = token.name;
  const cleanId = token.id.toLowerCase();

  if (token.type === "color") {
    tailwindName = token.name.replace("--core-", "--color-").replace("--semantic-", "--color-");
  } else if (cleanId.includes("spacing") || cleanId.includes("space")) {
    tailwindName = token.name.replace("--core-", "--spacing-").replace("--semantic-", "--spacing-").replace("--space-", "--spacing-");
  } else if (cleanId.includes("radius")) {
    tailwindName = token.name.replace("--core-", "--radius-").replace("--semantic-", "--radius-");
  } else if (token.type === "fontFamily" || cleanId.includes("fontfamily")) {
    tailwindName = token.name.replace("--core-", "--font-").replace("--semantic-", "--font-").replace("--typography-fontfamily-", "--font-");
  } else if (cleanId.includes("fontsize") || cleanId.includes("size")) {
    tailwindName = token.name.replace("--core-", "--text-").replace("--semantic-", "--text-").replace("--typography-fontsize-", "--text-").replace("--size-", "--text-");
  }

  // Ensure type-specific prefixing
  if (token.type === "color" && !tailwindName.startsWith("--color-")) {
    tailwindName = "--color-" + tailwindName.slice(2);
  }

  return tailwindName;
}

/**
 * Main entry point for generating CSS artifacts using Bun's native write capability.
 * 
 * @param tokens - Array of resolved SynapseToken objects.
 * @param options - Generation configuration options.
 */
export async function generateArtifacts(tokens: SynapseToken[], options: CSSBuildOptions): Promise<void> {
  // 1. Sort & Transform
  const sortedTokens = [...tokens].sort((a, b) => {
    const tierDiff = TIER_ORDER[a.tier] - TIER_ORDER[b.tier];
    if (tierDiff !== 0) return tierDiff;
    return a.id.localeCompare(b.id);
  });

  const processedTokens = sortedTokens.map((token) => {
    const aliasedValue = restoreAliases(token);
    if (aliasedValue) return { ...token, value: aliasedValue };

    let value = token.value;
    if (token.type === "color") {
      value = transformColor(value, options.colorFormat);
    } else if (token.type === "dimension" || token.type === "spacing" || token.type === "borderRadius" || token.type === "typography") {
      value = transformDimension(value, options.dimensionUnit);
    }
    return { ...token, value };
  });

  // Ensure directory exists
  await mkdir(options.outputDir, { recursive: true });

  // 2. Dispatch to specific generator based on structure
  if (options.structure === "detailed") {
    const componentTokens = processedTokens.filter(t => t.tier === 'component');
    
    let componentImports: string[] = [];
    if (componentTokens.length > 0) {
      componentImports = await generateComponents(componentTokens, options);
    }
    
    await generateDetailed(processedTokens, options, componentImports);
  } else {
    await generateSingle(processedTokens, options);
  }
}

/**
 * Generates modular component files.
 * Grouped by the first path segment of the token ID (e.g., 'button', 'card').
 * 
 * @param tokens - Array of resolved SynapseTokens belonging to the 'component' tier.
 * @param options - Generation options (purpose, outputDir).
 * @returns Array of CSS import statements for the generated files.
 */
async function generateComponents(tokens: SynapseToken[], options: CSSBuildOptions): Promise<string[]> {
  const groups = new Map<string, SynapseToken[]>();

  /**
   * Path Grouping Logic:
   * Tokens are grouped by their root component name. 
   * We skip 'component' or 'components' if they are the first segment of the path.
   * Example: ['component', 'button', 'primary'] -> Group: 'button'
   */
  tokens.forEach((token) => {
    // Strict Rule: If a token's tier is component, it must be an alias.
    // We check if the value looks like a var() statement (restored alias).
    if (!token.value.startsWith("var(")) {
      return; // Skip raw values in the skeleton
    }

    const path = token.path;
    let root = path[0];

    if ((root === "component" || root === "components") && path.length > 1) {
      root = path[1];
    }

    if (!groups.has(root)) {
      groups.set(root, []);
    }
    groups.get(root)!.push(token);
  });

  const writePromises: Promise<number>[] = [];
  const indexImports: string[] = [];

  for (const [name, componentTokens] of groups.entries()) {
    const isTailwind = options.purpose === "tailwind";
    const lines = isTailwind ? ["@theme {"] : [":root {"];
    lines.push(`  /* Component Skeleton: ${name} */`);
    
    componentTokens.forEach((t) => {
      lines.push(`  ${t.name}: ${t.value};`);
    });
    
    lines.push("}");
    
    const fileName = `${name}.css`;
    writePromises.push(Bun.write(join(options.outputDir, fileName), lines.join("\n")));
    indexImports.push(`@import "./${fileName}";`);
  }

  await Promise.all(writePromises);
  return indexImports;
}

/**
 * Generates artifacts using the 'detailed' structure (split by tier).
 * Uses Bun.write for concurrent and atomic file creation.
 */
async function generateDetailed(tokens: SynapseToken[], options: CSSBuildOptions, componentImports: string[] = []): Promise<void> {
  const tiers: Tier[] = ["core", "semantic"];
  const writePromises: Promise<number>[] = [];

  // A. Write Core & Semantic files (Standard CSS)
  for (const tier of tiers) {
    const tierTokens = tokens.filter((t) => t.tier === tier || (tier === "core" && t.tier === "shared"));
    if (tierTokens.length === 0) continue;

    const lines = [":root {"];
    lines.push(`  /* ${tier.toUpperCase()} */`);
    tierTokens.forEach((t) => lines.push(`  ${t.name}: ${t.value};`));
    lines.push("}");

    writePromises.push(Bun.write(join(options.outputDir, `${tier}.css`), lines.join("\n")));
  }

  // B. Write Entry/Aggregator File
  const aggregatorLines: string[] = [];
  
  // If we are in a brand directory (not components), import the shared skeleton
  const isBrandDir = !options.outputDir.includes("components");

  if (isBrandDir) {
    aggregatorLines.push("@import \"../../components/index.css\";");
  } else if (componentImports.length > 0) {
    // If we are in components dir, use the generated imports for the manifest
    aggregatorLines.push(...componentImports);
  }

  if (tokens.some(t => t.tier === 'core' || t.tier === 'shared')) aggregatorLines.push("@import \"./core.css\";");
  if (tokens.some(t => t.tier === 'semantic')) aggregatorLines.push("@import \"./semantic.css\";");

  if (options.purpose === "tailwind") {
    aggregatorLines.push("", "@theme {");
    tokens.forEach((t) => {
      // Mapping logic for Tailwind @theme block
      if (t.tier === "core" || t.tier === "semantic") {
        aggregatorLines.push(`  ${getTailwindName(t)}: var(${t.name});`);
      }
    });
    aggregatorLines.push("}");
    writePromises.push(Bun.write(join(options.outputDir, "theme.css"), aggregatorLines.join("\n")));
  } else {
    if (aggregatorLines.length > 0) {
      writePromises.push(Bun.write(join(options.outputDir, isBrandDir ? "theme.css" : "index.css"), aggregatorLines.join("\n")));
    }
  }

  await Promise.all(writePromises);
}

/**
 * Generates artifacts using the 'single' structure (bundled file).
 */
async function generateSingle(tokens: SynapseToken[], options: CSSBuildOptions): Promise<void> {
  const lines = [":root {"];
  let currentTier: Tier | null = null;

  tokens.forEach((t) => {
    if (t.tier !== currentTier) {
      currentTier = t.tier;
      lines.push(`\n  /* ${t.tier.toUpperCase()} */`);
    }
    lines.push(`  ${t.name}: ${t.value};`);
  });
  lines.push("}");

  if (options.purpose === "tailwind") {
    lines.push("\n@theme {");
    tokens.forEach((t) => {
      if (t.tier === "core" || t.tier === "semantic" || t.tier === "shared") {
        lines.push(`  ${getTailwindName(t)}: var(${t.name});`);
      }
    });
    lines.push("}");
  }

  await Bun.write(join(options.outputDir, options.filename || "vars.css"), lines.join("\n"));
}
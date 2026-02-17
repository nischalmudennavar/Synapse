/**
 * @file src/cli/commands.ts
 * 
 * ## Summary
 * Implements the core business logic for the Synapse CLI, optimized for the Bun runtime.
 * Orchestrates ingestion, graph resolution, and artifact generation with high-speed I/O.
 * 
 * ## Responsibilities
 * - Initialize Synapse project structures.
 * - Execute multi-brand build pipelines concurrently.
 * - Handle architectural violations and circular dependency errors with clean reporting.
 */

import * as p from "@clack/prompts";
import { setTimeout } from "node:timers/promises";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { readLocalTokens, getAvailableBrands } from "../adapters/local-file";
import { normalizeTokens } from "../core/normalizer";
import { validateToken } from "../core/schema";
import { DependencyGraph } from "../core/graph";
import { generateArtifacts } from "../generators/css";
import { ColorFormat, DimensionUnit } from "../utils/transform";
import { logger, formatHierarchyError } from "../utils/logger";

/**
 * Validates the token hierarchy without generating artifacts.
 * Currently a simulated dry-run.
 */
export async function runValidation(): Promise<void> {
  logger.info("Running validation...");
  await setTimeout(500);
  logger.success("Validation passed (simulation).");
}

/**
 * Creates a deep copy of an object for thread-safe graph operations.
 * 
 * @param obj - The object to clone.
 * @returns A deep copy of the object.
 */
function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * Initializes a new Synapse project structure with sample data.
 */
export async function runInit(): Promise<void> {
  const s = p.spinner();
  s.start("Initializing Synapse...");

  await mkdir("tokens/base/core", { recursive: true });
  await mkdir("tokens/base/semantic", { recursive: true });
  await mkdir("tokens/base/components", { recursive: true });
  await mkdir("tokens/brands", { recursive: true });

  const sampleToken = {
    color: {
      primary: {
        value: "#3b82f6",
        type: "color",
      },
    },
  };

  await Bun.write("tokens/base/core/colors.json", JSON.stringify(sampleToken, null, 2));

  s.stop("Synapse Initialized.");
  logger.success("Created tokens/ directory with sample data.");
  logger.info("Run 'synapse' to start the dashboard.");
}

/**
 * Executes the full build pipeline refactored for Phase 2 concurrency.
 * 
 * @param format - Output format ('css' | 'tailwind').
 * @param colorFormat - Targeted color transformation.
 * @param dimensionUnit - Targeted dimension unit.
 * @param selectedBrands - Specific brands to target, or empty for all.
 * @param structure - Output file structure strategy.
 */
export async function runBuild(
  format: "css" | "tailwind" = "css",
  colorFormat: ColorFormat = "hex",
  dimensionUnit: DimensionUnit = "px",
  selectedBrands: string[] = [],
  structure: "detailed" | "single" = "detailed"
): Promise<void> {
  const startTime = performance.now();

  try {
    const outputDir = "_generated";
    await rm(outputDir, { recursive: true, force: true });
    await mkdir(outputDir, { recursive: true });

    // --- Step 1: Ingest All Tokens Concurrently ---
    logger.step("Core", "Ingesting Tokens...");
    const allFiles = await readLocalTokens("tokens");
    logger.done("Core", `Parsed ${allFiles.length} files.`);

    // Identify Base (Foundation) Files
    const baseFiles = allFiles.filter((f) => f.brand === "base");

    // Validation pass
    allFiles.forEach((file) => {
      // Pass brand context to normalizer
      const tokens = normalizeTokens(file.content, [], file.tier, file.brand);
      tokens.forEach((t) => validateToken(t));
    });

    const isTailwind = format === "tailwind";

    // --- Step 2: Component Pipeline (Structural CSS) ---
    // Generates the shared skeleton from the 'base' brand components.
    // For Tailwind, we skip standalone component generation as they are bundled per brand.
    if (!isTailwind) {
      logger.step("Graph", "Building Base Components...");
      const globalGraph = new DependencyGraph();
      
      baseFiles.forEach((file) => {
        const tokens = normalizeTokens(file.content, [], file.tier, file.brand);
        tokens.forEach((t) => globalGraph.addToken(deepClone(t)));
      });

      globalGraph.detectCycles();
      const globalResolved = globalGraph.resolve();
      const componentTokens = globalResolved.filter((t) => t.tier === "component");

      if (componentTokens.length > 0) {
        const componentOutputDir = join(outputDir, "components");
        await generateArtifacts(componentTokens, {
          outputDir: componentOutputDir,
          colorFormat,
          dimensionUnit,
          purpose: "css",
          structure: "detailed",
        });
        logger.done("Write", `_generated/components/ (${componentTokens.length} tokens split modularly)`);
      }
    }

    // --- Step 3: Brand Pipeline (Themes) ---
    const allBrands = await getAvailableBrands();
    const brandsToProcess = selectedBrands.length === 0 || selectedBrands.includes("all") 
      ? allBrands 
      : allBrands.filter((b) => selectedBrands.includes(b));

    /**
     * Processes a single brand's theme generation concurrently.
     * 
     * @param brand - The name of the brand to build.
     */
    const processBrand = async (brand: string) => {
      logger.step("Brand", `Building ${brand}...`);
      const brandGraph = new DependencyGraph();

      // 1. Normalize Base Tokens
      const baseTokens = baseFiles.flatMap(file => 
        normalizeTokens(file.content, [], file.tier, file.brand)
      );

      // 2. Normalize Brand Tokens
      const brandFiles = allFiles.filter((f) => f.brand === brand);
      const brandTokens = brandFiles.flatMap(file => 
        normalizeTokens(file.content, [], file.tier, file.brand)
      );

      // 3. Merge: Brand overrides Base
      const mergedTokens = DependencyGraph.mergeTokens(baseTokens, brandTokens);

      // 4. Populate Graph
      mergedTokens.forEach(t => brandGraph.addToken(deepClone(t)));

      brandGraph.detectCycles();
      const brandResolved = brandGraph.resolve();

      // Architecture Logic: 
      // Tailwind -> Bundle Everything (Single File)
      // CSS -> Skin Only (Core/Semantic), Components are external
      let finalTokens = brandResolved;
      let finalStructure = structure;
      let finalFilename = undefined;

      if (isTailwind) {
        // Pass ALL tokens (no filter)
        finalStructure = 'single';
        finalFilename = 'theme.css';
      } else {
        // Filter out components (they are in the shared skeleton)
        // Keep Core and Semantic. Also keep 'base' brand tokens if they are core/semantic (defaults).
        finalTokens = brandResolved.filter((t) => t.tier === "core" || t.tier === "semantic");
      }

      const brandOutputDir = join(outputDir, "brands", brand);
      await mkdir(brandOutputDir, { recursive: true });

      await generateArtifacts(finalTokens, {
        outputDir: brandOutputDir,
        colorFormat,
        dimensionUnit,
        purpose: format,
        structure: finalStructure,
        filename: finalFilename
      });

      logger.done("Write", `_generated/brands/${brand}/`);
    };

    // Phase 2: Parallelize brand builds
    await Promise.all(brandsToProcess.map(processBrand));

    const duration = ((performance.now() - startTime) / 1000).toFixed(2);
    logger.success(`Build Complete in ${duration}s`);
  } catch (error: any) {
    logger.fail("Build", "Process failed.");
    if (error.name === "ArchitectureViolationError") {
      const match = error.message.match(/Hierarchy Violation: '([^']+)' \(([^)]+)\) cannot depend on '([^']+)' \(([^)]+)\)/);
      if (match) formatHierarchyError([match[1], match[3]]);
      else logger.error(error.message);
    } else {
      logger.error(error.message);
      if (error.stack) console.error(error.stack);
    }
    throw error;
  }
}

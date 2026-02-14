/**
 * @file src/cli/commands.ts
 *
 * ## Summary
 * Implements the core business logic for the Synapse CLI commands.
 * Orchestrates the end-to-end flow from file reading to artifact generation.
 *
 * ## Responsibilities
 * - Initialize new projects (`init`).
 * - Run the build pipeline (`build`).
 *   - Ingestion (read/normalize).
 *   - Graph construction & Resolution.
 *   - Artifact Generation.
 * - Watch for file changes (`watch`).
 * - Validate architectural rules (`check`).
 *
 * ## Inputs
 * - CLI arguments/flags (passed via arguments to functions).
 * - Local token files.
 *
 * ## Outputs
 * - Generated files in `_generated/`.
 * - Console logs via `logger`.
 *
 * ## Side Effects
 * - File system reads/writes/deletes.
 * - Spawns file watchers.
 *
 * ## Error Behavior
 * - Catches and logs errors (ArchitectureViolation, CircularDependency).
 * - Re-throws critical errors to exit the process.
 *
 * ## Dependencies
 * - `../adapters/local-file`: Input.
 * - `../core/*`: Logic.
 * - `../generators/css`: Output.
 * - `../utils/*`: Helpers.
 *
 * ## Technical Docs
 * `runBuild` is the primary workhorse.
 * 1. Cleans `_generated`.
 * 2. Reads all tokens via `readLocalTokens`.
 * 3. Splits tokens into "Shared/Component" (Global foundation) and "Brand" specific.
 * 4. **Pipeline A (Components)**: Builds `index.css` for shared components.
 * 5. **Pipeline B (Brands)**: For each brand, merges Shared tokens + Brand tokens into a resolved graph and generates brand-specific artifacts.
 *
 * ## Layman’s Terms
 * The "Controller". When you type `synapse build`, this script takes charge.
 * It tells the Reader to get files, the Graph to figure out dependencies, and the Printer to write the CSS.
 * It also manages the "Watch" mode that sits there waiting for you to save a file.
 *
 * ## Visual Flow
 * [Command Call] -> [runBuild] -> [Read Files] -> [Build Graph] -> [Generate Artifacts] -> [Done]
 */

import * as p from '@clack/prompts';
import { setTimeout } from 'node:timers/promises';
import fs from 'fs-extra';
import path from 'path';
import { readLocalTokens, getAvailableBrands } from '../adapters/local-file';
import { normalizeTokens } from '../core/normalizer';
import { validateToken } from '../core/schema';
import { DependencyGraph } from '../core/graph';
import { generateArtifacts } from '../generators/css';
import { ColorFormat, DimensionUnit } from '../utils/transform';
import { SynapseToken } from '../core/types';
import { logger, formatHierarchyError } from '../utils/logger';

/**
 * Validates the token hierarchy without generating artifacts.
 * Currently a simulation/placeholder.
 */
export async function runValidation() {
    logger.info('Running validation...');
    // In a real scenario, this would dry-run the graph build
    await setTimeout(500);
    logger.success('Validation passed (simulation).');
}

/**
 * Creates a deep copy of an object.
 * Used to ensure graph operations don't mutate the original token registry during multi-brand builds.
 *
 * @param obj - Object to clone.
 * @returns Deep copy of the object.
 */
function deepClone<T>(obj: T): T {
    return JSON.parse(JSON.stringify(obj));
}

/**
 * Initializes a new Synapse project structure.
 * Creates `tokens/` directories and a sample token file.
 */
export async function runInit() {
    const s = p.spinner();
    s.start('Initializing Synapse...');
    
    await fs.ensureDir('tokens');
    await fs.ensureDir('tokens/shared');
    await fs.ensureDir('tokens/brands');
    
    // Create a sample token file to get them started
    const sampleToken = {
        "color": {
            "primary": {
                "value": "#3b82f6",
                "type": "color"
            }
        }
    };
    
    await fs.writeJSON('tokens/shared/colors.json', sampleToken, { spaces: 2 });
    
    s.stop('Synapse Initialized.');
    logger.success('Created tokens/ directory with sample data.');
    logger.info('Run "npx synapse" to start the dashboard.');
}

/**
 * Executes the full build pipeline.
 *
 * @param format - Output format ('css' | 'tailwind').
 * @param colorFormat - Color transformation target.
 * @param dimensionUnit - Dimension unit target.
 * @param selectedBrands - Specific brands to build, or 'all'.
 * @param structure - Output file structure ('detailed' | 'single').
 *
 * @throws {Error} If build fails (e.g., validation error).
 */
export async function runBuild(
    format: 'css' | 'tailwind' = 'css',
    colorFormat: ColorFormat = 'hex',
    dimensionUnit: DimensionUnit = 'px',
    selectedBrands: string[] = [],
    structure: 'detailed' | 'single' = 'detailed'
) {
    const startTime = performance.now();
    
    try {
        const outputDir = '_generated';
        await fs.remove(outputDir);
        await fs.ensureDir(outputDir);

        // --- Step 1: Ingest All Tokens ---
        logger.step('Core', 'Ingesting Tokens...');

        const allFiles = await readLocalTokens('tokens');
        logger.done('Core', `Parsed ${allFiles.length} files.`);
        
        // Separate Global tokens and Component tokens for the Structural Pipeline
        const globalUnresolved = allFiles.filter(f => f.brand === 'shared' || f.tier === 'component');

        for (const file of allFiles) {
            const tokens = normalizeTokens(file.content, [], (file as any).tier);
            tokens.forEach(t => validateToken(t));
        }

        // --- Step 2: Component Pipeline (Structural CSS) ---
        logger.step('Graph', 'Building Shared Components...');
        
        const globalGraph = new DependencyGraph();
        globalUnresolved.forEach(file => {
            const tokens = normalizeTokens(file.content, [], (file as any).tier);
            tokens.forEach(t => globalGraph.addToken(deepClone(t)));
        });
        
        globalGraph.detectCycles();
        const globalResolved = globalGraph.resolve();

        const componentTokens = globalResolved.filter(t => t.tier === 'component');
        
        if (componentTokens.length > 0) {
            const componentOutputDir = path.join(outputDir, 'components');
            await generateArtifacts(componentTokens, {
                outputDir: componentOutputDir,
                colorFormat,
                dimensionUnit,
                purpose: 'css',
                structure: 'single',
                filename: 'index.css'
            });
            logger.done('Write', `_generated/components/index.css (${componentTokens.length} tokens)`);
        }

        // --- Step 3: Brand Pipeline (Themes) ---
        const allBrands = await getAvailableBrands();
        let brandsToProcess: string[] = [];

        if (selectedBrands.length === 0 || selectedBrands.includes('all')) {
            brandsToProcess = allBrands;
        } else {
            brandsToProcess = allBrands.filter(b => selectedBrands.includes(b));
        }

        for (const brand of brandsToProcess) {
            logger.step('Brand', `Building ${brand}...`);

            const brandGraph = new DependencyGraph();
            
            // Load Global & Components (The foundation)
            globalUnresolved.forEach(file => {
                const tokens = normalizeTokens(file.content, [], (file as any).tier);
                tokens.forEach(t => brandGraph.addToken(deepClone(t)));
            });

            // Load Brand Specifics
            const brandFiles = allFiles.filter(f => f.brand === brand);
            brandFiles.forEach(file => {
                const tokens = normalizeTokens(file.content, [], (file as any).tier);
                tokens.forEach(t => brandGraph.addToken(deepClone(t)));
            });

            brandGraph.detectCycles();
            const brandResolved = brandGraph.resolve();

            const brandOutputDir = path.join(outputDir, 'brands', brand);
            await fs.ensureDir(brandOutputDir);

            await generateArtifacts(brandResolved, {
                outputDir: brandOutputDir,
                colorFormat,
                dimensionUnit,
                purpose: format,
                structure
            });
            
            logger.done('Write', `_generated/brands/${brand}/`);
        }

        const endTime = performance.now();
        const duration = ((endTime - startTime) / 1000).toFixed(2);
        
        logger.success(`Build Complete in ${duration}s`);

    } catch (error: any) {
        logger.fail('Build', 'Process failed.');
        
        if (error.name === 'ArchitectureViolationError') {
             // Extract context if possible, or just print message
             // The message format is: Hierarchy Violation: 'ID' (Tier) cannot depend on 'Alias' (Tier).
             // We can regex this to show a nice chain.
             const match = error.message.match(/Hierarchy Violation: '([^']+)' \(([^)]+)\) cannot depend on '([^']+)' \(([^)]+)\)/);
             if (match) {
                 formatHierarchyError([match[1], match[3]]);
             } else {
                 logger.error(error.message);
             }
        } else if (error.name === 'CircularDependencyError') {
             logger.error(error.message);
        } else {
             logger.error(error.message);
             if (error.stack) console.error(error.stack);
        }
        
        // Re-throw so CLI can exit with code 1 if needed
        throw error;
    }
}
/**
 * @file src/cli/index.ts
 *
 * ## Summary
 * The Main Entry Point for the Synapse CLI.
 * Sets up the `commander` program for flag-based execution and falls back to the interactive menu if no args are provided.
 *
 * ## Responsibilities
 * - Define CLI name, version, and description.
 * - Register commands (`init`, `check`, `watch`, `build`).
 * - Parse arguments.
 * - Route to Interactive Mode if zero-config start.
 *
 * ## Inputs
 * - `process.argv`
 *
 * ## Outputs
 * - Executes commands or shows menu.
 *
 * ## Side Effects
 * - Runs async main function.
 *
 * ## Error Behavior
 * - Commander handles argument parsing errors.
 *
 * ## Dependencies
 * - `commander`: For CLI flag parsing.
 * - `./menu`: Interactive mode.
 * - `./commands`: Command implementations.
 *
 * ## Technical Docs
 * Uses a "Zero-Config" pattern. `if (process.argv.length > 2)` implies flags are present, so use Commander.
 * Otherwise, assume human user and launch Interactive Menu.
 *
 * ## Layman’s Terms
 * The "Door". This is the first file that runs when you type `synapse`.
 * It checks if you gave it specific instructions (like "synapse build").
 * If you didn't, it opens the menu so you can choose what to do.
 *
 * ## Visual Flow
 * [Args?] --(Yes)--> [Commander] -> [Command]
 *    |
 *    --(No)--> [Interactive Menu]
 */

import { Command } from 'commander';
import fs from 'fs-extra';
import { showDashboard, showOnboarding } from './menu';
import { runBuild, runValidation, runInit } from './commands';

const program = new Command();

program
  .name('synapse')
  .description('Design Token Orchestrator')
  .version('0.4.0');

program
  .command('init')
  .description('Initialize a new Synapse project')
  .action(async () => {
    await runInit();
  });

program
  .command('check')
  .description('Validate token hierarchy and rules')
  .action(async () => {
    await runValidation();
  });

program
  .command('build')
  .description('Generate artifacts from tokens')
  .option('-f, --format <format>', 'Output format (css, tailwind)', 'css')
  .option('--color-format <format>', 'Color format (hex, rgb, hsl, oklch)', 'hex')
  .option('--dimension-unit <unit>', 'Dimension unit (px, rem, em)', 'px')
  .option('--brands <items>', 'Comma separated list of brands to build (or "all")', 'all')
  .action(async (options) => {
    const brands = options.brands === 'all' ? [] : options.brands.split(',').map((b: string) => b.trim());
    await runBuild(
        options.format,
        options.colorFormat as any,
        options.dimensionUnit as any,
        brands
    );
  });

// Zero-Config Entry Point
async function main() {
    // If arguments are provided, let Commander handle it
    if (process.argv.length > 2) {
        program.parse();
        return;
    }

    // Otherwise, enter Interactive Mode
    const hasTokens = await fs.pathExists('tokens');
    
    if (hasTokens) {
        await showDashboard();
    } else {
        await showOnboarding();
    }
}

main();

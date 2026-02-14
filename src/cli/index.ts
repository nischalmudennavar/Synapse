/**
 * @file src/cli/index.ts
 * 
 * ## Summary
 * The Main Entry Point for the Synapse CLI, optimized for the Bun runtime.
 * Orchestrates flag-based execution via `commander` and provides an interactive fallback.
 * 
 * ## Responsibilities
 * - Initialize and configure the CLI program metadata.
 * - Map command line arguments using `Bun.argv`.
 * - Route to either the high-speed build pipeline or the interactive TUI dashboard.
 */

import { Command } from "commander";
import { showDashboard } from "./menu";
import { runBuild, runValidation } from "./commands";

const program = new Command();

/**
 * Configure global program metadata.
 */
program
  .name("synapse")
  .description("High-performance Design Token Orchestrator (Bun-native)")
  .version("1.0.0");

/**
 * Registration: 'check' command.
 */
program
  .command("check")
  .description("Validate token hierarchy and architectural rules")
  .action(async () => {
    await runValidation();
  });

/**
 * Registration: 'build' command.
 * Optimized for Bun's concurrent execution model.
 */
program
  .command("build")
  .description("Generate production-ready artifacts from design tokens")
  .option("-f, --format <format>", "Output format (css, tailwind)", "css")
  .option("--color-format <format>", "Color format (hex, rgb, hsl, oklch)", "hex")
  .option("--dimension-unit <unit>", "Dimension unit (px, rem, em)", "px")
  .option("--brands <items>", "Comma separated list of brands to build (or 'all')", "all")
  .action(async (options) => {
    const brands = options.brands === "all" ? [] : options.brands.split(",").map((b: string) => b.trim());
    await runBuild(options.format, options.colorFormat as any, options.dimensionUnit as any, brands);
  });

/**
 * Registration: 'menu' command.
 * Launches the interactive TUI dashboard.
 */
program
  .command("menu")
  .description("Launch the interactive Synapse dashboard")
  .action(async () => {
    await showDashboard();
  });

/**
 * Main execution entry point.
 * Strips Bun runtime arguments and routes the command.
 */
async function main(): Promise<void> {
  program.parse(Bun.argv);
  
  // If no arguments were passed, show help
  if (Bun.argv.length <= 2) {
    program.help();
  }
}

// Start execution
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
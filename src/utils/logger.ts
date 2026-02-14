/**
 * @file src/utils/logger.ts
 *
 * ## Summary
 * Centralized logging utility for the CLI.
 * Wraps `picocolors` to provide semantic log levels and consistent formatting.
 *
 * ## Responsibilities
 * - Standardize log output format.
 * - Provide colored output for different message types (info, success, error).
 * - Format specific error types (hierarchy violations) visually.
 *
 * ## Inputs
 * - Message strings and metadata.
 *
 * ## Outputs
 * - Writes to `stdout` / `stderr`.
 *
 * ## Side Effects
 * - Console IO.
 *
 * ## Error Behavior
 * - None.
 *
 * ## Dependencies
 * - `picocolors`: For terminal coloring.
 *
 * ## Technical Docs
 * Exports a `logger` object with methods like `step`, `done`, `fail`.
 * `formatHierarchyError` provides a specialized ASCII visualization for architectural violations.
 *
 * ## Layman’s Terms
 * The "Voice" of the tool. It makes sure the output looks nice, uses the right colors (green for good, red for bad),
 * and prints helpful messages when things go wrong.
 *
 * ## Visual Flow
 * [Log Request] -> [Logger] -> [Terminal Output]
 */

import pc from 'picocolors';

/**
 * Global CLI logger instance.
 */
export const logger = {
  /**
   * Log low-priority information (dimmed).
   */
  info: (msg: string) => console.log(pc.dim(msg)),

  /**
   * Log success message (green).
   */
  success: (msg: string) => console.log(pc.green(msg)),

  /**
   * Log warning message (yellow).
   */
  warn: (msg: string) => console.log(pc.yellow(msg)),

  /**
   * Log error message (red).
   */
  error: (msg: string) => console.log(pc.red(msg)),
  
  // --- Semantic Loggers ---

  /**
   * Log a major step in a process.
   * @param stage - The name of the stage (e.g., "Core", "Graph").
   * @param msg - The description of the action.
   */
  step: (stage: string, msg: string) => {
    console.log(`${pc.blue(`[${stage}]`)} ${msg}`);
  },
  
  /**
   * Log a completed step.
   * @param stage - The name of the stage.
   * @param msg - Completion details.
   */
  done: (stage: string, msg: string) => {
    console.log(`${pc.green(`[${stage}]`)} ${pc.dim('✔')} ${msg}`);
  },

  /**
   * Log a failed step.
   * @param stage - The name of the stage.
   * @param msg - Failure details.
   */
  fail: (stage: string, msg: string) => {
    console.log(`${pc.red(`[${stage}]`)} ${pc.bold('✖')} ${msg}`);
  },

  /**
   * Log a metric or statistic.
   * @param label - Metric name.
   * @param value - Metric value.
   */
  metric: (label: string, value: string | number) => {
    console.log(pc.dim(`${label}: `) + pc.cyan(value));
  }
};

/**
 * Visually formats a hierarchy violation error chain.
 *
 * @param chain - Array of token IDs involved in the violation.
 * @example
 * ```ts
 * formatHierarchyError(['semantic.color.bg', 'component.button.bg']);
 * ```
 */
export function formatHierarchyError(chain: string[]) {
    console.log(pc.red('\nArchitecture Violation Detected:'));
    chain.forEach((node, i) => {
        const indent = '  '.repeat(i);
        const arrow = i < chain.length - 1 ? ' ↴' : '';
        console.log(`${indent}${pc.bgRed(pc.white(` ${node} `))}${arrow}`);
    });
    console.log(pc.dim('\nCore tokens cannot depend on Components.'));
}
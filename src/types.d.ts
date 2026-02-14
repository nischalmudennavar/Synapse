/**
 * @file src/types.d.ts
 *
 * ## Summary
 * Ambient type declarations for the project.
 * Primarily used to provide type definitions for untyped or loosely typed third-party libraries.
 *
 * ## Responsibilities
 * - Define module signatures for `culori` (which may lack official types in some versions or setups).
 *
 * ## Inputs
 * - None.
 *
 * ## Outputs
 * - Ambient types in global scope.
 *
 * ## Side Effects
 * - None.
 *
 * ## Technical Docs
 * Declares `culori` module export to suppress TS errors ("Could not find declaration file").
 *
 * ## Layman’s Terms
 * The "Dictionary". Some external tools we use don't come with their own instruction manual (types).
 * This file writes a quick manual for them so TypeScript doesn't complain.
 */

declare module 'culori' {
    export function parse(color: string): any;
    export function formatHex(color: any): string;
    export function formatRgb(color: any): string;
    export function formatHsl(color: any): string;
    export function formatCss(color: any): string;
    export function converter(mode: string): (color: any) => any;
}
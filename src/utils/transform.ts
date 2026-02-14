/**
 * @file src/utils/transform.ts
 *
 * ## Summary
 * Utilities for transforming token values between different formats (color spaces, units).
 * Primarily used by the Artifact Generator to produce output-specific values.
 *
 * ## Responsibilities
 * - Convert colors between Hex, RGB, HSL, and OKLCH.
 * - Normalize and convert dimension units (px, rem, em).
 * - Handle raw value parsing safely.
 *
 * ## Inputs
 * - `value`: Raw token value string.
 * - `format` or `unit`: Target output format/unit.
 *
 * ## Outputs
 * - Transformed value string ready for CSS/Output.
 *
 * ## Side Effects
 * - None (pure functions).
 *
 * ## Error Behavior
 * - Returns original value if parsing fails or if value is a variable reference.
 *
 * ## Dependencies
 * - `culori`: For robust color parsing and conversion.
 *
 * ## Technical Docs
 * - `transformColor`: Uses `culori` to parse and format. Handles `oklch` via converter.
 * - `transformDimension`: Assumes 16px base for REM/EM conversions. Regex parsing.
 *
 * ## Layman’s Terms
 * The "Translator". If you wrote "blue" but need "#0000FF" for the browser, this does that.
 * If you wrote "16px" but want "1rem", this does that too.
 *
 * ## Visual Flow
 * [Resolved Value] -> [Transformer] -> [Formatted CSS Value]
 */

// @ts-ignore
import { converter, formatHex, formatRgb, formatHsl, formatCss, parse } from 'culori';

/** Supported output color formats. */
export type ColorFormat = 'hex' | 'rgb' | 'hsl' | 'oklch';

/** Supported output dimension units. */
export type DimensionUnit = 'px' | 'rem' | 'em';

// Initialize OKLCH converter once
const toOklch = converter('oklch');

/**
 * Transforms a color string into the specified format.
 * Skips transformation if the value contains an alias or CSS variable.
 *
 * @param value - The color value string (e.g., "#fff", "rgb(0,0,0)").
 * @param format - The target format ('hex', 'rgb', 'hsl', 'oklch').
 * @returns The transformed color string, or original if invalid.
 *
 * @example
 * ```ts
 * transformColor("#ff0000", "rgb") // "rgb(255, 0, 0)"
 * ```
 */
export function transformColor(value: string, format: ColorFormat): string {
    if (value.includes('{') || value.startsWith('var(')) return value;
    
    const parsed = parse(value);
    if (!parsed) return value;

    if (format === 'hex') {
        return formatHex(parsed);
    }
    if (format === 'rgb') {
        return formatRgb(parsed);
    }
    if (format === 'hsl') {
        return formatHsl(parsed);
    }
    if (format === 'oklch') {
        // culori's formatCss handles oklch if supported or we format manually
        // culori v2/3 might vary. formatCss(parsed, 'oklch') works in newer versions
        // Let's try standard formatCss which usually tries to match the mode or use a converter
        const oklch = toOklch(parsed);
        if (oklch) {
            return formatCss(oklch);
        }
    }
    return value;
}

/**
 * Transforms a dimension string into the specified unit.
 * Assumes a base font-size of 16px for REM/EM calculations.
 *
 * @param value - The dimension value (e.g., "16px", "1rem", "1.5").
 * @param unit - The target unit ('px', 'rem', 'em').
 * @returns The transformed dimension string.
 *
 * @example
 * ```ts
 * transformDimension("16px", "rem") // "1rem"
 * ```
 */
export function transformDimension(value: string, unit: DimensionUnit): string {
    if (value.includes('{') || value.startsWith('var(')) return value;
    
    // Simple regex to parse value and unit
    const match = value.match(/^([\d.]+)(px|rem|em)?$/);
    if (!match) return value;
    
    const val = parseFloat(match[1]);
    const currentUnit = match[2] || 'px';

    // Normalize to px first
    let pxVal = val;
    if (currentUnit === 'rem' || currentUnit === 'em') {
        pxVal = val * 16;
    }

    if (unit === 'px') {
        return `${pxVal}px`;
    }
    
    if (unit === 'rem' || unit === 'em') {
        const converted = pxVal / 16;
        // Strip trailing zeros if integer
        return `${converted}${unit}`;
    }
    
    return value;
}
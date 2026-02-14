/**
 * @file src/cli/menu.ts
 *
 * ## Summary
 * Implements the Interactive CLI Menu using `@clack/prompts`.
 * Provides a user-friendly way to configure and run Synapse without memorizing flags.
 *
 * ## Responsibilities
 * - Display welcome banner.
 * - Detect project state (initialized vs uninitialized).
 * - Prompt user for actions (Build, Watch, Validate).
 * - Collect build configuration (Format, Units, Brands) via selection menus.
 * - Delegate execution to `commands.ts`.
 *
 * ## Inputs
 * - User keyboard interaction.
 *
 * ## Outputs
 * - Interactive prompts in stdout.
 *
 * ## Side Effects
 * - Calls `commands.ts` functions which have side effects.
 *
 * ## Error Behavior
 * - Handles user cancellation (`Ctrl+C`) gracefully.
 *
 * ## Dependencies
 * - `@clack/prompts`: For UI components.
 * - `fs-extra`: To check project state.
 * - `./commands`: To execute actions.
 *
 * ## Technical Docs
 * `showDashboard` determines if tokens exist. If not, `showOnboarding` is called.
 * The dashboard uses a "Build" -> "Configure" -> "Run" flow.
 *
 * ## Layman’s Terms
 * The "Menu". It's the visual interface you see when you just run `synapse`.
 * It asks "What do you want to do?" and "What settings do you prefer?" so you don't have to type long commands.
 *
 * ## Visual Flow
 * [User Input] -> [Menu System] -> [Configuration Object] -> [Command Execution]
 */

import * as p from '@clack/prompts';
import { runBuild, runValidation, runInit } from './commands';
import { getAvailableBrands } from '../adapters/local-file';
import pc from 'picocolors';
import fs from 'fs-extra';

/**
 * Displays the onboarding flow for new projects.
 * Prompts to initialize if no tokens are found.
 */
export async function showOnboarding() {
    console.clear();
    p.intro(`${pc.bgBlue(pc.white(' SYNAPSE '))}`);

    const shouldInit = await p.confirm({
        message: 'No tokens found. Initialize Synapse project?',
    });

    if (shouldInit) {
        await runInit();
    } else {
        p.outro('Goodbye!');
        process.exit(0);
    }
}

/**
 * Displays the main dashboard for existing projects.
 * Allows selecting actions and configuring build options interactively.
 */
export async function showDashboard() {
    console.clear();
    
    const brands = await getAvailableBrands().catch(() => []);
    const brandCount = brands.length;
    
    p.intro(`${pc.bgBlue(pc.white(' SYNAPSE v0.4.0 '))} ${pc.dim(`• ${brandCount} Brands Detected`)}`);

    const action = await p.select({
        message: 'What would you like to do?',
        options: [
            { value: 'build-all', label: 'Build All', hint: 'Compile all brands' },
            { value: 'build-brand', label: 'Build Specific Brand...', hint: 'Choose one' },
            { value: 'validate', label: 'Validate', hint: 'Check hierarchy rules' },
            { value: 'exit', label: 'Exit' }
        ],
    });

    if (p.isCancel(action)) {
        p.outro('Goodbye!');
        process.exit(0);
    }

    if (action === 'build-all' || action === 'build-brand') {
        let selectedBrands: string[] = ['all'];
        
        if (action === 'build-brand') {
            const selectedBrand = await p.select({
                message: 'Select a brand:',
                options: brands.map(b => ({ value: b, label: b }))
            });
            
            if (p.isCancel(selectedBrand)) return showDashboard();
            selectedBrands = [selectedBrand as string];
        }

        const purpose = await p.select({
            message: 'What is the primary purpose of this export?',
            options: [
                { value: 'css', label: 'CSS', hint: 'Standard CSS Variables for vanilla/traditional projects.' },
                { value: 'tailwind', label: 'TailwindV4', hint: 'Tailwind v4 native CSS with @theme block.' }
            ],
        });

        if (p.isCancel(purpose)) return showDashboard();

        const structure = await p.select({
            message: 'How should the output be structured?',
            options: [
                { value: 'detailed', label: 'Detailed', hint: 'Split into core.css, semantic.css, and index.css (Maintains Hierarchy).' },
                { value: 'single', label: 'Single', hint: 'Flatten everything into one vars.css file (Best for simple projects).' }
            ],
        });

        if (p.isCancel(structure)) return showDashboard();

        const colorFormat = await p.select({
            message: 'Select preferred color format:',
            options: [
                { value: 'hex', label: 'HEX', hint: '#ffffff' },
                { value: 'rgb', label: 'RGB', hint: 'rgb(255, 255, 255)' },
                { value: 'hsl', label: 'HSL', hint: 'hsl(0, 0%, 100%)' },
                { value: 'oklch', label: 'OKLCH', hint: 'oklch(1 0 0)' }
            ],
        });

        if (p.isCancel(colorFormat)) return showDashboard();

        const dimensionUnit = await p.select({
            message: 'Select preferred dimension unit:',
            options: [
                { value: 'px', label: 'Pixels', hint: '16px' },
                { value: 'rem', label: 'REM', hint: '1rem' },
                { value: 'em', label: 'EM', hint: '1em' }
            ],
        });

        if (p.isCancel(dimensionUnit)) return showDashboard();
        
        await runBuild(purpose as any, colorFormat as any, dimensionUnit as any, selectedBrands, structure as any);
    } else if (action === 'validate') {
        await runValidation();
    } else if (action === 'exit') {
        p.outro('Goodbye!');
        process.exit(0);
    }
}

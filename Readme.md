# Synapse: Design Token Compiler (v1.0.0)

Synapse is a production-ready, high-performance Design Token Orchestrator built natively for the **Bun** runtime. It compiles platform-agnostic JSON tokens into optimized CSS artifacts, enforcing a strict architectural hierarchy (Shared -> Core -> Semantic -> Component) and supporting modern workflows like **Tailwind CSS v4** out of the box.

## 🚀 Quick Start

**Interactive Mode:**
Launch the **Interactive Dashboard** to browse detected brands and configure your build.

```bash
# Using Bun (Recommended)
bun build:tokens

# Or directly via the CLI
synapse menu
```

## ✍️ Defining Tokens

Synapse is flexible with input. You can write tokens in three formats, and they can be mixed within the same project.

### 1. W3C Standard (Recommended)
Explicit types and values. Best for long-term stability and tool interoperability.
```json
{
  "color": {
    "primary": {`
      "$value": "#3b82f6",
      "$type": "color"
    }
  }
}
```

### 2. Legacy / Style Dictionary
Traditional format using `value` and `type` keys.
```json
{
  "spacing": {
    "small": {
      "value": "0.5rem",
      "type": "dimension"
    }
  }
}
```

### 3. Implicit / Concise
Just key-value pairs. Synapse infers the type (Color, Dimension, etc.) automatically via its **Enhanced Normalization** engine.
```json
{
  "font": {
    "family": {
      "sans": "Inter, system-ui, sans-serif"
    }
  },
  "brand": {
    "blue": "#3b82f6"
  }
}
```

### Aliasing
Reference other tokens using `{dot.notation}`.
```json
{
  "button": {
    "bg": { "$value": "{color.primary}" }
  }
}
```

---

## 🎛 Usage Strategies

Synapse is built for scale, supporting multi-brand systems natively with concurrent build pipelines. Every build run automatically clears the `_generated/` directory to ensure artifacts are fresh.

### 1. The "Modern Stack" (Recommended)
**Best for:** Projects using Tailwind CSS v4.
**Goal:** Keep tokens organized while leveraging Tailwind's native variable detection.

*   **Purpose:** `TailwindV4`
*   **Structure:** `Single` (Automated Bundle)

**Command:**
```bash
synapse build --format tailwind --brands all
```

**Output:**
Generates a single `theme.css` per brand containing **everything**: Component variables, Primitives (Core), Semantic aliases, and the `@theme` block. No imports.

```css
/* _generated/brands/neon-tech/theme.css */
:root {
  /* COMPONENT SKELETON */
  --component-button-bg: var(--semantic-action-primary);

  /* SKIN */
  --core-blue-500: #3b82f6;
  --semantic-action-primary: var(--core-blue-500);
}

@theme {
  --color-primary: var(--semantic-action-primary);
  --spacing-4: var(--space-4);
}
```

---

### 2. The "Traditionalist"
**Best for:** Vanilla CSS, SASS, or projects not using Tailwind.
**Goal:** Strict separation of concerns using standard CSS Custom Properties.

*   **Purpose:** `CSS`
*   **Structure:** `Detailed`

**Command:**
```bash
synapse build --format css --brands all
```

**Output:**
Generates an `index.css` acting as an aggregator. Components are split into modular files (e.g., `button.css`) and tracked via a manifest.

```css
/* _generated/brands/neon-tech/index.css */
@import "../../components/index.css"; /* Aggregator for modular components */
@import "./core.css";
@import "./semantic.css";
```

---

### 3. The "Quick Prototype" / "Drop-in"
**Best for:** Small projects, CodePens, or simple integrations where file management is overhead.
**Goal:** One file, all tokens.

*   **Purpose:** `CSS`
*   **Structure:** `Single`

**Command:**
```bash
# Flatten everything into vars.css
synapse build --format css --brands neon-tech --structure single
```

**Output:**
A single `vars.css` file containing every variable from Core, Semantic, and Component tiers.

---

## 🖥 CLI Reference (CI/CD)

For headless environments (GitHub Actions, Vercel), use strict flags to bypass the interactive menu.

| Command | Description |
| :--- | :--- |
| `synapse menu` | Launch the interactive TUI dashboard |
| `synapse build` | Generate production-ready artifacts |
| `synapse check` | Validate token hierarchy and rules |

| Flag (for `build`) | Default | Description |
| :--- | :--- | :--- |
| `--brands <list>` | `all` | Comma-separated list of brands to build (e.g., `neon-tech,crimson-corp`) |
| `-f, --format <type>` | `css` | **`css`** (Standard Variables) or **`tailwind`** (Tailwind v4 @theme) |
| `--color-format <fmt>` | `hex` | `hex`, `rgb`, `hsl`, `oklch` |
| `--dimension-unit <unit>` | `px` | `px`, `rem`, `em` |

**Example:**
```bash
synapse build --brands neon-tech --format tailwind --color-format oklch --dimension-unit rem
```

## 📂 Directory Structure & Tiers

Synapse strictly determines a token's **Tier** (Core, Semantic, Component) based on the file's location within `tokens/`. The `base` directory serves as the system's DNA (Fallbacks/Defaults), while `brands` contains overrides.

**Rules:**
1.  **Base**: The default brand/foundation.
2.  **Core**: File path contains `core`. (Rank 1)
3.  **Semantic**: File path contains `semantic`. (Rank 2)
4.  **Component**: File path contains `component`. (Rank 3)
5.  **Brand**: File path starts with `tokens/brands/<brand_name>/`.

```
/tokens
├── /base                      # System DNA (Default Brand)
│   ├── /core
│   │   ├── base.json          # Shared primitives (neutrals, spacing)
│   ├── /semantic
│   │   └── contract.json      # Shared interface/contract for semantic aliases
│   └── /components            # Shared Component Skeleton
│       ├── button.json
│       └── ...
├── /brands
│   ├── /neon-tech
│   │   ├── /core              # Brand-specific primitives (palette.json)
│   │   └── /semantic          # Brand implementation of the semantic contract
│   ├── /crimson-corp
│   │   └── ...
│   └── /royal-bank
│       └── ...
```

**Hierarchy Rule:** A token in a specific tier cannot reference a token in a higher tier (e.g., *Core* cannot reference *Component*). **Inheritance Rule:** Brand tokens override Base tokens if they share the same ID.

## 🛠 Architecture & Performance

*   **Bun-Native Engine**: Migrated to the Bun runtime for ultra-fast compilation and concurrent brand processing.
*   **Architecture Enforcement**: Synapse throws errors for hierarchy violations and circular dependencies.
*   **Contract-First Resolution**: Component tokens maintain `var()` references to semantic variables instead of hard-coding resolved values.
*   **Modular Components**: Generates individual CSS files per component (e.g., `button.css`, `card.css`) with an automated manifest.
*   **Binary Compilation**: Ship as a standalone executable via `bun build --compile`.
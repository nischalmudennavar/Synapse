# Synapse Token Format Specification

**Version:** 1.0
**Status:** Authoritative

This document defines the contract for design token files accepted by the Synapse compiler. It details the required folder structure, supported JSON formats, and validation rules.

---

## Section A: System Contract

Synapse uses a **strict architectural hierarchy** to organize design tokens. This ensures maintainability and prevents circular dependencies.

### Core Concepts

| Concept | Description |
| :--- | :--- |
| **Tier** | The architectural layer of a token. Must be one of: `Shared`, `Core`, `Semantic`, `Component`. |
| **Brand** | A top-level scope for multi-brand systems. Brand tokens can override Shared tokens. |
| **Token ID** | A unique dot-notation string derived from the JSON path (e.g., `color.brand.primary`). |
| **Alias** | A reference to another token's value using the syntax `{token.id}`. |

### Tier Hierarchy (Strict Order)

Dependencies must flow **down** the hierarchy. A lower-tier token cannot depend on a higher-tier token.

1.  **Shared** (Rank 0): Global primitive values (Brand agnostic or Base).
2.  **Core** (Rank 1): Base design decisions (Palettes, Spacing scales).
3.  **Semantic** (Rank 2): Context-aware aliases (Usage intent, e.g., `action-bg`).
4.  **Component** (Rank 3): Component-specific overrides (e.g., `button-primary-bg`).

### File Path Inference

Synapse infers metadata directly from the file path within the `tokens/` directory.

-   **Brand Inference**:
    -   `tokens/brands/<brand-name>/...` -> Brand = `<brand-name>`
    -   All other paths -> Brand = `shared`

-   **Tier Inference**:
    -   `.../core/...` -> Tier = `core`
    -   `.../semantic/...` -> Tier = `semantic`
    -   `.../component/...` or `.../components/...` -> Tier = `component`
    -   `.../shared/...` -> Tier = `shared`
    -   `.../global/...` -> Tier = `shared` (Legacy compatibility)
    -   *Default if unmatched*: `core` (with warning)

---

## Section B: Folder Structure

### 1. Multi-Brand Detailed Structure (Recommended)

This structure supports multiple themes/brands overriding a shared foundation.

```text
tokens/
├── shared/                  # Brand-agnostic foundation
│   ├── core/
│   │   ├── colors.json
│   │   └── spacing.json
│   └── semantic/
│       └── global-semantic.json
├── brands/                  # Brand-specific overrides
│   ├── neon-tech/
│   │   ├── core/
│   │   │   └── brand-colors.json
│   │   └── semantic/
│   │       └── theme.json
│   └── crimson-corp/
│       └── core/
│           └── brand-colors.json
└── components/              # Shared component definitions
    ├── button.json
    └── input.json
```

### 2. Single-Brand Simplified Structure

For projects without multiple brands, everything can live at the top level.

```text
tokens/
├── shared/
│   ├── core/
│   │   └── palette.json
│   └── semantic/
│       └── theme.json
└── components/
    └── library.json
```

### 3. Legacy Compatibility

Synapse supports the `global` folder name for backwards compatibility with earlier versions. It maps internally to the `shared` tier.

```text
tokens/
└── global/       # Maps to Tier: 'shared'
    └── colors.json
```

---

## Section C: Supported JSON Shapes

Synapse allows mixing these formats, even within the same file.

### 1. W3C Format (Recommended)

The standard format proposed by the W3C Design Tokens Community Group.

```json
{
  "color": {
    "primary": {
      "$value": "#3b82f6",
      "$type": "color",
      "$description": "Main brand color"
    }
  }
}
```

*   **Normalization**: ID `color.primary`, Value `#3b82f6`.
*   **Type**: Taken explicitly from `$type`.

### 2. Legacy / Style Dictionary Format

Common in existing design system tooling.

```json
{
  "spacing": {
    "sm": {
      "value": "8px",
      "type": "dimension"
    }
  }
}
```

*   **Normalization**: ID `spacing.sm`, Value `8px`.
*   **Type**: Taken explicitly from `type`.

### 3. Implicit / Primitive Format

Useful for rapid prototyping or simple configuration.

```json
{
  "radius": {
    "md": "8px"
  },
  "brand": {
    "blue": "#3b82f6"
  }
}
```

*   **Normalization**: ID `radius.md`, Value `8px`.
*   **Type**: Inferred from value (e.g., `#...` -> color, `...px` -> dimension).

---

## Section D: JSON Schemas

Machine-readable schemas are available in `docs/schemas/`.

*   [`token-node-w3c.schema.json`](./schemas/token-node-w3c.schema.json)
*   [`token-node-legacy.schema.json`](./schemas/token-node-legacy.schema.json)
*   [`token-file.schema.json`](./schemas/token-file.schema.json)

**Constraint Checklist**:
-   **Keys**: Must match `^[a-zA-Z0-9.-]+$` (Alphanumeric, dots, hyphens).
-   **Values**: String, Number, or Object (if nested).
-   **Metadata**: Keys starting with `$` (e.g., `$extensions`) are ignored during compilation but preserved in the node source.

---

## Section E: Alias & Dependency Rules

### Syntax
Use curly braces to reference another token ID.

*   **Valid**: `"{color.core.blue.500}"`
*   **Valid (in composite)**: `"1px solid {color.border.default}"`
*   **Invalid**: `var(--color-core-blue-500)` (This is CSS, not a token alias)

### Architectural Constraints

| Dependent Tier | Can Depend On | Forbidden |
| :--- | :--- | :--- |
| **Shared** | Shared | Core, Semantic, Component |
| **Core** | Shared, Core | Semantic, Component |
| **Semantic** | Shared, Core, Semantic | Component |
| **Component** | All Tiers | None |

**Reasoning**: Prevents "pollution" where a foundational color accidentally relies on a specific button state.

---

## Section F: Validation Examples

### ❌ Invalid: Hierarchy Violation

*File: `tokens/shared/core/colors.json`* (Tier: Core)
```json
{
  "brand": {
    "primary": { "$value": "{button.bg.primary}" }
  }
}
```
**Error**: `Hierarchy Violation: 'brand.primary' (core) cannot depend on 'button.bg.primary' (component).`

### ❌ Invalid: Circular Dependency

*File: `tokens/shared/semantic/theme.json`*
```json
{
  "fg": { "default": "{bg.default}" },
  "bg": { "default": "{fg.default}" }
}
```
**Error**: `Circular dependency detected: fg.default -> bg.default -> fg.default`

### ✅ Valid: Correct Layering

*File: `tokens/shared/core/palette.json`*
```json
{ "blue": { "500": "#3b82f6" } }
```

*File: `tokens/shared/semantic/actions.json`*
```json
{ "action": { "primary": "{blue.500}" } }
```

---

## Section G: Migration Guidance

### Converting from Figma / Style Dictionary

1.  **Export**: Ensure your export tool produces JSON.
2.  **Organize**: Move files into `tokens/shared/core`, `tokens/shared/semantic`, etc. based on their content.
3.  **Rename**: Synapse auto-generates names (e.g., `color.blue` -> `--color-blue`). If your existing CSS uses different naming, use the `semantic` tier to map old names to new tokens.

### Common Field Mapping

| External Field | Synapse Handling |
| :--- | :--- |
| `$value` / `value` | **Primary Value** (Parsed & Normalized) |
| `$type` / `type` | Used for transformation logic (Color vs Dimension) |
| `$description` | Preserved in `SynapseToken.description` |
| `$extensions` | Preserved in `SynapseToken.modes` (if `mode` key exists) |
| `collection` | Ignored (Folder structure dictates organization) |
| `mode` | Ignored (File location dictates brand) |


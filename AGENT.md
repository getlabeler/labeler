# AGENT.md — Developer & AI Agent Guide for Labeler

## Project Overview

**Labeler** is a Chromium browser extension (Manifest V3) designed to prevent environment mistakes (e.g., executing destructive actions in production thinking it is staging) by overlaying clear visual cues (banners, badges, borders, tab titles) on web applications. Rules match against hostnames, URL paths, query parameters, cookies, session storage, and local storage.

- **Current Status**: Early Foundation / Pre-Alpha.
- **Repository Root**: `/mnt/c/Users/benja/Documents/development/labeler/labeler`
- **Project Glossary**: Refer to [glossary.md](file:///mnt/c/Users/benja/Documents/development/labeler/labeler/glossary.md) for canonical project terminology, 4-stage pipeline definitions, UI screen/view names, and architectural concepts.

---

## Tech Stack & Tooling

| Component | Technology | Version / Details |
|---|---|---|
| **Runtime & Package Manager** | Bun | Latest |
| **Framework** | React | 19.2.x |
| **Bundler** | Vite | 7.3.x |
| **Language** | TypeScript | 5.9.x (Strict mode) |
| **Schema Validation** | Zod | 4.x (`src/schema/labeler-rules.ts`) |
| **UI Workbench** | Storybook | 8.6.x (`@storybook/react-vite`) |
| **Linter** | ESLint | 9.x flat config |
| **Target Platform** | Chrome Extension | Manifest V3 |

---

## Essential Commands

Always use **Bun** (do not use `npm` or `yarn` unless explicitly requested).

```bash
# Install dependencies
bun install

# Run Vite dev server (UI popup preview in browser)
bun run dev

# Run Storybook development server on port 6006
bun run storybook

# Build static Storybook documentation/preview
bun run build-storybook

# Production build (outputs to build/)
bun run build

# Watch mode for extension building during active development
bun run build:watch

# Run fast unit tests
bun test

# Run mock target sites for manual or automated testing
bun run test:mocks

# Run automated Playwright end-to-end tests against mock sites
bun run test:e2e

# Run Playwright tests with UI debugger
bun run test:e2e:ui

# Lint code
bun run lint
```

### Loading Extension in Chrome / Chromium

1. Run `bun run build` (or `bun run build:watch`).
2. Navigate to `chrome://extensions` in Chromium/Chrome.
3. Enable **Developer mode** (toggle in upper right).
4. Click **Load unpacked** and select the `/build` directory.

---

## Repository Structure

```
labeler/
├── .storybook/                  # Storybook configuration & preview settings
│   ├── main.ts
│   └── preview.ts
├── public/
│   ├── manifest.json            # Chrome extension manifest (MV3)
│   ├── icon.svg                 # Vector icon (🏷️)
│   ├── icon-16.png              # 16x16 icon (🏷️)
│   ├── icon-32.png              # 32x32 icon (🏷️)
│   ├── icon-48.png              # 48x48 icon (🏷️)
│   ├── icon-128.png             # 128x128 extension icon (🏷️)
│   └── stamp.png                # Extension icon / brand asset (🏷️)
├── design_docs/
│   ├── prd.md                   # Product Requirements Document
│   └── tdd.md                   # Technical Design Document (WIP)
├── src/
│   ├── components/              # Reusable React components
│   │   ├── Button.tsx
│   │   ├── EllipsisMenu.tsx
│   │   ├── Header.tsx
│   │   └── LabelList.tsx
│   ├── schema/
│   │   ├── index.ts
│   │   ├── labeler-rules.schema.json
│   │   └── labeler-rules.ts     # Zod schema definitions (Rule, Banner, Label)
│   ├── App.css
│   ├── App.tsx                  # Main popup interface
│   ├── index.css
│   └── main.tsx                 # Popup entry point
├── build/                       # Build output target loaded into Chrome
├── specs/                       # Hierarchical specifications in Gherkin syntax (spec.md)
├── tasks/                       # Structured development tasks & roadmap
│   ├── documentation/           # Docs, README updates, TDD
│   ├── build-and-config/        # Vite multi-entry & Manifest V3 config
│   ├── storage/                 # Storage abstraction & dev fallback
│   ├── rule-engine/             # Evaluation engine for URL/cookie/storage
│   ├── injection-engine/        # Shadow DOM renderer & tab customizer
│   └── popup-ui/                # Popup React UI, Rule editor, Import/Export
├── package.json
├── tsconfig.json
├── vite.config.ts
├── README.md
├── glossary.md                  # Canonical terms, pipeline concepts, and UI page names
└── AGENT.md                     # This file
```

---

## Core Architecture & Extension Components

A functional extension requires three key layers:

```
┌────────────────────────────────────────────────────────┐
│ Extension Popup (React UI)                             │
│ - Create / Edit / Delete rules                         │
│ - Import / Export JSON                                 │
│ - Saved to chrome.storage.local                        │
└───────────────────────┬────────────────────────────────┘
                        │ Reads / Writes storage
┌───────────────────────▼────────────────────────────────┐
│ Storage Layer (`chrome.storage.local` / `sync`)        │
└───────────────────────┬────────────────────────────────┘
                        │ Syncs rules
┌───────────────────────▼────────────────────────────────┐
│ Content Script (Injected on matching pages)            │
│ - Evaluates URL & Page Storage against rules           │
│ - Injects Shadow DOM UI (Banners, Borders, Badges)    │
│ - Updates Document Title / Favicon if configured       │
└────────────────────────────────────────────────────────┘
```

1. **Popup UI (`src/App.tsx`, `index.html`)**:
   - Allows users to search, add, edit, duplicate, and toggle environment labels.
   - Saves rule definitions validated with Zod (`labelerRulesSchema`).

2. **Content Script (`src/content/index.ts` — to be implemented)**:
   - Evaluates page URL and state.
   - Injects visual indicators using an isolated **Shadow DOM** to prevent CSS leakage or page stylesheet interference.

3. **Background Service Worker (`src/background/index.ts` — if required)**:
   - Handles cookie inspection via `chrome.cookies` API (which requires background permissions).
   - Coordinates tab state if cross-tab syncing is needed.

---

## Immediate Development Milestones

1. **Extension Bundle Configuration**:
   - Update `vite.config.ts` to output both popup (`index.html`) and content scripts (`content.ts`).
   - Update `public/manifest.json` with required permissions (`storage`, `activeTab`, `scripting`, optionally `cookies`) and content script definitions.

2. **Storage Service Layer**:
   - Create a typed wrapper around `chrome.storage.local` with fallback to `localStorage` when running in Vite standalone dev mode.

3. **Rule Evaluator**:
   - Implement rule evaluation logic in `src/engine/evaluator.ts` matching `Rule` definitions against `window.location`, cookies, and web storage.

4. **DOM Injection Engine**:
   - Implement `Banner` renderer mounting inside a `<div id="labeler-root">` with `attachShadow({ mode: 'closed' })`.

5. **Popup UI Completion**:
   - Replace dummy labels in `App.tsx` with actual persisted `Label` entities.
   - Build rule creation/editing form according to PRD (`design_docs/prd.md`).
   - Add Import/Export functionality.

---

## Development & AI Guidelines

When modifying this repository:

- **Strict Type Safety**: All rule structures must adhere to `src/schema/labeler-rules.ts`. Update the schema first if new capabilities are introduced.
- **Stable IDs for Browser E2E Testing**: Every interactive element, form field, list row, toggle, modal, and injected overlay must include a stable `data-testid` attribute (e.g. `data-testid="btn-create-label"`). Never rely on volatile CSS class names, styling hashes, or text content for automated testing with frameworks like Playwright.
- **Shadow DOM Isolation**: Never inject un-isolated HTML/CSS into user web pages. Always use Shadow DOM to isolate labeler styles.
- **Fail Gracefully**: If a user's rule contains invalid regex or an unparseable cookie/storage accessor, catch and log without breaking the target webpage.
- **Vite & MV3 Compatibility**: Keep build outputs clean; ensure relative paths in `manifest.json` match `build/` artifact names.
- **Package Management**: Use `bun add <pkg>` or `bun install`. Do not create or update `package-lock.json` or `yarn.lock`.

---

## UI Testability & Stable IDs (Playwright Standards)

To support reliable browser-based regression testing using frameworks like **Playwright**, all UI components (both in the extension popup and content-script injected overlays) must implement stable test IDs.

### 1. Core Principles
* **Prefer `data-testid` over CSS selectors**: Do not bind test assertions to styling classes (`.btn`, `.label-item`), layout structure, or display text that might change with refactoring or localization.
* **Playwright Native Integration**: Playwright's locator API natively queries `data-testid` via `page.getByTestId('...')`.
* **Deterministic and Unique**: Identifiers must be predictable. In repeated/dynamic collections, append unique entity IDs (e.g., `data-testid={`config-row-${id}`}`).
* **Shadow DOM Compatibility**: Playwright pierces open Shadow DOMs automatically. Ensure elements mounted inside Shadow Roots (banners, badges, borders) possess clear `data-testid` attributes.

### 2. Naming Conventions

All test IDs must use **kebab-case** following the pattern: `<context/component>-<element/action>[-<dynamic-id>]`

| Component / Purpose | `data-testid` Pattern | Example |
|---|---|---|
| **Buttons / Actions** | `btn-<action>` | `btn-new-configuration`, `btn-save-rule`, `btn-delete-confirm` |
| **Text Inputs** | `input-<field>` | `input-configuration-name`, `input-trigger-pattern`, `input-search` |
| **Dropdowns / Selects** | `select-<field>` | `select-trigger-type`, `select-action-type` |
| **Switches / Checkboxes** | `toggle-<field>-<id>` | `toggle-active-${id}`, `toggle-push-content` |
| **Collection Rows / Items**| `<entity>-row-<id>` | `config-row-${id}`, `trigger-row-${id}` |
| **Ellipsis / Context Menus**| `menu-trigger-<id>`, `menu-item-<action>-<id>` | `menu-trigger-${id}`, `menu-item-clone-${id}` |
| **Injected Indicators** | `indicator-<type>` | `indicator-banner-top`, `indicator-corner-badge`, `indicator-border` |
| **Modals / Dialogs** | `dialog-<name>` | `dialog-edit-configuration`, `dialog-confirm-delete` |

### 3. Component Implementation Standards

All reusable UI primitives (Buttons, Inputs, Toggles, Menus) must accept an optional `testId` or forward `data-testid` to the underlying DOM node:

```tsx
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  text: string;
  testId?: string;
}

export const Button: React.FC<ButtonProps> = ({ text, testId, ...props }) => {
  return (
    <button className="btn" data-testid={testId} {...props}>
      {text}
    </button>
  );
};
```

### 4. Playwright Test Example

```typescript
// Example: Playwright test targeting stable IDs in Labeler popup
test('creates a new environment configuration', async ({ page }) => {
  await page.getByTestId('btn-new-configuration').click();
  await page.getByTestId('input-configuration-name').fill('Production Cluster');
  await page.getByTestId('input-trigger-pattern').fill('app.prod.example.com');
  await page.getByTestId('btn-save-configuration').click();

  await expect(page.getByTestId('config-row-prod-cluster')).toBeVisible();
});
```

---

## UI Component & Storybook Standards

To ensure UI components (popup controls, forms, and injected DOM indicators) remain modular, testable, and isolated from extension runtime quirks, all shared components must adhere to the following Storybook standards.

### 1. Presentational Decoupling (Pure UI)
* **Zero Direct WebExtension Coupling**: Never directly call `chrome.storage`, `chrome.tabs`, `chrome.runtime`, or `document.cookie` within reusable UI components.
* **Props & Callbacks Only**: Components must receive state via props and emit user actions via callbacks (`onClick`, `onChange`, `onDelete`).
* **Mock Providers for Views**: For full view stories or state-connected components, wrap stories with mock context providers in Storybook decorators.

### 2. File Organization & Colocation
* Every reusable component in `src/components/` must have a colocated `.stories.tsx` file alongside its component and CSS:
  ```
  src/components/
  ├── Button.tsx
  ├── Button.stories.tsx
  ├── Header.tsx
  ├── Header.stories.tsx
  └── ...
  ```
* **Sidebar Hierarchy**: Group stories systematically in `title`:
  - `Primitives/<Component>` (e.g., `Primitives/Button`, `Primitives/Badge`)
  - `Forms/<Component>` (e.g., `Forms/RuleConditionRow`, `Forms/ColorPicker`)
  - `Indicators/<Component>` (e.g., `Indicators/TopBanner`, `Indicators/PageBorder`)
  - `Views/<Component>` (e.g., `Views/PopupHome`, `Views/RuleEditor`)

### 3. CSF 3 & Strict TypeScript Format
Write all stories using Component Story Format 3 (CSF 3) with `satisfies`:

```tsx
import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { MyComponent } from './MyComponent';

const meta = {
  title: 'Primitives/MyComponent',
  component: MyComponent,
  tags: ['autodocs'],
  args: {
    onAction: fn(),
  },
} satisfies Meta<typeof MyComponent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    label: 'Standard',
  },
};
```

### 4. Required Story Variations & Edge Cases
Every component story file should document more than just the ideal state:
* **Interactive States**: Default, Hover, Focus-visible, Disabled.
* **Content Edge Cases**: Long overflowing text strings (critical for lengthy URLs, cluster names, or account IDs), empty strings.
* **Indicator Variations**: For banners and badges, demonstrate high-contrast colors, partial opacity, and corner positioning.

### 5. Extension Viewport Presets
Browser extension popups run under strict spatial constraints (typically 360px–420px wide, max 600px high).
The Storybook configuration (`.storybook/preview.ts`) includes custom presets:
* **Extension Popup (Compact - 360px)**: Simulates narrow popup view.
* **Extension Popup (Standard - 420px)**: Default popup view.
* **Full Web Page (Injected Banner)**: 1280px × 800px for testing injected overlay indicators.

### 6. Accessibility & Automated Interaction Testing
* **A11y addon**: Keep stories accessible according to WCAG standards using `@storybook/addon-a11y`.
* **Play functions**: Use `@storybook/test` (`userEvent`, `within`, `expect`) in interactive stories to verify user interactions without needing a full end-to-end browser environment.

---

## Parallel Development with Git Worktrees

When working on parallel features, experiments, or multi-agent tasks, use **Git Worktrees** in `../.worktrees/` to avoid branch-switching friction, cache invalidation, and port collision.

See **[docs/git-worktrees.md](file:///mnt/c/Users/benja/Documents/development/labeler/labeler/docs/git-worktrees.md)** for complete instructions on:
- Creating parallel worktrees (`git worktree add ../.worktrees/<name> -b <branch>`).
- Using `MOCK_BASE_PORT` (e.g., `MOCK_BASE_PORT=4200 bun run test:e2e`) to run isolated end-to-end tests simultaneously with other worktrees.
- Cleaning up and pruning worktrees when tasks are merged.


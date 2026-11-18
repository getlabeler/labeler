# AGENT.md — Developer & AI Agent Guide for Labeler

## Project Overview

**Labeler** is a Chromium browser extension (Manifest V3) designed to prevent environment mistakes (e.g., executing destructive actions in production thinking it is staging) by overlaying clear visual cues (banners, badges, borders, tab titles) on web applications. Rules match against hostnames, URL paths, query parameters, cookies, session storage, and local storage.

- **Current Status**: Early Foundation / Pre-Alpha.
- **Repository Root**: `/mnt/c/Users/benja/Documents/development/labeler/labeler`

---

## Tech Stack & Tooling

| Component | Technology | Version / Details |
|---|---|---|
| **Runtime & Package Manager** | Bun | Latest |
| **Framework** | React | 19.2.x |
| **Bundler** | Vite | 7.3.x |
| **Language** | TypeScript | 5.9.x (Strict mode) |
| **Schema Validation** | Zod | 4.x (`src/schema/labeler-rules.ts`) |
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

# Production build (outputs to build/)
bun run build

# Watch mode for extension building during active development
bun run build:watch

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
├── public/
│   ├── manifest.json            # Chrome extension manifest (MV3)
│   └── stamp.png                # Extension icon / brand asset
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
- **Shadow DOM Isolation**: Never inject un-isolated HTML/CSS into user web pages. Always use Shadow DOM to isolate labeler styles.
- **Fail Gracefully**: If a user's rule contains invalid regex or an unparseable cookie/storage accessor, catch and log without breaking the target webpage.
- **Vite & MV3 Compatibility**: Keep build outputs clean; ensure relative paths in `manifest.json` match `build/` artifact names.
- **Package Management**: Use `bun add <pkg>` or `bun install`. Do not create or update `package-lock.json` or `yarn.lock`.

# Task CFG-01: Configure Multi-Entry Extension Build in Vite

- **Status**: `[READY]`
- **Subsystem**: Build & Extension Manifest
- **Related Files**:
  - `vite.config.ts`
  - `package.json`
  - `tsconfig.app.json`

---

## 1. Objective
Update `vite.config.ts` to support multi-entry bundling for a complete Chrome Extension, outputting:
1. The Popup UI (`index.html`)
2. The Content Script (`src/content/index.ts`)
3. The Background Service Worker (`src/background/index.ts`)

---

## 2. Context & Motivation
Currently, `vite.config.ts` only configures `rollupOptions.input` with `./index.html`. For Labeler to evaluate pages and display banners, a content script and background service worker must be compiled into standalone JavaScript files in `build/` without ES module loader conflicts in Manifest V3.

---

## 3. Detailed Requirements

1. **Multi-Entry Configuration**:
   - Update `rollupOptions.input` in `vite.config.ts` to include:
     - `popup`: `index.html`
     - `content`: `src/content/index.ts`
     - `background`: `src/background/index.ts`
2. **Output Filenames & Clean Asset Paths**:
   - Configure output formatting so `content.js` and `background.js` have predictable filenames (avoiding random hashes in filenames for extension scripts referenced by `manifest.json`).
3. **Scaffold Entrypoints**:
   - Create minimal stub files:
     - `src/content/index.ts` (console log verification)
     - `src/background/index.ts` (console log verification)
4. **TypeScript Compatibility**:
   - Ensure `tsconfig.app.json` and `tsconfig.json` include Chrome extension types (install `@types/chrome` if needed).
   - Ensure type checking passes (`bun run build`).

---

## 4. Acceptance Criteria
- [ ] Running `bun run build` generates `build/index.html`, `build/content.js`, and `build/background.js`.
- [ ] Extension builds without bundling errors or circular dependency warnings.
- [ ] Loading the unpacked `build/` directory in Chrome executes `background.js` and loads `content.js` into web pages.

# Task STO-01: Implement Typed Storage Service Layer with Dev Fallback

- **Status**: `[READY]`
- **Subsystem**: Storage Layer
- **Related Files**:
  - `src/services/storage.ts`
  - `src/schema/labeler-rules.ts`

---

## 1. Objective
Create a unified, type-safe storage service that encapsulates `chrome.storage.local` with automatic fallback to `window.localStorage` when running in a standalone web browser (e.g., during `bun run dev`).

---

## 2. Context & Motivation
Directly calling `chrome.storage.local` crashes during Vite development (`bun run dev`) because the Chrome Extension API runtime (`chrome.*`) is not present in standard browser windows. An abstraction layer ensures fast UI development cycles while guaranteeing schema adherence and data validation via Zod.

---

## 3. Detailed Requirements

1. **Storage Interface**:
   - Define a clean TypeScript interface:
     - `getLabels(): Promise<Label[]>`
     - `saveLabels(labels: Label[]): Promise<void>`
     - `addLabel(label: Label): Promise<void>`
     - `updateLabel(id: string, label: Partial<Label>): Promise<void>`
     - `deleteLabel(id: string): Promise<void>`
     - `exportConfig(): Promise<string>` (JSON string)
     - `importConfig(jsonString: string): Promise<{ success: boolean; count: number; error?: string }>`
2. **Runtime Detection & Fallback**:
   - Check if `typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local`.
   - If present, read/write via `chrome.storage.local`.
   - If absent, read/write via `window.localStorage` with a persistent namespace (`__labeler_rules__`).
3. **Zod Validation on Read & Write**:
   - Validate retrieved data against `labelerRulesSchema` (`src/schema/labeler-rules.ts`).
   - If existing stored data is corrupted or invalid, provide a safe fallback (empty array or recovery mode) and log a warning.
4. **Change Event Broadcasting**:
   - Provide a subscription method `onStorageChange((labels: Label[]) => void)` to listen for storage updates across tabs or between popup and content scripts.

---

## 4. Acceptance Criteria
- [ ] UI runs smoothly in `bun run dev` without throwing `chrome is not defined` errors.
- [ ] When loaded as an unpacked extension in Chrome, data persists in `chrome.storage.local`.
- [ ] Schema validation prevents corrupt or malformed rules from being saved.

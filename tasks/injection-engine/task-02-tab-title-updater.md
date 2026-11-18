# Task INJ-02: Implement Tab Title & Favicon Customizer

- **Status**: `[READY]`
- **Subsystem**: DOM Injection & Indicators
- **Related Files**:
  - `src/content/tab-title.ts`
  - `src/schema/labeler-rules.ts`

---

## 1. Objective
Enable visual labeling of browser tabs by prefixing or formatting the document title (and optionally badge/favicon) when a `browser_tab` banner type is active.

---

## 2. Context & Motivation
When developers or QA engineers keep dozens of tabs open across multiple environments (e.g. 5 tabs of production, 5 tabs of staging), distinguishing them from the tab strip requires visible environment prefixes (e.g., `[PROD] Dashboard`). Modern Single Page Applications (SPAs) frequently mutate `document.title`, requiring an observer to prevent prefixes from being erased.

---

## 3. Detailed Requirements

1. **Title Prefixing**:
   - When a label includes `type: "browser_tab"`, prepend the configured text (e.g., `[STAGING] Original Title`).

2. **SPA Mutation Observer**:
   - Establish a `MutationObserver` targeting `<title>` or `document.head`.
   - When the host page changes `document.title`, re-apply the label prefix without causing an infinite recursive mutation loop.

3. **Reversion on Deactivation**:
   - Retain the un-prefixed original title in memory so that when a tab navigates away or the label is turned off, the original title is restored cleanly.

---

## 4. Acceptance Criteria
- [ ] Active tab displays the configured prefix in the browser tab bar.
- [ ] SPA page title changes preserve the prefix.
- [ ] Disabling the rule restores the original un-prefixed tab title.

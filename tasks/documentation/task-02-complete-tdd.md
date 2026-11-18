# Task DOC-02: Complete Technical Design Document (TDD)

- **Status**: `[READY]`
- **Subsystem**: Documentation
- **Related Files**:
  - `design_docs/tdd.md`
  - `design_docs/prd.md`
  - `src/schema/labeler-rules.ts`

---

## 1. Objective
Populate `design_docs/tdd.md` (currently 0 bytes) with an end-to-end Technical Design Document detailing data flows, component architecture, storage strategies, and extension lifecycle under Chrome Manifest V3.

---

## 2. Context & Motivation
While `design_docs/prd.md` outlines product intent and basic wireframes, the engineering details (Manifest V3 execution contexts, cross-world script evaluation, message passing, performance budgets, and security implications of `javascriptContent` in schemas) require documented technical decisions before major feature implementation.

---

## 3. Detailed Requirements

1. **System Architecture**:
   - Diagram communication flow between Popup, Background Service Worker, Content Scripts, and Page Context.
   - Detail Manifest V3 permissions required and security justification (`storage`, `cookies`, `scripting`, `activeTab`).

2. **Data Model & State Management**:
   - Detail the entity relationship model matching `src/schema/labeler-rules.ts`.
   - Specify storage schema versioning and migration strategy for future updates.

3. **Rule Evaluation Pipeline**:
   - Document how rules are evaluated: Data Selector → Extraction → Transformation → Comparison.
   - Address how cookies and session/local storage are safely read (content script sandbox limitations vs main-world access).

4. **DOM Overlay Engine & Isolation**:
   - Document the Shadow DOM rendering strategy for banners, corner badges, and borders.
   - Define CSS reset rules inside the shadow root to prevent page styling from altering indicators.
   - Explain tab title mutation and observation strategy (handling SPA page navigations where page titles get overwritten).

5. **Security & Performance**:
   - Evaluate security risks of arbitrary JavaScript expressions (`javascriptContentSchema`) in Manifest V3 without `unsafe-eval`.
   - Set latency thresholds for rule evaluation during page navigation (<15ms).

---

## 4. Acceptance Criteria
- [ ] `design_docs/tdd.md` contains comprehensive technical specifications covering architecture, data storage, rule evaluation, DOM injection, and security.
- [ ] Document clearly clarifies Manifest V3 constraints and solutions.

# Task ENG-01: Implement Core Rule Evaluation Engine

- **Status**: `[READY]`
- **Subsystem**: Rule Evaluation Engine
- **Related Files**:
  - `src/engine/evaluator.ts`
  - `src/engine/data-selectors.ts`
  - `src/schema/labeler-rules.ts`

---

## 1. Objective
Build the client-side rule evaluation engine that checks whether an active webpage matches the conditions of configured `Label` rules based on data sources (`hostname`, `path`, `query`, `cookie`, `localStorage`, `sessionStorage`).

---

## 2. Context & Motivation
Labels only activate when their rules evaluate to true. The evaluation engine must be lightweight, fast, and resilient against missing storage keys, malformed cookies, or syntax errors, executing without blocking the host page.

---

## 3. Detailed Requirements

1. **Data Selectors (`src/engine/data-selectors.ts`)**:
   - `hostname`: Extract `window.location.hostname`.
   - `path`: Extract `window.location.pathname`.
   - `query`: Extract query parameter values specified by `accessor` from `window.location.search`.
   - `localStorage`: Extract key specified by `accessor` from `window.localStorage`.
   - `sessionStorage`: Extract key specified by `accessor` from `window.sessionStorage`.
   - `cookie`: Extract cookie value by name from `document.cookie` (or service worker messaging if HttpOnly).

2. **Operator Evaluation Engine (`src/engine/evaluator.ts`)**:
   - Implement evaluation for all defined operators in `operatorSchema`:
     - `=` (equality / exact match)
     - `contains` (substring search or regex match)
     - `<`, `>`, `<=`, `>=` (numerical comparison when values are numeric, lexical otherwise)

3. **Combinator Logic (`and` / `or`)**:
   - Correctly chain multiple rules within a label according to `combinatorSchema`.

4. **Dynamic Content Resolvers**:
   - Resolve banner text dynamically based on `bannerContentSchema`:
     - `static`: Plain string.
     - `accessor`: Extract nested property or string value from the matched data source.
     - `javascript`: Safely evaluate expression if supported, or provide a safe sandboxed string template alternative.

5. **Unit Tests**:
   - Add unit tests validating all operators, combinators, and edge cases (e.g., missing query params, null storage keys).

---

## 4. Acceptance Criteria
- [ ] Evaluation function takes `(labels: Label[], context: PageContext)` and returns list of matching labels with resolved banner contents.
- [ ] Handles missing cookies or null storage keys gracefully without throwing uncaught exceptions.
- [ ] Evaluation executes in < 5ms for standard rule sets (10-50 rules).

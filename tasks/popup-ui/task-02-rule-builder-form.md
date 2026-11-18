# Task UI-02: Create Interactive Rule & Indicator Builder Form

- **Status**: `[READY]`
- **Subsystem**: Extension Popup Interface
- **Related Files**:
  - `src/components/RuleBuilder.tsx`
  - `src/components/BannerConfig.tsx`
  - `src/App.tsx`
  - `src/schema/labeler-rules.ts`

---

## 1. Objective
Build an interactive form modal/view in the popup allowing users to create and edit labels, define matching rules (Data Selector, Accessor, Operator, Value), and configure visual banner indicators (Type, Color, Opacity, Text/Dynamic content).

---

## 2. Context & Motivation
Currently, clicking `+ New` or `Edit` does nothing. Creating and editing rules is the primary function of the extension's popup UI as specified in `design_docs/prd.md`.

---

## 3. Detailed Requirements

1. **Form Layout & View Routing**:
   - Provide a view toggle between "List View" and "Editor View" inside `App.tsx`.
   - Include "Save" and "Cancel" header buttons in Editor View.

2. **General Metadata Section**:
   - Input for `name` (required).
   - Optional folder/category input.

3. **Rule Condition Builder**:
   - Section for adding one or more matching rules (`rules: Rule[]`):
     - **Data Source Dropdown**: `hostname`, `path`, `query`, `cookie`, `localStorage`, `sessionStorage`.
     - **Accessor Input**: (Visible when data source requires a key/path, e.g. query param name or storage key).
     - **Operator Dropdown**: `=`, `<`, `>`, `<=`, `>=`, `contains`.
     - **Value Input**: Target comparison value.
     - **Combinator Dropdown**: `and` / `or` when multiple conditions exist.

4. **Visual Indicator (Banner) Builder**:
   - Section for configuring indicators (`uiLabels: { banners: Banner[] }`):
     - **Banner Type**: `top_banner`, `bottom_banner`, `corner_banner`, `browser_tab`, `page_border`.
     - **Color Picker & Opacity Slider**: Hex color and 0.0 - 1.0 opacity range.
     - **Content Type**:
       - `static`: Text input (e.g., "PRODUCTION").
       - `accessor`: Path string to dynamically pull from data source.
     - **Typography**: Text size and font selectors.

5. **Validation & Save**:
   - Validate form state against `labelSchema` using Zod before saving.
   - Display inline validation errors for invalid or missing required fields.

---

## 4. Acceptance Criteria
- [ ] Users can click `+ New` to open the editor, construct a valid label with rules and banners, and save it.
- [ ] Clicking `Edit` on an existing label populates the form with its current values.
- [ ] Form prevents saving invalid data that does not satisfy `labelSchema`.

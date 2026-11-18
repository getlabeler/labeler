# Task UI-01: Connect Popup UI to Storage Layer and Implement Label CRUD

- **Status**: `[READY]`
- **Subsystem**: Extension Popup Interface
- **Related Files**:
  - `src/App.tsx`
  - `src/components/LabelList.tsx`
  - `src/components/Header.tsx`
  - `src/services/storage.ts`
  - `src/schema/labeler-rules.ts`

---

## 1. Objective
Replace the mock static label list ('Bug', 'Feature', 'Documentation') with real `Label` instances from `src/schema/labeler-rules.ts`, backed by the typed storage layer. Implement list search, toggle active/inactive, clone, and delete operations.

---

## 2. Context & Motivation
The current `App.tsx` contains hardcoded placeholder issue-tracker strings that do not match the Labeler data model. The popup must display real environment rules with active status indicators, search filtering, and management actions as outlined in `design_docs/prd.md`.

---

## 3. Detailed Requirements

1. **Schema-Compliant State**:
   - Replace dummy state in `App.tsx` with `Label[]` typed against `labelSchema`.
   - Load persisted labels from `storage.ts` on component mount.

2. **UI Enhancements in `LabelList`**:
   - Display label name and visual summary badge (e.g. color dot or banner type preview).
   - Add active/inactive toggle switch for each label.
   - Ellipsis menu actions:
     - **Edit**: Opens the Rule Builder view for this label.
     - **Clone**: Duplicates label with a new UUID and `(copy)` appended to name.
     - **Delete**: Deletes label with user confirmation.

3. **Search & Filter**:
   - Add search input below Header matching label names and target URLs.

4. **Empty State**:
   - Display a friendly empty state when no labels exist, prompting the user to create their first label or import an existing configuration.

---

## 4. Acceptance Criteria
- [ ] Mock labels are replaced with persisted `Label` entities.
- [ ] Users can toggle labels on/off, clone them, and delete them.
- [ ] Search input filters the list in real-time.
- [ ] State changes persist across popup closing and reopening.

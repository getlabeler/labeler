# Task UI-03: Implement JSON Import & Export for Label Configurations

- **Status**: `[READY]`
- **Subsystem**: Extension Popup Interface
- **Related Files**:
  - `src/components/ImportExportModal.tsx`
  - `src/services/storage.ts`
  - `src/schema/labeler-rules.ts`

---

## 1. Objective
Add import and export capabilities allowing users to download their label configuration as a JSON file and import JSON rules shared by team members or stored in Git repositories.

---

## 2. Context & Motivation
Environment configurations and rules must be easily shared across engineering teams so developers don't have to manually recreate rules in their own browsers. JSON import/export is a headline feature in the README and PRD.

---

## 3. Detailed Requirements

1. **Export Functionality**:
   - Trigger a download of `labeler-rules.json` formatted cleanly with 2-space indentation.
   - Validate payload against `labelerRulesSchema` before triggering download.
   - Option to export all rules or selected rules.

2. **Import Functionality**:
   - File picker supporting `.json` upload and drag-and-drop.
   - Text area for pasting raw JSON directly.
   - **Validation**: Validate imported JSON against `labelerRulesSchema`.
   - If invalid, show clear, human-readable error messages specifying the failing fields.
   - **Merge Strategy**: Provide user choice:
     - *Merge*: Keep existing rules and append new imported ones (deduplicating by ID or generating new IDs on collision).
     - *Replace*: Overwrite all existing rules with the imported set.

3. **UI Integration**:
   - Add an Import/Export button or icon in the popup header/footer.

---

## 4. Acceptance Criteria
- [ ] Clicking "Export" downloads a valid JSON file conforming to `labelerRulesSchema`.
- [ ] Importing a valid JSON file populates the label list and persists in storage.
- [ ] Importing an invalid or corrupted file shows descriptive error feedback without crashing the popup.

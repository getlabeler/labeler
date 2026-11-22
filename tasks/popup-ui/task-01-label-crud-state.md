# Task UI-01: Connect Popup UI to Storage Layer and Implement Label CRUD

- **Status**: `[DONE]`
- **Subsystem**: Extension Popup Interface
- **Related Files**:
  - `src/App.tsx`
  - `src/components/organisms/ConfigurationCard.tsx`
  - `src/components/Header.tsx`
  - `src/services/storage.ts`
  - `src/schema/configuration.ts`
  - `src/schema/labeler-rules.ts`

---

## 1. Objective
Replace the mock static label list ('Bug', 'Feature', 'Documentation') with real `Configuration` instances from the schema, backed by the typed storage layer. Implement list search, toggle active/inactive, clone, edit, and delete operations.

---

## 2. Context & Motivation
The popup/sidepanel displays real environment configurations with active status indicators, search filtering, and management actions as outlined in `design_docs/prd.md` and `specs/`.

---

## 3. Detailed Requirements

1. **Schema-Compliant State**:
   - Persisted configurations loaded from `storage.ts` on component mount.
   - Real-time updates via storage listeners.

2. **UI Enhancements in `ConfigurationCard`**:
   - Displays configuration name, target pattern, and visual action summary chips (borders, banners, ribbons, tab titles).
   - Interactive active/inactive toggle button (`●` / `○`) and status badges (`#1 WINNING ACTIVE`, `ORDER`, `DISABLED`).
   - Context/ellipsis menu with Edit, Clone, Enable/Disable, and Delete actions.

3. **Search & Filter**:
   - `SearchInput` component filters configurations in real-time matching name and target domain.

4. **Empty State**:
   - Displays a clean empty state when no configurations exist, with a direct `+ Add Configuration` call-to-action.

---

## 4. Acceptance Criteria
- [x] Mock labels are replaced with persisted `Configuration` entities.
- [x] Users can toggle configurations on/off, clone them, and delete them.
- [x] Users can click Edit or click a card to modify existing configurations.
- [x] Search input filters the list in real-time.
- [x] State changes persist across popup closing and reopening.

# Specification: 06 - Extension User Interface & Management Workflows

## 1. Functional Requirements

1. **Host Presentation Architecture**:
   - The primary extension user interface renders within Chrome's native **Side Panel** (`chrome.sidePanel` API with `openPanelOnActionClick: true`), docking persistently beside the active tab.
   - The side panel automatically tracks the active browser tab and adapts reactively to viewport width adjustments.

2. **Views and Primary Navigation**:
   - The side panel always opens on the **Current Tab View** (`specs/06-user-interface/current-tab-view/spec.md`). It does not remember the last view.
   - The side panel header provides top-level navigation:
     - `🏷️ Labeler` brand title button: Displays the Current Tab View.
     - `⚙ Manage`: Displays the Configuration Management View.
     - `+ Add`: Displays the Add Configuration workflow view.
   - Header controls sit flush above content without unnecessary dividing lines or duplicate tab bars.

3. **Configuration Management View (`Manage`)**:
   - Specified in `specs/06-user-interface/configuration-management/spec.md` (list, edit, delete, enable toggle, search, status pills) and `specs/06-user-interface/configuration-management/reordering/spec.md` (evaluation order).
   - Every list whose order matters uses the Reorderable List pattern (`specs/06-user-interface/design-system/reorderable-list/spec.md`).

4. **Add Configuration Workflow (`Add`)**:
   - **Minimum Viable Delivery (MVD) Flow**: Provides an intuitive form to create a baseline domain indicator:
     - **Configuration Name**: Mandatory text input (`minLength: 1`). Displays validation error if submitted empty.
     - **Target Domain (Exact Match)**: Mandatory text input. Automatically normalizes inputs by stripping protocols (`http://`, `https://`), trailing paths (`/.*`), and port numbers (`:3000`).
     - **Stage 2: Extractions Summary**: Displays static summary confirming 0 extractions configured.
     - **Stage 2: Extraction Rows**: Each extraction field (Source, Domain Level, Subdomain Index, Path Segment, Query Param Key, Hash Key, Assign Variable, Fallback Value) sits on its own line. Fields are never placed side by side, because the side panel is narrow.
     - **Stage 3: Transformations Summary**: Displays static summary confirming 0 transformations configured.
     - **Stage 4: Action Summary**: Displays static summary and visual preview confirming 1 unconditional Red Page Outline action (`type: "page_border"`, `color: "red"` / `#FF0000`, `width: "4px"`).
   - **Form Actions**:
     - `Save Configuration`: Validates input, builds the canonical configuration object, persists it to storage, and returns to the view that opened the form (Current Tab View or Management View).
     - `Cancel`: Discards form input and returns to the view that opened the form without saving.

5. **UI Testability Contract (Stable Identifiers)**:
   - All interactive controls, inputs, cards, and feedback elements must declare stable `data-testid` attributes to support automated browser regression testing (e.g. Playwright):
     - Navigation: `sidepanel-header`, `btn-header-home`, `btn-header-manage`, `btn-header-add`
     - Current Tab View: see `current-tab-view/spec.md`
     - Management View: see `configuration-management/spec.md` and `configuration-management/reordering/spec.md`
     - Reorder controls: see `design-system/reorderable-list/spec.md`
     - Add View: `view-add-config`, `input-config-name`, `input-config-domain`, `error-config-name`, `error-config-domain`, `section-extractions-summary`, `section-transformations-summary`, `section-action-summary`, `preview-border`, `btn-save-config`, `btn-cancel`

---

## 2. Configuration Schema (JSON)

The Add Configuration workflow constructs and saves a conforming configuration object:

```json
{
  "id": "config-1732296000000-abcde",
  "name": "Production Console Guard",
  "isActive": true,
  "triggers": [
    {
      "type": "domain",
      "pattern": "app.labeler.test",
      "matchType": "exact"
    }
  ],
  "extractions": [],
  "transformations": [],
  "actions": [
    {
      "type": "page_border",
      "color": "red",
      "width": "4px"
    }
  ]
}
```

### JSON Compatibility Contract
- The UI layer strictly emits valid JSON conforming to the master `LabelerConfiguration` schema.
- Default empty arrays (`[]`) are emitted for `extractions` and `transformations`.
- The `page_border` action emits `type: "page_border"`, default width `"4px"`, and color `"red"` (or hex `#FF0000`).

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui @management @mvd
Feature: Configuration Management & Add Workflow in Side Panel
  As an extension user
  I want a side panel interface to manage and create configurations
  So that I can quickly label web environments and verify active rules

  Scenario: Side panel opens on the Current Tab View
    When the user opens the extension side panel
    Then "view-current-tab" must be displayed

  Scenario: Create a new exact domain configuration with red outline action
    Given the extension side panel is open on the Management view
    When the user clicks "+ Add" in the header
    Then the "view-add-config" form must be displayed
    And the Extractions summary must indicate 0 configured
    And the Transformations summary must indicate 0 configured
    And the Action summary must display a red outline preview
    When the user enters name "Staging App Guard"
    And enters domain "https://staging.internal.net:8080/dashboard"
    And clicks "Save Configuration"
    Then the domain must be normalized to "staging.internal.net"
    And the configuration must be saved to extension storage
    And the view must navigate to the Management view
    And the configuration list must display "Staging App Guard"

  Scenario: Validate required fields on configuration creation
    Given the user is on the Add Configuration form
    When the user clicks "Save Configuration" with an empty name
    Then an error message "Configuration name is required" must be displayed
    And the configuration must not be saved
```

Delete and empty-state scenarios for the Management View are in `configuration-management/spec.md`.

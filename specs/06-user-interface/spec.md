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
     - `⋮` (more menu, `EllipsisMenu`): holds `Import / Export…`, which displays the Import / Export View. The `⋮` button is highlighted while the Import / Export View shows.
   - **Import / Export View**: a dedicated side panel view, like the Management View, not a pop-up. It starts with a `← Back` button and the heading `Import / Export`, then an Export section and an Import section. `← Back` and `⚙ Manage` display the Management View. Behavior is specified in `specs/05-configuration/import-export/spec.md`. The replace confirmation is the shared `ConfirmDialog`. The success message is the shared `Toast`.
   - Header controls sit flush above content without unnecessary dividing lines or duplicate tab bars.

3. **Configuration Management View (`Manage`)**:
   - Specified in `specs/06-user-interface/configuration-management/spec.md` (list, edit, delete, enable toggle, search, status pills) and `specs/06-user-interface/configuration-management/reordering/spec.md` (evaluation order).
   - Every list whose order matters uses the Reorderable List pattern (`specs/06-user-interface/design-system/reorderable-list/spec.md`).

4. **Add Configuration Workflow (`Add`)**:
   - **Minimum Viable Delivery (MVD) Flow**: Provides an intuitive form to create a baseline domain indicator:
     - **Stage frame**: Every stage (Target, Extractions, Transformations, Actions) uses the same frame: a card with a blue accent line on the left, the stage title and a badge. A stage that holds a list (Extractions, Transformations, Actions) shows its count as `N Configured` and has one icon-only add button (`+`) at the right of its header. The add button has an accessible name and tooltip (`Add extraction`, `Add transformation step`, `Add action`).
     - **Remove buttons**: Every remove button in a stage (extraction row, transformation step, lookup row, action card) is an icon-only trash-can button with an accessible name and tooltip (`Remove extraction <n>`, `Remove step <n>`, `Remove row <n>`, `Remove action <n>`).
     - **Configuration Name**: Mandatory text input (`minLength: 1`). Displays validation error if submitted empty.
     - **Target Domain (Exact Match)**: Mandatory text input. Automatically normalizes inputs by stripping protocols (`http://`, `https://`), trailing paths (`/.*`), and port numbers (`:3000`).
     - **Stage 2: Extractions Summary**: Displays static summary confirming 0 extractions configured.
     - **Stage 2: Extraction Rows**: Each extraction field (Source, Domain Level, Subdomain Index, Path Segment, Query Param Key, Hash Key, Storage Key, Cookie Name, Meta Name, Match On, JSON Path, Pattern, Assign Variable, Fallback Value) sits on its own line. Fields are never placed side by side, because the side panel is narrow. A Hash row is saved as the URL component read `{ "type": "url", "key": "hash" }` (specs/02-extract/url/spec.md); opening a stored `url`/`hash` extraction without a `pattern`, or a legacy `type: "hash"` extraction, shows it as a Hash row.
     - **Stage 2: Storage sources**: The Source select (`extraction-row-source-<n>`) has the options `Local Storage` (value `localStorage`) and `Session Storage` (value `sessionStorage`), next to Domain, Path, Query and Hash.
       - Both storage sources show `Storage Key` (`extraction-row-storageKey-<n>`, required), `JSON Path` (`extraction-row-jsonPath-<n>`, optional, placeholder `e.g. user.organization.tier`) and `Pattern` (`extraction-row-pattern-<n>`, optional, see **Stage 2: Pattern field**). Each field is on its own line. The domain, path, query and hash fields are hidden.
       - An empty or whitespace-only Storage Key blocks save and shows `extraction-row-error-<n>` with the text "Storage key is required." The key and the JSON Path are saved trimmed.
       - Save writes the standard stored form `{ "type": "localStorage" | "sessionStorage", "key", "jsonPath"?, "pattern"?, "defaultValue"?, "targetVariable" }` (specs/02-extract/spec.md §2). It writes no `source`. A cleared JSON Path, Pattern or Fallback Value is removed, never stored as `""`.
       - A stored storage extraction opens as an editable row. `type` matches case-insensitively, and the legacy `source` form (for example `source: "sessionStorage"`) is accepted. Opening and saving with no changes keeps `id`, `jsonPath` and `pattern`, and changes a legacy `source` to `type`.
     - **Stage 2: Cookie source**: The Source select has the option `Cookie` (value `cookie`), after Session Storage (specs/02-extract/cookies/spec.md).
       - A Cookie row shows `Cookie Name` (`extraction-row-cookieName-<n>`, required, placeholder `e.g. session_role`), `JSON Path` (`extraction-row-jsonPath-<n>`, optional) and `Pattern` (`extraction-row-pattern-<n>`, optional). Each field is on its own line. The domain, path, query, hash and storage key fields are hidden.
       - Under Cookie Name, the help text `extraction-row-cookie-help-<n>` says: "Only cookies that the page can read. HttpOnly cookies cannot be read, so the fallback value is used."
       - An empty or whitespace-only Cookie Name blocks save and shows `extraction-row-error-<n>` with the text "Cookie name is required." The name is saved trimmed.
       - Save writes the standard stored form `{ "type": "cookie", "key", "jsonPath"?, "pattern"?, "defaultValue"?, "targetVariable" }`. It writes no `source`. A cleared JSON Path, Pattern or Fallback Value is removed, never stored as `""`.
       - A stored cookie extraction opens as an editable Cookie row. `type` matches case-insensitively, and the legacy `source: "cookie"` form is accepted. Opening and saving with no changes keeps `id`, `jsonPath` and `pattern`, and changes a legacy `source` to `type`.
     - **Stage 2: Meta Tag source**: The Source select has the option `Meta Tag` (value `meta`), after Cookie (specs/02-extract/meta-tag/spec.md).
       - A Meta Tag row shows `Meta Name` (`extraction-row-metaName-<n>`, required, placeholder `e.g. user-login`), `Match On` (`extraction-row-metaAttribute-<n>`, a select with the options `name` and `property`, default `name`) and `Pattern` (`extraction-row-pattern-<n>`, optional). Each field is on its own line. The domain, path, query, hash, storage key, cookie name and JSON Path fields are hidden.
       - Under Meta Name, the help text `extraction-row-meta-help-<n>` says: "Reads the content of a <meta> element in the page head. Example: user-login on GitHub."
       - An empty or whitespace-only Meta Name blocks save and shows `extraction-row-error-<n>` with the text "Meta name is required." The name is saved trimmed.
       - Save writes the standard stored form `{ "type": "meta", "key", "metaAttribute"?, "pattern"?, "defaultValue"?, "targetVariable" }`. It writes no `source`. `metaAttribute` is written when it is `property`, and also when it is `name` and the stored extraction already had `metaAttribute: "name"`. A cleared Pattern or Fallback Value is removed, never stored as `""`.
       - A stored meta extraction opens as an editable Meta Tag row. `type` matches case-insensitively, and the legacy `source: "meta"` form is accepted. Opening and saving with no changes keeps `id`, `metaAttribute`, `pattern` and a stored `jsonPath` (the row has no JSON Path field), and changes a legacy `source` to `type`.
       - A stored meta extraction whose `metaAttribute` is neither `name` nor `property` (for example from a newer version) is a read-only row (Stage 2: Extractions the editor cannot edit) and is saved unchanged.
     - **Stage 2: Pattern field** (Cookie, Local Storage, Session Storage and Meta Tag rows): an optional regular expression that is applied after the JSON Path (specs/02-extract/cookies/spec.md §1 rule 6). The help text `extraction-row-pattern-help-<n>` says: "Optional regex. Capture group 1 is used; with no groups, the whole match."
       - A pattern that the shared regex compiler rejects blocks save and shows `extraction-row-error-<n>` with the text "Pattern is not a valid regular expression." When the key is also empty, the key error shows.
       - The pattern is saved as typed, not trimmed, because spaces can be part of a regex. A pattern that is empty or only whitespace is removed.
       - When the user changes the Source of a row, the form clears JSON Path and Pattern, because they describe the old source's value. The Storage Key is kept between Local Storage and Session Storage.
     - **Stage 2: Saving an editable extraction**: Save starts from the stored extraction and overwrites only the fields the form owns (`type`, `sourceVariable`, `subdomainIndex`, `paramKey`, `key`, `jsonPath` (cookie and storage rows only; a meta row keeps a stored `jsonPath`), `pattern` (cookie, storage and meta rows only), `metaAttribute` (meta rows only), `targetVariable`, `defaultValue`, and the legacy `source`, `variable` and `subdomainLevel`). Other stored fields, such as `id`, `pattern`, `captureIndex` or `captureName`, are kept, so opening and saving a configuration without changes leaves it unchanged. On cookie, storage and meta rows, changing or clearing `pattern` drops stale `captureIndex` and `captureName` selectors that belonged to the previous pattern. A cleared optional field is removed, never stored as `""`. When the user changes the Source of a row, only the stored `id` is kept, because fields of the old source could change what the new source extracts.
     - **Stage 2: Extractions the editor cannot edit** (URL regex capture, URL components other than the hash): shown as a read-only row (`extraction-row-readonly-<n>`) with a remove (trash-can) button, kept in their position and saved unchanged. Opening and saving a configuration never changes them.
     - **Stage 3: Transformations**: Lists the transformation steps in evaluation order as a Reorderable List (entity `transformation`, key = step `id`). The badge shows the number of steps (`0 Configured`, `2 Configured`). The add button (`+`, `btn-add-transformation`) appends a `to-upper` step. Each step row has, each on its own line: an operation select, a source variable select, an optional target name input, and the parameter fields of the selected operation (none for casing and trim). Changing the operation removes the parameters of the old operation.
       - The source select offers only variables that exist at that position: extraction targets and the targets of earlier steps. Names are shown as `$NAME` and stored without `$`.
       - A target name that does not match `^[a-zA-Z][a-zA-Z0-9_]*$`, or a source that does not exist at that position, shows an error on the step and blocks saving.
       - An operation without an editor form yet (for example from an imported file) is shown read-only and kept unchanged on save.
       - Editing a configuration keeps its stored steps; saving writes the edited list.
     - **Stage 4: Action Summary**: Displays static summary and visual preview confirming 1 unconditional Red Page Outline action (`type: "page_border"`, `color: "red"` / `#FF0000`, `width: "4px"`).
   - **Form Actions**:
     - `Save Configuration`: Validates input, builds the canonical configuration object, persists it to storage, and returns to the view that opened the form (Current Tab View or Management View).
     - `Cancel`: Discards form input and returns to the view that opened the form without saving.

5. **UI Testability Contract (Stable Identifiers)**:
   - All interactive controls, inputs, cards, and feedback elements must declare stable `data-testid` attributes to support automated browser regression testing (e.g. Playwright):
     - Navigation: `sidepanel-header`, `btn-header-home`, `btn-header-manage`, `btn-header-add`, `btn-header-menu`, `menu-item-import-export`
     - Import / Export View: see `specs/05-configuration/import-export/spec.md` §3
     - Current Tab View: see `current-tab-view/spec.md`
     - Management View: see `configuration-management/spec.md` and `configuration-management/reordering/spec.md`
     - Reorder controls: see `design-system/reorderable-list/spec.md`
     - Add View: `view-add-config`, `input-config-name`, `input-config-domain`, `error-config-name`, `error-config-domain`, `section-extractions-summary`, `section-transformations-summary`, `section-action-summary`, `preview-border`, `btn-save-config`, `btn-cancel`, `error-config-general` (a save-blocking problem that has no field of its own, such as invalid transformation steps or the predicate of a closed action)
     - Stage 2 (Extractions): `btn-add-extraction`, `extraction-row-<n>`, `extraction-row-source-<n>`, `extraction-row-storageKey-<n>`, `extraction-row-cookieName-<n>`, `extraction-row-cookie-help-<n>`, `extraction-row-metaName-<n>`, `extraction-row-metaAttribute-<n>`, `extraction-row-meta-help-<n>`, `extraction-row-jsonPath-<n>`, `extraction-row-pattern-<n>`, `extraction-row-pattern-help-<n>`, `extraction-row-error-<n>` (for example "Storage key is required.", "Cookie name is required.", "Meta name is required." or "Pattern is not a valid regular expression."), `extraction-row-readonly-<n>`
     - Stage 3 (Transformations): `badge-transformations-count`, `btn-add-transformation`, `transformation-row-<id>` (from the Reorderable List), `transformation-step-<id>`, `select-transformation-operation-<id>` (`text-transformation-operation-<id>` when the operation is read-only), `select-transformation-source-<id>`, `input-transformation-target-<id>`, `error-transformation-<id>`, `btn-delete-transformation-<id>`, plus the Reorderable List controls with entity `transformation`
     - Stage 3 parameter forms: `input-transformation-delimiter-<id>`, `select-transformation-side-<id>`, `input-transformation-count-<id>` (split-take); `input-transformation-start-<id>`, `input-transformation-end-<id>` (slice); `input-transformation-length-<id>`, `input-transformation-suffix-<id>` (truncate); `input-transformation-search-<id>`, `input-transformation-replacement-<id>` (replace, replace-all); `input-transformation-pattern-<id>`, `input-transformation-replacement-<id>`, `input-transformation-flags-<id>` (regex-replace; the flags field shows `g` when no flags are stored, and an empty value means first match only; an invalid or unsupported pattern is reported on the step and blocks saving); `checkbox-transformation-plus-as-space-<id>` (url-decode); `note-transformation-base64-<id>` (base64-decode: explains that a JWT signature is not verified); `lookup-table-<id>`, `lookup-row-<id>-<n>`, `input-lookup-key-<id>-<n>`, `input-lookup-value-<id>-<n>`, `btn-delete-lookup-row-<id>-<n>`, `btn-add-lookup-row-<id>`, `input-lookup-default-<id>`, `checkbox-lookup-case-sensitive-<id>`, `error-lookup-<id>` (lookup; for an exact duplicate key only the first row is saved). An empty optional field removes the parameter, so the engine default applies.
     - Stage 3 live debugger (specs/03-transform/spec.md §1.7; URL-based extractions only, cookie and storage values show "Not available in preview (<type>)", for example "(cookie)", "(localstorage)" or "(sessionstorage)", and count as undefined; the preview never changes the configuration): `transformation-preview-controls`, `select-preview-source` (`tab` | `sample`), `preview-active-url`, `input-preview-sample-url`, `preview-error`, `preview-input-<name>`, and per step `transformation-preview-<id>` (with `data-state` = `defined` | `empty` | `cleared`), `preview-value-<id>`, `pill-empty-string-<id>`, `preview-reason-<id>`
     - Stage 4 action condition (the Condition Workbench: `Always` / `Only when…`, Visual and Formula modes, live result and test values; empty = unconditional; checked with the engine's parser, and an invalid condition blocks saving): see `specs/06-user-interface/condition-workbench/spec.md` §1 rule 13. The formula keeps `input-action-predicate`, `help-action-predicate` and `error-action-predicate`. The actions list has `action-conditional-<index>`, `action-status-<index>` and `action-condition-error-<index>` (`specs/06-user-interface/multiple-actions/spec.md`)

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

# Specification: 05.2 - JSON File Import & Export

## 1. Functional Requirements

1. **Export Workflow**:
   - Export serializes the stored configurations into a formatted, human-readable JSON file named `labeler-config.json`. The file uses the canonical v1 `ConfigurationFile` envelope (§2) with `$schema`, `schemaVersion: 1`, and `metadata.updatedAt`.
   - Export writes only the configurations that pass Layer 1 schema validation, in evaluation order. Stored items that fail validation are not exported. The Import / Export View shows how many invalid items the export skips.
   - When no stored configuration is valid, the export button is disabled and the view shows "Nothing to export".
   - The download is made in the side panel (a Blob and an `<a download>` link). The extension needs no `downloads` permission.

2. **Import Sources**:
   - The user can choose a `.json` file or paste JSON text. Choosing a file loads its text into the same text box that the user pastes into. There is one import path for both sources.
   - Full import strictly requires the v1 `ConfigurationFile` envelope (`schemaVersion: 1`, `configurations: [...]`). Legacy `labels` keys, unversioned files, and bare arrays are **not** accepted on full import. (To paste a single bare configuration object, see `specs/05-configuration/share-configuration/spec.md`.)

3. **Import Validation (all or nothing on errors; warnings allowed)**:
   - Full import runs the pre-parse `schemaVersion` gate, Layer 1 structural validation, and Layer 2 semantic validation (`specs/05-configuration/json-schema/spec.md`) completely before storage changes.
   - Any blocking error prevents the entire import, displays a clear error, and leaves storage unchanged:
     - The text is not valid JSON.
     - `schemaVersion > 1` → `"This file is from a newer Labeler. Update Labeler."`.
     - Missing or invalid `schemaVersion` (or missing `configurations` array).
     - Unknown properties or Layer 1 structural failures on the envelope or any item.
     - Duplicate `configuration.id`, duplicate `transformation.id`, or duplicate extraction `targetVariable`.
     - Invalid RE2 regex or duplicate `regex-replace` flags.
     - `banner.positionMode` on `position: "bottom"`.
     - Invalid or undeclared `{{...}}` template token in action `text`.
   - Non-blocking Layer 2 **warnings** (such as an invalid or undeclared action `predicate`, bare `$VAR` in action `text`, `*.` with `includeSubdomains: true`, or an undeclared transformation `sourceVariable`) do **not** block import; imported actions with invalid predicates show `skipped-invalid` / `Never shows` on their action cards.
   - An empty list (`"configurations": []`) is valid.

4. **Conflict Resolution Strategies**:
   - `overwrite` (v1, the only strategy): the import replaces all stored items, valid and invalid, with the imported configurations under the single storage key `"library"` (`{ schemaVersion: 1, configurations }`).
   - To add one configuration without replacing the others, see `specs/05-configuration/share-configuration/spec.md`.
   - Future (not in v1): `merge-skip` keeps the existing configurations and adds only configurations with new IDs. `merge-replace` overwrites configurations with matching IDs and appends new ones.

5. **Replace Confirmation**:
   - When storage holds one or more items (valid or invalid), a valid import opens a confirmation dialog before storage changes. Validation runs first, so the user never confirms an import that would fail.
   - Title: `Replace all configurations?`
   - Message: `You have N configurations. This import deletes all of them and adds M configurations from the file. You cannot undo this. To keep a backup, export your configurations first.` N is the number of stored items, invalid items included. M is the number of imported configurations.
   - Buttons: `Cancel` and `Proceed` (danger style). `Cancel` gets focus when the dialog opens. Tab and Shift+Tab stay inside the dialog. Escape and a click on the backdrop also cancel. When the dialog closes, focus goes back to the element that had it.
   - Cancel closes the dialog, keeps the Import / Export View open and keeps the text unchanged. Storage stays unchanged.
   - When storage is empty, a valid import is written at once, without the dialog.
   - When the import holds exactly one configuration, the dialog also has `Add it instead` (`btn-confirm-add-instead`), which adds that configuration instead of replacing all (`specs/05-configuration/share-configuration/spec.md` §1.4).
   - The Import button stays disabled until the view has read the stored item count, so a fast click can never skip the dialog.
   - **Storage changes during confirmation**: when the stored item count changes while the dialog is open (another window, sync), the dialog closes, nothing is imported, and the view shows: `The stored configurations changed while the confirmation was open. Nothing was imported. Check the counts and import again.`
   - The write checks the count again, in the same storage mutation as the write. If storage no longer holds the confirmed number of items (0 when there was no dialog), nothing is written and the view shows the error.

6. **After a Successful Import**:
   - The side panel shows the Management View and the message `Imported M configurations` (`Imported 1 configuration` for one).
   - The text box, the chosen file name and any error are cleared.
   - If the storage write fails, the view stays open and shows the error.

---

## 2. Configuration File Envelope (JSON)

```json
{
  "$schema": "https://getlabeler.com/schemas/v1/config.schema.json",
  "schemaVersion": 1,
  "metadata": {
    "name": "Exported Labeler Rules",
    "updatedAt": "2026-12-12T15:30:00Z"
  },
  "configurations": [
    {
      "id": "config-prod-01",
      "name": "Production Alert",
      "enabled": true,
      "triggers": [
        {
          "type": "host",
          "pattern": "app.prod.com"
        }
      ],
      "extractions": [],
      "transformations": [],
      "actions": [
        {
          "type": "page-border",
          "width": 4,
          "color": "#FF0000"
        }
      ]
    }
  ]
}
```

The envelope schema is `configurationFileSchema` in `src/schema/configuration-file.ts`, parsed via `src/schema/parse.ts`.

### JSON Compatibility Contract
- The exported JSON format is identical to the canonical v1 `ConfigurationFile` schema, guaranteeing that exported files can be re-imported without modification.
- Unknown properties, missing `schemaVersion`, bare arrays, and legacy `labels` / `uiFlags` payloads are rejected on full import.

---

## 3. UI Testability

The Import / Export View is specified in `specs/06-user-interface/spec.md` §2 and §5.

| Element | `data-testid` |
|---|---|
| Header "more" menu button | `btn-header-menu` |
| Header menu item "Import / Export…" | `menu-item-import-export` |
| Import / Export View | `view-import-export` |
| Back button | `btn-back` |
| Export button | `btn-export` |
| Export count or "Nothing to export" | `export-status` |
| Note about skipped invalid items | `export-skipped-note` |
| File input | `input-import-file` |
| Chosen file name | `import-file-name` |
| JSON text box | `input-import-json` |
| Import button | `btn-import` |
| Import error | `import-error` |
| Replace confirmation dialog | `dialog-confirm-import` |
| Cancel / Proceed buttons | `btn-confirm-cancel`, `btn-confirm-proceed` |
| Success message | `toast-import-success` |
| Success message close button | `btn-toast-dismiss` |

---

## 4. Acceptance Criteria & Validation

```gherkin
@configuration @import-export
Feature: JSON Import and Export Workflows
  As an extension user
  I want to export and import my rules via canonical v1 JSON files
  So that I can transfer configurations between browsers and back them up

  Scenario: Open the Import / Export View
    When the user clicks "btn-header-menu"
    And the user clicks "menu-item-import-export"
    Then "view-import-export" must be visible

  Scenario: Export configurations to downloaded JSON file
    Given 5 configurations exist in extension storage
    When the user clicks "btn-export"
    Then a file named "labeler-config.json" should be downloaded
    And the downloaded file must contain valid v1 JSON with 5 configuration definitions
    And the file must have "schemaVersion" equal to 1 and "metadata.updatedAt"

  Scenario: Export skips invalid stored items
    Given 2 valid configurations and 1 invalid item exist in extension storage
    When the user opens the Import / Export View
    Then "export-skipped-note" must say that 1 invalid item will not be exported
    And the downloaded file must contain 2 configurations

  Scenario: Export is disabled when nothing is valid
    Given extension storage is empty
    When the user opens the Import / Export View
    Then "btn-export" must be disabled
    And "export-status" must say "Nothing to export"

  Scenario: Import pasted JSON into empty storage
    Given extension storage is empty
    When the user pastes a valid v1 file with 2 configurations into "input-import-json"
    And the user clicks "btn-import"
    Then no confirmation dialog must show
    And storage key "library" must contain schemaVersion 1 and the 2 configurations
    And the Management View must show
    And "toast-import-success" must contain "Imported 2 configurations"

  Scenario: Import a file over existing data after confirmation
    Given 3 configurations exist in extension storage
    When the user chooses a valid v1 file with 1 configuration in "input-import-file"
    And the user clicks "btn-import"
    Then "dialog-confirm-import" must say that 3 configurations will be deleted and 1 configuration added
    And "btn-confirm-cancel" must have focus
    When the user clicks "btn-confirm-proceed"
    Then storage key "library" must contain only the imported configuration

  Scenario: Import an empty list over existing data
    Given 3 configurations exist in extension storage
    When the user imports a valid v1 file with 0 configurations and clicks "btn-confirm-proceed"
    Then storage key "library" must contain 0 configurations
    And "toast-import-success" must contain "Imported 0 configurations"

  Scenario: Storage changes while the confirmation is open
    Given 3 configurations exist in extension storage
    And the replace confirmation is open for a valid file
    When another window adds a configuration to storage
    Then "dialog-confirm-import" must close
    And "import-error" must say that the stored configurations changed
    And storage must keep the 4 configurations

  Scenario: Cancel the replace confirmation
    Given 3 configurations exist in extension storage
    And the user has pasted a valid file into "input-import-json"
    When the user clicks "btn-import"
    And the user clicks "btn-confirm-cancel"
    Then "view-import-export" must still be visible
    And "input-import-json" must keep the pasted text
    And the 3 configurations in storage must remain unchanged
    And Escape and a click on the backdrop must also cancel

  Scenario: Prevent import of corrupted JSON file
    Given a file containing syntax errors: "{\"configurations\": [unclosed"
    When the user attempts to import the file
    Then the import must be blocked
    And a clear error alert must indicate JSON syntax error
    And existing configurations in storage must remain unchanged

  Scenario: Reject a file from a newer Labeler version
    Given a file with "schemaVersion": 2 and "configurations": []
    When the user attempts to import the file
    Then the import must be blocked
    And "import-error" must contain "This file is from a newer Labeler. Update Labeler."

  Scenario: Block an import with one invalid item
    Given a v1 file with 1 valid configuration and 1 item without an "id"
    When the user attempts to import the file
    Then the import must be blocked
    And "import-error" must name the invalid item
    And existing configurations in storage must remain unchanged

  Scenario: Block an import with duplicate IDs
    Given a v1 file with 2 configurations that have the ID "config-1"
    When the user attempts to import the file
    Then the import must be blocked
    And "import-error" must name "config-1"

  Scenario: Allow an import whose action has an invalid predicate warning
    Given extension storage is empty
    And a v1 file with 1 configuration whose banner action has predicate "$UNDECLARED == 'prod'"
    When the user imports the file
    Then the import must succeed
    And storage key "library" must contain that configuration
```

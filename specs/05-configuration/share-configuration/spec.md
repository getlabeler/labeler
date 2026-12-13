# Specification: 05.4 - Share One Configuration

A user can send one configuration to another Labeler user and add a configuration that someone sent them. This is separate from the full Import / Export (`specs/05-configuration/import-export/spec.md`), which backs up and replaces **all** configurations.

Design record: `wireframes/config-sharing/` (Options A and D, with the review summary of Option D). Terms follow `glossary.md`.

## 1. Functional Requirements

### 1.1 Share (export one configuration)

1. **Entry points**: Two controls open the Share dialog (`dialog-share`) for one configuration:
   - The **Management View** row menu gets a `Share…` item (`menu-item-share-${id}`), between `Disable`/`Enable` and `Delete`.
   - The **Applied Configuration** card in the **Current Tab View** (`applied-config-card`) gets a `Share` button (`btn-share-applied`).
2. **Only valid configurations**: Share is available only for a stored configuration that passes the configuration schema. Stored items that fail validation get no Share control.
3. **Content**: The shared content is the v1 configuration file envelope (`specs/05-configuration/import-export/spec.md` §2) with `schemaVersion: 1` and exactly one item in `configurations`:
   - The item is the stored configuration as it is, `id` and `enabled` included. Unknown stored properties are not written.
   - `metadata.name` is the configuration name. `metadata.updatedAt` is the time of the share.
   - The content never holds values read from a page (Tab Context, Live Values, test values). It holds only what the configuration defines: trigger patterns, key names, JSON paths, lookup tables, action text and colors.
4. **The Share dialog** shows:
   - The title `Share "<name>"`.
   - The share code (§2.2) in a read-only box (`share-code`). The box shows the start of the code and lets the user select all of it.
   - `Copy share code` (`btn-copy-share-code`, primary), `Copy as JSON` (`btn-copy-share-json`) and `Download .json` (`btn-share-download`).
   - The notice (`share-notice`): `The code is not secret. It holds the sites, key names and text of this configuration. It does not hold values read from pages.`
   - `Close` (`btn-share-close`). Escape and a click on the backdrop also close the dialog. Focus rules are the same as the replace confirmation dialog (`import-export/spec.md` rule 5): focus goes to `Copy share code` on open, Tab stays inside, and focus goes back to the opener on close.
5. **Copy**: `Copy share code` writes the share code, and `Copy as JSON` writes the formatted JSON (two-space indent), to the clipboard. The side panel writes the clipboard only in response to the click. The extension asks for no new permission (`clipboardWrite` or `clipboardRead`).
   - On success the dialog closes and the message `Share code copied` or `JSON copied` shows (`toast-share-copied`).
   - When the clipboard write fails, the dialog stays open and shows `Could not copy. Select the code and copy it.` (`share-error`). The share code box stays selectable.
6. **Download**: `Download .json` saves the formatted JSON as `labeler-<slug>.json`, the same way as the full export (a Blob and an `<a download>` link, no `downloads` permission). `<slug>` is the name in lowercase, with each run of characters other than `a-z` and `0-9` changed to one `-`, without a leading or trailing `-`, and cut to 60 characters. When the slug is empty, the file name is `labeler-configuration.json`. The dialog stays open.

### 1.2 Paste (import one configuration)

7. **Entry points**: The **Paste Configuration View** (`view-paste-config`) opens from:
   - The header `⋮` menu item `Paste shared configuration…` (`menu-item-paste-config`), below `Import / Export…`.
   - **Paste anywhere**: a paste in the Current Tab View or the Management View while focus is not in a text field. When the pasted text starts with `labeler1:`, or is JSON that holds a configuration (§1.2 rule 9), the view opens with that text and runs the review at once. Other pasted text is ignored. The extension reads only the text of the paste event; it never reads the clipboard on its own.
   - The replace confirmation of the full import, for a file with one configuration (§1.4).
8. **The view** has:
   - A `← Back` button (`btn-back`) and the title `Paste shared configuration`.
   - The text `Paste a configuration that someone shared with you. It is added to your list. Your other configurations do not change.`
   - A text box (`input-paste-config`) for a share code or JSON, and a `📂 Choose .json file` file input (`input-paste-file`). Choosing a file loads its text into the text box, with the same size limit as the full import.
   - A `Review` button (`btn-review-paste`), disabled while the text box is empty.
9. **Accepted input**: a share code (§2.2), a v1 `ConfigurationFile` envelope (`schemaVersion: 1`, `configurations: [...]`), or a single bare `Configuration` object (an object with `id`, `name`, and `triggers`, checked explicitly outside the file envelope for chat/ticket convenience). Legacy `labels` keys and bare arrays are not accepted. The input is valid when it holds **exactly one** configuration that passes Layer 1 + Layer 2 validation (blocking on errors only; non-blocking warnings such as an invalid predicate are allowed).
10. **Errors** (`paste-error`). Each error keeps the text in the box and stores nothing:
    - The text is larger than 1 MB: `The text exceeds the maximum size limit of 1 MB.`
    - The share code cannot be decoded: `This share code is not complete or not valid. Ask for it again, or ask for the JSON.`
    - The share code has an unknown version prefix (for example `labeler2:`): `This share code is from a newer Labeler. Update Labeler, or ask for the JSON.`
    - The JSON envelope has `schemaVersion > 1`: `This file is from a newer Labeler. Update Labeler.`
    - The text is not valid JSON: the JSON error, as in the full import.
    - No configuration is found: `No configuration found. Paste a share code or the JSON of one configuration.`
    - More than one configuration: `This holds N configurations. Use ⋮ → Import / Export… to import a file of many.`
    - The configuration fails Layer 1 or Layer 2 validation: `The configuration is not valid.` and the validation errors, as in the full import.
11. **Review** (`section-paste-review`): a valid input shows, in plain words:
    - The name (`paste-review-name`).
    - `Runs on`: every trigger pattern (`paste-review-triggers`).
    - `Reads`: each `cookie`, `local-storage`, `session-storage`, and `meta` extraction as `<type>: <key>` (with the JSON path, when present), highlighted as a warning (`paste-review-reads`). When there are none: `Only the page address`.
    - `Shows`: one chip per action, with the action type label, in order (`paste-review-actions`). When there are none: `No actions`.
    - `On this tab` (`paste-review-tab`), for the configuration added at the end: `Would apply here`, `Matches, but #N "<name>" applies first`, or `Does not match this tab`. A page without an evaluable URL shows `Does not match this tab`.
    - When a stored configuration has the same `id`: the note `You already have this configuration as #N "<name>". The shared one is added as a separate configuration.` (`paste-review-same-id`).
12. **Enable it now** (`toggle-paste-enable`): a checkbox that sets the `enabled` value that is saved.
    - It is on by default when the shared configuration is enabled (`enabled !== false`) and has no `cookie`, `local-storage`, `session-storage`, or `meta` extraction.
    - Otherwise it is off, and the hint `Off by default because it reads data from pages.` shows when it reads page data.
13. **Add**: the button `Add as #N` (`btn-add-pasted`), where N is the stored item count plus one.
    - The configuration gets a **new `id`**, made the same way as Clone. Its name does not change.
    - It is added at the **end** of the evaluation order, in one storage mutation to the `"library"` key. Every other stored item, invalid items included, stays unchanged.
    - A paste never replaces or deletes a stored item.
14. **After a successful add**: the side panel shows the Management View, scrolls to the new card and highlights it (`is-highlighted`) for a short time, and shows `Added "<name>" as #N` (`toast-paste-success`), with ` (disabled)` at the end when it was added disabled. N is the real position after the write. The text box, file name, review and error are cleared.
15. **Cancel**: `← Back` and Escape return to the view that opened the Paste Configuration View. Nothing is stored.
16. **Write failure**: when the storage write fails, the view stays open with the review and shows the error in `paste-error`.

### 1.3 Round trip

17. Content made by Share (code, JSON or file) and added by Paste gives a configuration that is equal to the original, except for `id` and the `enabled` value that the user chose.
18. A file made by `Download .json` is also a valid file for the full import (it is a normal envelope with one item).

### 1.4 Safety net in the full import

19. When a valid full import holds **exactly one** configuration and storage is not empty, the replace confirmation dialog (`dialog-confirm-import`) gets a third button, `Add it instead` (`btn-confirm-add-instead`), placed before `Proceed`. It closes the dialog and opens the Paste Configuration View with the same text and its review. The full import does not run. The dialog text and its other buttons do not change.

---

## 2. Configuration Schema (JSON)

The configuration schema does not change. Share writes the existing envelope (`configurationFileSchema`, `src/schema/configuration-file.ts`) with one item.

### 2.1 Shared JSON

```json
{
  "$schema": "https://getlabeler.com/schemas/v1/config.schema.json",
  "schemaVersion": 1,
  "metadata": {
    "name": "Production Console Guard",
    "updatedAt": "2026-12-12T10:00:00.000Z"
  },
  "configurations": [
    {
      "id": "cfg-prod",
      "name": "Production Console Guard",
      "enabled": true,
      "triggers": [
        { "type": "host", "pattern": "*.prod.acme.example" }
      ],
      "extractions": [
        { "id": "x1", "type": "cookie", "key": "acme_role", "targetVariable": "ROLE" }
      ],
      "transformations": [
        { "id": "t1", "operation": "to-upper", "sourceVariable": "ROLE" }
      ],
      "actions": [
        { "id": "a1", "type": "banner", "text": "PRODUCTION · {{$ROLE}}", "position": "top" },
        { "id": "a2", "type": "page-border", "width": 4, "color": "#dc2626" }
      ]
    }
  ]
}
```

Paste also accepts the single configuration object alone (the item inside `configurations`).

### 2.2 Share code

```text
share-code = "labeler1:" payload
payload    = base64url( deflate-raw( utf8( minified-envelope-json ) ) )
```

- `labeler1` is the format version. A later format uses a new prefix (`labeler2:`). Paste must keep reading `labeler1:` codes.
- `minified-envelope-json` is the §2.1 envelope with no whitespace between tokens.
- `base64url` uses the URL- and file-safe alphabet (`-`, `_`) without `=` padding. Paste also accepts codes with `=` padding, and ignores spaces and line breaks inside the code (chat apps wrap long text).
- `deflate-raw` is DEFLATE without a zlib or gzip header (RFC 1951).
- The decoded JSON is validated by exactly the same rules as pasted JSON (§1.2 rules 9 and 10), size limit included.

### Compatibility contract
- No new configuration field. No storage change.
- A Labeler version without this feature can import a shared `.json` file through the full import, which replaces all configurations after the existing confirmation.

---

## 3. UI Testability

| Element | `data-testid` |
|---|---|
| Row menu item `Share…` | `menu-item-share-${id}` |
| Share button on the applied card | `btn-share-applied` |
| Share dialog | `dialog-share` |
| Share code box | `share-code` |
| Copy share code / Copy as JSON / Download / Close | `btn-copy-share-code`, `btn-copy-share-json`, `btn-share-download`, `btn-share-close` |
| Share notice / Share error | `share-notice`, `share-error` |
| Copied message | `toast-share-copied` |
| Header menu item `Paste shared configuration…` | `menu-item-paste-config` |
| Paste Configuration View | `view-paste-config` |
| Back button | `btn-back` |
| Text box / File input | `input-paste-config`, `input-paste-file` |
| Review button | `btn-review-paste` |
| Error | `paste-error` |
| Review section | `section-paste-review` |
| Review rows | `paste-review-name`, `paste-review-triggers`, `paste-review-reads`, `paste-review-actions`, `paste-review-tab`, `paste-review-same-id` |
| Enable it now | `toggle-paste-enable` |
| Add button | `btn-add-pasted` |
| Success message | `toast-paste-success` |
| `Add it instead` in the replace confirmation | `btn-confirm-add-instead` |

---

## 4. Acceptance Criteria & Validation

```gherkin
@configuration @share
Feature: Share one configuration
  As an extension user
  I want to send one configuration to a teammate and add one that I received
  So that we can label the same sites the same way without replacing our other configurations

  Background:
    Given these configurations are stored in this order:
      | id          | name                     | trigger               | enabled |
      | cfg-prod    | Production Console Guard | *.prod.acme.example   | true    |
      | cfg-staging | Staging cluster          | staging.acme.internal | true    |
      | cfg-local   | Local dev                | localhost             | false   |

  Scenario: Open Share from the Management View
    Given the Management View is shown
    When the user opens the row menu of "cfg-staging"
    And the user clicks "menu-item-share-cfg-staging"
    Then "dialog-share" must be visible with the title 'Share "Staging cluster"'
    And "btn-copy-share-code" must have focus
    And "share-code" must start with "labeler1:"

  Scenario: Open Share from the applied configuration
    Given the active tab shows "https://app.prod.acme.example/orders"
    And the Current Tab View is shown
    When the user clicks "btn-share-applied"
    Then "dialog-share" must be visible with the title 'Share "Production Console Guard"'

  Scenario: Copy the share code
    Given the Share dialog of "cfg-prod" is open
    When the user clicks "btn-copy-share-code"
    Then the clipboard must hold the share code of "cfg-prod"
    And "dialog-share" must close
    And "toast-share-copied" must contain "Share code copied"

  Scenario: Copy fails
    Given the Share dialog of "cfg-prod" is open
    And the clipboard write fails
    When the user clicks "btn-copy-share-code"
    Then "dialog-share" must stay open
    And "share-error" must contain "Could not copy"

  Scenario: Download one configuration
    Given the Share dialog of "cfg-prod" is open
    When the user clicks "btn-share-download"
    Then a file named "labeler-production-console-guard.json" must be downloaded
    And it must hold an envelope with 1 configuration with the id "cfg-prod"
    And "metadata.name" must be "Production Console Guard"

  Scenario: Shared content holds no page values
    Given the active tab has the cookie "acme_role" with the value "admin"
    When the user copies the JSON of "cfg-prod"
    Then the JSON must contain "acme_role"
    And the JSON must not contain "admin"

  Scenario: Paste a share code anywhere in the panel
    Given a share code of the configuration "Billing admin" that reads the cookie "tenant"
    And the Current Tab View is shown and no text field has focus
    When the user pastes the share code
    Then "view-paste-config" must be visible
    And "section-paste-review" must show the name "Billing admin"
    And "paste-review-reads" must contain "cookie: tenant"
    And "toggle-paste-enable" must be unchecked

  Scenario: Ignore pasted text that is not a configuration
    Given the Management View is shown and no text field has focus
    When the user pastes "hello world"
    Then the Management View must still be shown

  Scenario: Add a pasted configuration
    Given the Paste Configuration View shows a valid review of "Grafana prod" that reads no page data
    Then "toggle-paste-enable" must be checked
    And "btn-add-pasted" must say "Add as #4"
    When the user clicks "btn-add-pasted"
    Then storage key "library" must hold 4 configurations
    And the first 3 must be unchanged
    And the 4th must be "Grafana prod" with a new id and enabled true
    And the Management View must show the card of "Grafana prod" with "is-highlighted"
    And "toast-paste-success" must contain 'Added "Grafana prod" as #4'

  Scenario: Add disabled
    Given the Paste Configuration View shows a valid review of "Billing admin"
    And "toggle-paste-enable" is unchecked
    When the user clicks "btn-add-pasted"
    Then the stored "Billing admin" must have enabled false
    And "toast-paste-success" must end with "(disabled)"

  Scenario: Paste a configuration that has a stored id
    Given the user copied the JSON of "cfg-staging"
    When the user pastes it into "input-paste-config" and clicks "btn-review-paste"
    Then "paste-review-same-id" must contain '#2 "Staging cluster"'
    When the user clicks "btn-add-pasted"
    Then storage must hold 4 configurations
    And the new configuration must not have the id "cfg-staging"

  Scenario: Show the result on this tab
    Given the active tab shows "https://app.prod.acme.example/"
    When the user reviews a pasted configuration with the trigger "app.prod.acme.example"
    Then "paste-review-tab" must contain 'Matches, but #1 "Production Console Guard" applies first'

  Scenario Outline: Reject input that is not one valid configuration
    When the user pastes <input> into "input-paste-config" and clicks "btn-review-paste"
    Then "paste-error" must contain <message>
    And "section-paste-review" must not be visible
    And storage must be unchanged

    Examples:
      | input                                   | message                                      |
      | "labeler1:%%%"                          | "not complete or not valid"                   |
      | "labeler2:abc"                          | "from a newer Labeler"                        |
      | "{ \"configurations\": [unclosed"       | "The JSON is not valid"                       |
      | "{ \"foo\": 1 }"                        | "No configuration found"                      |
      | a file with 2 configurations            | "This holds 2 configurations"                 |
      | a configuration with an empty name      | "The configuration is not valid"              |

  Scenario: Round trip
    Given the user copied the share code of "cfg-prod"
    When the user pastes it and adds it
    Then the new configuration must equal "cfg-prod" except for "id"

  Scenario: Cancel a paste
    Given the Paste Configuration View was opened from the Current Tab View with a valid review
    When the user clicks "btn-back"
    Then the Current Tab View must be shown
    And storage must be unchanged

  Scenario: Add instead of replace in the full import
    Given the Import / Export View holds a valid file with 1 configuration
    When the user clicks "btn-import"
    Then "dialog-confirm-import" must show "btn-confirm-add-instead"
    When the user clicks "btn-confirm-add-instead"
    Then "view-paste-config" must be visible with the review of that configuration
    And storage must be unchanged

  Scenario: No add-instead for a file of many
    Given the Import / Export View holds a valid file with 2 configurations
    When the user clicks "btn-import"
    Then "dialog-confirm-import" must not show "btn-confirm-add-instead"
```

---

## 5. Out of Scope (later work)

- Choosing what to leave out of a share (lookup table values, disabled actions). Wireframe Option B.
- Replacing a stored configuration with the same `id` instead of adding. Wireframe Option A.
- Choosing the position of an added configuration.
- Sharing many selected configurations, and adding some items from a file of many (`merge-skip`, `merge-replace` in `import-export/spec.md` rule 4). Wireframe Option C.
- Editing a pasted configuration before it is saved. Wireframe Option B.
- Links or QR codes. They would need a hosted page, so they are not offline.

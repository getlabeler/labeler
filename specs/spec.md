# Specification: Master Pipeline & Configuration Architecture

## 1. Functional Requirements
1. **User-Provided Configuration Name**: Each configuration must have a user-provided, human-readable name stored directly in the configuration (`name` property). This name is mandatory and enables users to identify, search, organize, and manage configurations in both the side panel UI and version-controlled JSON files.
2. **Pipeline Execution Order**: The system evaluates each configuration through a strict sequential flow:
   - **Step 1: Trigger (`1:m`, Required)**: Evaluates page URL or domain against one or more trigger conditions. If none evaluate to `true`, the configuration halts immediately and unmounts any existing indicators for this configuration.
   - **Step 2: Extract (`0:m`, Optional)**: Reads dynamic data values from URL, web storage, cookies, or meta elements, storing them in named variables (e.g., `$MY_SUBDOMAIN`).
   - **Step 3: Transform (`0:m`, Optional)**: Transforms or translates extracted variable values using dictionary lookups, string formatters, or regex replacements.
   - **Step 4: Action (`0:m`, Optional)**: Executes visible indicators (banners, badges, diagonal banners, borders, tab titles) using static text or variable interpolation. Each action can optionally define a conditional `predicate` with boolean logic (`and`, `or`, `xor`, `not`, and parentheses).
3. **Cardinality & Drafting Flexibility**:
   - `triggers`: **`1:m`** (at least 1 required). Multiple triggers use OR evaluation (any match succeeds).
   - `extractions`: **`0:m`** (optional).
   - `transformations`: **`0:m`** (optional).
   - `actions`: **`0:m`** (optional). While an active configuration normally has actions, allowing 0 actions enables authoring rules in drafts, performing maintenance, or disabling actions without deleting the configuration.
4. **Backwards Compatibility**: All configurations must be backwards compatible across future versions. New schema additions must be optional with safe defaults.
5. **Evaluation Precedence (First-Match-Wins)**: When multiple configurations have triggers that match the active webpage, the first matching configuration in the `configurations` array wins and executes. All subsequent matching configurations are skipped. Users control rule priority directly by ordering configurations in the JSON array or by reordering them in the Management View (`06-user-interface/configuration-management/reordering/spec.md`). The side panel shows the result for the current tab: the applied configuration (the first match) and every shadowed configuration (a later match that does not run), see `06-user-interface/current-tab-view/spec.md`.
6. **Regular Expression Engine (all user patterns)**: Every user-written pattern (regex triggers, regex capture extraction and the `regex-replace` transformation) runs on a linear-time regular expression engine, so the run time grows only with the input length and a pattern cannot block the host page.
   - Time budget: one regex evaluation must finish in less than 100 ms on an input of up to 10,000 characters.
   - Supported: character classes, quantifiers, alternation, anchors, numbered and named capture groups (`(?<name>...)`), and `$1`, `$2`, `$<name>`, `$&` in replacements.
   - Not supported: lookahead (`(?=`, `(?!`), lookbehind (`(?<=`, `(?<!`) and backreferences inside a pattern (`\1`, `\k<name>`).
   - Allowed flags: `g`, `i`, `m`, `s`, `u`, each at most once.
   - A pattern that does not compile, or that uses an unsupported feature or flag, fails validation. The editor shows the reason. If such a pattern reaches the engine (for example, from an imported file), it is logged, the trigger does not match, and an extraction or transformation output is cleared (`undefined`). It never breaks the host page.

---

## 2. Configuration Schema (JSON)

Every configuration must conform to this canonical JSON structure:

```json
{
  "$schema": "https://getlabeler.com/schemas/v1/config.schema.json",
  "version": "1.0.0",
  "configurations": [
    {
      "id": "prod-environment-guard",
      "name": "Production Guard",
      "isActive": true,
      "triggers": [
        {
          "type": "regex",
          "pattern": "^https:\\/\\/([a-z0-9-]+)\\.prod\\.example\\.com\\/.*"
        },
        {
          "type": "domain",
          "pattern": "prod.internal.net"
        }
      ],
      "extractions": [
        {
          "targetVariable": "CLUSTER",
          "source": "url",
          "pattern": "^https:\\/\\/([a-z0-9-]+)\\.prod\\.example\\.com\\/.*",
          "captureIndex": 1,
          "defaultValue": "global"
        }
      ],
      "transformations": [
        {
          "id": "t1",
          "operation": "lookup",
          "sourceVariable": "CLUSTER",
          "map": {
            "us-e1": "US East 1",
            "eu-w1": "Europe West 1"
          },
          "default": "Global Cluster"
        }
      ],
      "actions": [
        {
          "type": "tab_title",
          "mode": "prefix",
          "text": "[PROD] "
        },
        {
          "type": "page_border",
          "width": "4px",
          "color": "#FF0000"
        },
        {
          "type": "banner",
          "position": "top",
          "color": "#FF0000",
          "content": "PROD: $CLUSTER",
          "predicate": "($ROLE == 'admin' and not ($DEBUG == 'true'))"
        }
      ]
    }
  ]
}
```

### JSON Compatibility Contract
- `name` is required on each configuration object as a non-empty string provided by the user.
- `id` and `triggers` (array with `minItems: 1`) are mandatory.
- `extractions`, `transformations`, and `actions` are optional arrays (default: `[]`).
- For backwards compatibility, the configuration collection key supports both `"configurations"` and `"labels"`.

---

## 3. Acceptance Criteria & Validation

```gherkin
Feature: Master Pipeline Execution & Configuration Naming
  As a user managing web environments
  I want each configuration to have a user-provided name stored in the configuration
  And have rules evaluated through Trigger (1:m), Extract (0:m), Transform (0:m), and Action (0:m)
  So that configurations are easily identified, organized, and shared

  Scenario: Configuration with user-provided name renders and executes
    Given a configuration with user-provided name "Production Region Guard"
    And the configuration has a trigger for "app.prod.com"
    And the configuration has a top banner action with text "PRODUCTION"
    When the user navigates to "https://app.prod.com"
    Then the configuration "Production Region Guard" must be identified by its name in the UI
    And the top banner action must be displayed on the page

  Scenario: Rejection of configuration without a user-provided name
    Given a configuration JSON payload missing the "name" property:
      """
      {
        "id": "unnamed-config",
        "triggers": [{ "type": "domain", "pattern": "example.com" }]
      }
      """
    When the configuration validator parses the payload
    Then validation must fail
    And the error must specify that "name" is required and cannot be empty

  Scenario: Renaming an existing configuration updates JSON storage
    Given an existing configuration named "Old Environment Name"
    When the user edits the configuration name to "New Environment Name" and saves
    Then the stored JSON configuration must have "name" equal to "New Environment Name"
    And the new name must be displayed immediately across the UI

  Scenario: Early termination when all triggers fail
    Given an active configuration "Staging Guard" with domain trigger "staging.example.com"
    When the user navigates to "https://production.example.com"
    Then all triggers must evaluate to false
    And no extractions, transformations, or actions must be executed

  Scenario: First matching configuration wins when multiple configurations match
    Given two active configurations ordered in the configurations array:
      | Order | Name                   | Trigger Pattern        | Banner Text           |
      | 1     | Specific Admin Staging | staging.example.com    | ADMIN STAGING BANNER  |
      | 2     | General Staging        | *.example.com          | GENERAL STAGING BANNER|
    When the user navigates to "https://staging.example.com"
    Then only the first configuration "Specific Admin Staging" must execute
    And the top banner must display "ADMIN STAGING BANNER"
    And the second configuration "General Staging" must not inject any actions

  Scenario: Reordering configurations changes the winning configuration
    Given two active configurations reordered in the configurations array:
      | Order | Name                   | Trigger Pattern        | Banner Text           |
      | 1     | General Staging        | *.example.com          | GENERAL STAGING BANNER|
      | 2     | Specific Admin Staging | staging.example.com    | ADMIN STAGING BANNER  |
    When the user navigates to "https://staging.example.com"
    Then only the first configuration "General Staging" must execute
    And the top banner must display "GENERAL STAGING BANNER"
```

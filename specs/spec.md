# Specification: Master Pipeline & Configuration Architecture

## 1. Functional Requirements
1. **Pipeline Execution Order**: The system evaluates rules through a strict sequential flow:
   - **Step 1: Trigger (`1:m`, Required)**: Evaluates page URL or domain against one or more trigger conditions. If none evaluate to `true`, the rule halts immediately and unmounts any existing indicators for this rule.
   - **Step 2: Extract (`0:m`, Optional)**: Reads dynamic data values from URL, web storage, or cookies, storing them in named variables (e.g., `$MY_SUBDOMAIN`).
   - **Step 3: Transform (`0:m`, Optional)**: Transforms or translates extracted variable values using dictionary lookups, string formatters, or regex replacements.
   - **Step 4: Action (`0:m`, Optional)**: Executes visible indicators (banners, badges, borders, tab titles) using static text or variable interpolation.
2. **Cardinality & Drafting Flexibility**:
   - `triggers`: **`1:m`** (at least 1 required). Multiple triggers use OR evaluation (any match succeeds).
   - `extractions`: **`0:m`** (optional).
   - `transformations`: **`0:m`** (optional).
   - `actions`: **`0:m`** (optional). Although an active rule without actions produces no visible side effects, allowing 0 actions enables authoring rules in drafts, performing maintenance, or disabling actions without deleting rules.
3. **Backwards Compatibility**: All configurations must be backwards compatible across future versions. New schema additions must be optional with safe defaults.

---

## 2. Configuration Schema (JSON)

Every rule in the configuration must conform to this canonical JSON structure:

```json
{
  "$schema": "https://labeler.dev/schemas/v1/rule.schema.json",
  "version": "1.0.0",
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
      "targetVariable": "$CLUSTER",
      "source": "url",
      "pattern": "^https:\\/\\/([a-z0-9-]+)\\.prod\\.example\\.com\\/.*",
      "captureIndex": 1,
      "defaultValue": "global"
    }
  ],
  "transformations": [
    {
      "sourceVariable": "$CLUSTER",
      "operations": [
        {
          "type": "lookup",
          "map": {
            "us-e1": "US East 1",
            "eu-w1": "Europe West 1"
          },
          "default": "Global Cluster"
        }
      ]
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
      "content": "PROD: $CLUSTER"
    }
  ]
}
```

### JSON Compatibility Contract
- `id`, `name`, and `triggers` (array with `minItems: 1`) are mandatory.
- `extractions`, `transformations`, and `actions` are optional arrays (default: `[]`).
- Variable syntax inside text templates must follow `$VARIABLE_NAME` (uppercase alphanumeric with underscores).

---

## 3. Acceptance Criteria & Validation

```gherkin
Feature: Master Pipeline Execution
  As a user managing web environments
  I want rules evaluated sequentially through Trigger (1:m), Extract (0:m), Transform (0:m), and Action (0:m)
  So that visual labels accurately reflect environment context with drafting and maintenance flexibility

  Scenario: Complete end-to-end pipeline execution with multiple triggers
    Given an active rule "Production Cluster" with triggers:
      | Type   | Pattern                                              |
      | regex  | ^https:\/\/([a-z0-9-]+)\.prod\.example\.com\/.*      |
      | domain | prod.internal.net                                    |
    And an extraction for "$CLUSTER" from regex capture group 1
    And a transformation mapping "$CLUSTER" "us-e1" to "US East 1"
    And actions for a top banner and tab title prefix
    When the user navigates to "https://us-e1.prod.example.com/dashboard"
    Then the trigger evaluation must evaluate to true
    And the variable "$CLUSTER" must extract "us-e1"
    And the variable "$CLUSTER" must map to "US East 1"
    And a top banner must display "PROD: US East 1"
    And the browser tab title must be prefixed with "[PROD]"

  Scenario: Matching on secondary trigger in multi-trigger rule
    Given an active rule with a regex trigger for "*.prod.example.com" and a domain trigger for "prod.internal.net"
    When the user navigates to "https://prod.internal.net/overview"
    Then the trigger evaluation must evaluate to true
    And any configured actions must be executed

  Scenario: Rule with zero actions permits drafting without error
    Given an active rule with 1 trigger and 0 actions
    When the user navigates to a matching page
    Then the trigger must evaluate to true
    And the pipeline must complete successfully without throwing an error
    And no visual DOM changes must be injected into the page

  Scenario: Early termination when all triggers fail
    Given an active rule with domain triggers "staging-1.example.com" and "staging-2.example.com"
    When the user navigates to "https://production.example.com"
    Then all triggers must evaluate to false
    And no extractions, transformations, or actions must be executed
```

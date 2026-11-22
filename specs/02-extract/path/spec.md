# Specification: 02.2 - Path Extraction

## 1. Functional Requirements

1. **Path Assignment**: Assigns the entire URL path (`window.location.pathname`) to a user-provided variable name.
2. **Exclusion of Query & Hash**:
   - The extraction strictly extracts the pathname.
   - Query parameters (`?query=value`) and anchor hash fragments (`#target`) are excluded.
3. **Leading Slash Normalization**:
   - The extracted path always retains its leading slash `/` (e.g. `/api/v1/projects`).
   - If the current page is root, the extracted path evaluates to `"/"`.
4. **URL Percent-Decoding**:
   - Percent-encoded characters in path segments (such as `%20` for spaces, `%2F` for encoded slashes, or Unicode entities) are automatically decoded into plain text.
5. **Internal Storage & Optional Representation**:
   - Variables are stored internally as optional (`string | undefined`).
   - If the pathname is somehow unavailable:
     - If `defaultValue` is specified, the variable is assigned `defaultValue`.
     - Otherwise, the variable remains `undefined`.

---

## 2. Configuration Schema (JSON)

```json
{
  "extractions": [
    {
      "type": "path",
      "targetVariable": "CURRENT_PATH",
      "defaultValue": "/"
    },
    {
      "type": "path",
      "targetVariable": "APP_ROUTE"
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be `"path"`.
- `targetVariable` is required and must match `^[a-zA-Z][a-zA-Z0-9_]*$`.
- `defaultValue` is optional.

---

## 3. Acceptance Criteria & Validation

```gherkin
@extract @path
Feature: Path Extraction Engine
  As a rule creator
  I want to assign the active page path to a user-defined variable
  So that I can label or filter actions according to the specific route or application section

  Scenario Outline: Extracting full path across various URL structures
    Given the page URL is "<url>"
    When an extraction targets path into variable "<targetVar>"
    Then the variable "<targetVar>" should equal "<expectedPath>"

    Examples:
      | url                                                               | targetVar     | expectedPath             |
      | https://app.example.com/console/settings                         | CURRENT_PATH  | /console/settings        |
      | https://app.example.com/                                          | ROOT_PATH     | /                        |
      | https://app.example.com/orgs/marketing/reports?tab=q4#executive   | CLEAN_PATH    | /orgs/marketing/reports  |
      | https://app.example.com/projects/Alpha%20Project/overview         | DECODED_PATH  | /projects/Alpha Project/overview |

  Scenario: Path extraction isolates query string and hash fragments
    Given the page URL is "https://platform.io/clusters/prod-east/nodes?status=active#metrics"
    When an extraction targets path into variable "NODE_PATH"
    Then the variable "NODE_PATH" should equal "/clusters/prod-east/nodes"
    And the variable "NODE_PATH" should not contain "?status=active"
    And the variable "NODE_PATH" should not contain "#metrics"
```

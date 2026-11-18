# Specification: 03 - Transform Stage

## 1. Functional Requirements
1. **Multiplicity (`0:m`)**: A rule may define zero or more transformations (`transformations` array). If 0 transformations are declared, execution advances directly to Step 4 (Action).
2. **Value Mapping & Formatting**: Modifies, translates, or normalizes extracted variables before actions execute.
3. **Operation Types**:
   - `lookup`: Dictionary mapping from key to display value with optional default.
   - `transform`: String casing and whitespace formatting (`uppercase`, `lowercase`, `capitalize`, `trim`).
   - `replace`: Regular expression or substring replacement.
4. **Chained Operations**: Operations within a transformation execute sequentially in declared array order.

---

## 2. Configuration Schema (JSON)

```json
{
  "transformations": [
    {
      "sourceVariable": "$SUBDOMAIN",
      "targetVariable": "$DISPLAY_NAME",
      "operations": [
        {
          "type": "lookup",
          "map": {
            "uat-01": "staging",
            "prd-01": "production"
          },
          "default": "development"
        },
        {
          "type": "transform",
          "action": "uppercase"
        }
      ]
    }
  ]
}
```

### JSON Compatibility Contract
- `transformations` is optional and defaults to `[]`.
- `sourceVariable` is required and must begin with `$`.
- `targetVariable` is optional (defaults to overwriting `sourceVariable`).

---

## 3. Acceptance Criteria & Validation

```gherkin
@transform
Feature: Variable Transformation
  As a rule creator
  I want to transform raw extracted values into readable names
  So that visual actions display meaningful information

  Scenario: Zero transformations executes cleanly
    Given variable "$SUBDOMAIN" has extracted value "uat-01"
    And a rule with 0 transformations
    When the transform stage runs
    Then variable "$SUBDOMAIN" should retain original value "uat-01"
    And the pipeline should advance immediately to the action stage

  Scenario: Chain lookup mapping and string uppercase transformation
    Given variable "$SUBDOMAIN" has extracted value "uat-01"
    And a transformation configured for "$SUBDOMAIN":
      | Operation | Config                                         |
      | lookup    | {"uat-01": "staging", "prd-01": "production"} |
      | transform | uppercase                                      |
    When the transform stage runs
    Then variable "$SUBDOMAIN" should equal "STAGING"
```

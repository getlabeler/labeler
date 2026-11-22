# Specification: 03.3 - Find & Replace Transformations

## 1. Functional Requirements

1. **Operations**:
   - `replace`: Replaces the **first occurrence** of a literal search string with a replacement string.
   - `replace-all`: Replaces **all occurrences** of a literal search string with a replacement string.
   - `regex-replace`: Replaces patterns matching a regular expression with a replacement string.
2. **Parameters**:
   - `searchPattern` (string, required): Literal string or regular expression pattern.
   - `replacement` (string, optional, default: `""`): Substitution string. Supports capture group backreferences (`$1`, `$2`, `$&`) when using `regex-replace`.
   - `regexFlags` (string, optional, default: `"g"`): Regex flags (e.g. `"g"`, `"i"`, `"gi"`).
3. **Failure Semantics**:
   - If `regex-replace` receives an invalid regular expression syntax (e.g., unmatched parenthesis `[a-z(`), compilation fails $\rightarrow$ the optional is **cleared** (`undefined`). It must not crash the extension runtime.
   - If `searchPattern` is empty, no substitution is performed and the original string is returned.

---

## 2. Configuration Schema (JSON)

```json
[
  {
    "sourceVariable": "$RAW_ID",
    "targetVariable": "$CLEAN_ID",
    "operation": "replace",
    "searchPattern": "id_",
    "replacement": ""
  },
  {
    "sourceVariable": "$SLUG",
    "operation": "replace-all",
    "searchPattern": "_",
    "replacement": "-"
  },
  {
    "sourceVariable": "$FULL_VERSION",
    "targetVariable": "$MAJOR_VERSION",
    "operation": "regex-replace",
    "searchPattern": "^v?(\\d+)\\..*",
    "replacement": "v$1",
    "regexFlags": "i"
  }
]
```

---

## 3. Acceptance Criteria & Validation

```gherkin
@transform @replace @regex
Feature: Find and Replace Operations
  As a rule creator
  I want to clean or reformat text using literal and regular expression replacements
  So that variable contents match exact display formats

  Scenario: Literal replace replaces first match only
    Given a variable "$TEXT" with value "foo-bar-foo"
    And a transformation step:
      | operation | searchPattern | replacement |
      | replace   | foo           | baz         |
    When the transformation step is executed
    Then the result should equal "baz-bar-foo"

  Scenario: Literal replace-all replaces all matches
    Given a variable "$TEXT" with value "foo-bar-foo"
    And a transformation step:
      | operation   | searchPattern | replacement |
      | replace-all | foo           | baz         |
    When the transformation step is executed
    Then the result should equal "baz-bar-baz"

  Scenario: Regex replace with capture group backreference
    Given a variable "$BRANCH" with value "feature/ISSUE-104-login-fix"
    And a transformation step:
      | operation     | searchPattern             | replacement | regexFlags |
      | regex-replace | ^feature\\/([A-Z]+-\\d+).*| [$1]        | i          |
    When the transformation step is executed
    Then the result should equal "[ISSUE-104]"

  Scenario: Invalid regular expression clears optional to undefined
    Given a variable "$TEXT" with value "some-input"
    And a transformation step:
      | operation     | searchPattern | replacement |
      | regex-replace | ([a-z         | new-val     |
    When the transformation step is executed
    Then the target variable should not be defined
```

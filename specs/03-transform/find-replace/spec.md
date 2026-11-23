# Specification: 03.3 - Find & Replace Transformations

## 1. Functional Requirements

1. **Operations**:
   - `replace`: Replaces the **first occurrence** of a literal search string with a replacement string.
   - `replace-all`: Replaces **all occurrences** of a literal search string with a replacement string.
   - `regex-replace`: Replaces matches of a regular expression with a replacement string.
2. **Parameters**:
   - `replace` / `replace-all`:
     - `search` (string, required): Literal text to find.
     - `replacement` (string, optional, default: `""`): Literal substitution text. Character sequences such as `$1` or `$&` have no special meaning and are inserted as written.
   - `regex-replace`:
     - `pattern` (string, required): Regular expression pattern.
     - `replacement` (string, optional, default: `""`): Substitution text. Supports capture group backreferences (`$1`, `$2`, `$&`).
     - `flags` (string, optional, default: `"g"`): Regex flags from the set `g`, `i`, `m`, `s`, `u`, each at most once (e.g. `"g"`, `"i"`, `"gi"`). A provided value replaces the default completely, so `"i"` replaces only the first match. Any other flag fails validation.
   - The pattern runs on the linear-time regular expression engine defined in `specs/spec.md` requirement 6. Lookahead, lookbehind and backreferences inside the pattern are not supported.
3. **Failure Semantics**:
   - If `regex-replace` receives an invalid regular expression (e.g. an unclosed group `([a-z`), or a pattern or flag that the engine does not support, compilation fails $\rightarrow$ the optional is **cleared** (`undefined`). It must not crash the extension runtime.
   - If `search` (or `pattern`) is empty, no substitution is performed and the original string is returned.

---

## 2. Configuration Schema (JSON)

```json
[
  {
    "id": "t1",
    "operation": "replace",
    "sourceVariable": "RAW_ID",
    "targetVariable": "CLEAN_ID",
    "search": "id_",
    "replacement": ""
  },
  {
    "id": "t2",
    "operation": "replace-all",
    "sourceVariable": "SLUG",
    "search": "_",
    "replacement": "-"
  },
  {
    "id": "t3",
    "operation": "regex-replace",
    "sourceVariable": "FULL_VERSION",
    "targetVariable": "MAJOR_VERSION",
    "pattern": "^v?(\\d+)\\..*",
    "replacement": "v$1",
    "flags": "i"
  }
]
```

### JSON Compatibility Contract
- `replace` / `replace-all`: `search` (string, required), `replacement` (string, default `""`).
- `regex-replace`: `pattern` (string, required), `replacement` (string, default `""`), `flags` (string of the letters `g`, `i`, `m`, `s`, `u`, each at most once, default `"g"`).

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
      | operation | search | replacement |
      | replace   | foo    | baz         |
    When the transformation step is executed
    Then the result should equal "baz-bar-foo"

  Scenario: Literal replace-all replaces all matches
    Given a variable "$TEXT" with value "foo-bar-foo"
    And a transformation step:
      | operation   | search | replacement |
      | replace-all | foo    | baz         |
    When the transformation step is executed
    Then the result should equal "baz-bar-baz"

  Scenario: Literal replacement does not expand dollar patterns
    Given a variable "$TEXT" with value "price"
    And a transformation step:
      | operation | search | replacement |
      | replace   | price  | $&-$1       |
    When the transformation step is executed
    Then the result should equal "$&-$1"

  Scenario: Regex replace with capture group backreference
    Given a variable "$BRANCH" with value "feature/ISSUE-104-login-fix"
    And a transformation step:
      | operation     | pattern                    | replacement | flags |
      | regex-replace | ^feature\\/([A-Z]+-\\d+).* | [$1]        | i     |
    When the transformation step is executed
    Then the result should equal "[ISSUE-104]"

  Scenario: Invalid regular expression clears optional to undefined
    Given a variable "$TEXT" with value "some-input"
    And a transformation step:
      | operation     | pattern | replacement |
      | regex-replace | ([a-z   | new-val     |
    When the transformation step is executed
    Then the result should not be defined

  Scenario: Unsupported lookahead clears optional to undefined
    Given a variable "$TEXT" with value "prod-eu"
    And a transformation step:
      | operation     | pattern       | replacement |
      | regex-replace | prod(?=-eu)   | live        |
    When the transformation step is executed
    Then the result should not be defined

  Scenario: A catastrophic backtracking pattern finishes inside the time budget
    Given a variable "$TEXT" with 10000 "a" characters followed by "!"
    And a transformation step:
      | operation     | pattern | replacement |
      | regex-replace | (a+)+$  | x           |
    When the transformation step is executed
    Then the step should finish in less than 100 ms
    And the result should equal the input unchanged
```

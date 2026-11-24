# Specification: 03.2 - Splitting & Substring Transformations

## 1. Functional Requirements

1. **Operations**:
   - `split-take`: Splits the string by a delimiter, takes $N$ segments from the left or the right, and joins them again with the same delimiter.
     - `delimiter`: Non-empty string to split by (default: `"-"`).
     - `side`: `"left"` or `"right"` (default: `"left"`).
     - `count`: Integer $\ge 1$, the number of segments to keep (default: `1`).
   - `slice`: Extracts a section of a string based on character index offsets.
     - `start`: Starting index (0-based, default: `0`). A negative number counts from the end of the string.
     - `end`: Optional ending index (not included in the result). A negative number counts from the end of the string. If omitted, the slice continues to the end of the string.
   - `truncate`: Restricts the maximum character length of a string and appends a suffix when it shortens the string.
     - `length`: Maximum number of characters kept from the input (default: `20`). The suffix is not counted in this number.
     - `suffix`: String appended when truncation occurs (default: `"..."`) An empty string `""` is a valid value and appends nothing; only a missing `suffix` uses the default. In the UI, clearing the Suffix field stores `""`.
2. **Character Counting**: `slice` and `truncate` count user-perceived characters (Unicode extended grapheme clusters). An emoji, a flag or a letter with a combining accent is one character, and these operations never cut one into parts.
3. **Failure & Boundary Semantics**:
   - `split-take`: If the delimiter does not occur in the string, the entire string is returned. If `count` is larger than the number of segments, all segments are returned. Empty segments (e.g. from a leading delimiter) count as segments.
   - `slice`: Indexes beyond the string length are clamped to the string length. If the resulting start is at or after the resulting end, the result is `""`. Slicing never fails.
   - `truncate`: If the input length is $\le$ `length`, the original string is returned unaltered and no suffix is appended.
   - For all three operations, an input of `""` returns `""`, and an `undefined` input returns `undefined`.

---

## 2. Configuration Schema (JSON)

```json
[
  {
    "id": "t1",
    "operation": "split-take",
    "sourceVariable": "HOSTNAME",
    "targetVariable": "SUBDOMAIN",
    "delimiter": ".",
    "side": "left",
    "count": 1
  },
  {
    "id": "t2",
    "operation": "slice",
    "sourceVariable": "COMMIT_HASH",
    "targetVariable": "SHORT_SHA",
    "start": 0,
    "end": 7
  },
  {
    "id": "t3",
    "operation": "truncate",
    "sourceVariable": "PAGE_TITLE",
    "targetVariable": "TAB_TITLE",
    "length": 15,
    "suffix": "..."
  }
]
```

### JSON Compatibility Contract
- `split-take`: `delimiter` (string, non-empty, default `"-"`), `side` (`"left"` | `"right"`, default `"left"`), `count` (integer $\ge 1$, default `1`).
- `slice`: `start` (integer, default `0`), `end` (integer, optional).
- `truncate`: `length` (integer $\ge 1$, default `20`), `suffix` (string, default `"..."`).
- A value outside these ranges fails schema validation.

---

## 3. Acceptance Criteria & Validation

```gherkin
@transform @split @substring
Feature: Splitting and Substring Operations
  As a rule creator
  I want to parse tokens and slice long values
  So that badges and tab titles contain concise identifiers

  Scenario: Split and take from left side
    Given a variable "$CLUSTER" with value "k8s-prod-us-east-1"
    And a transformation step:
      | operation  | delimiter | side | count |
      | split-take | -         | left | 2     |
    When the transformation step is executed
    Then the result should equal "k8s-prod"

  Scenario: Split and take from right side
    Given a variable "$CLUSTER" with value "k8s-prod-us-east-1"
    And a transformation step:
      | operation  | delimiter | side  | count |
      | split-take | -         | right | 2     |
    When the transformation step is executed
    Then the result should equal "east-1"

  Scenario: Delimiter not found returns the whole string
    Given a variable "$CLUSTER" with value "standalone"
    And a transformation step:
      | operation  | delimiter | side | count |
      | split-take | -         | left | 2     |
    When the transformation step is executed
    Then the result should equal "standalone"

  Scenario: Leading delimiter produces an empty first segment
    Given a variable "$PATH" with value "/apps/billing"
    And a transformation step:
      | operation  | delimiter | side | count |
      | split-take | /         | left | 1     |
    When the transformation step is executed
    Then the result should equal ""
    And the result should be defined

  Scenario: Slice character range
    Given a variable "$COMMIT" with value "a1b2c3d4e5f6"
    And a transformation step:
      | operation | start | end |
      | slice     | 0     | 7   |
    When the transformation step is executed
    Then the result should equal "a1b2c3d"

  Scenario: Slice with a negative start counts from the end
    Given a variable "$COMMIT" with value "a1b2c3d4e5f6"
    And a transformation step:
      | operation | start |
      | slice     | -4    |
    When the transformation step is executed
    Then the result should equal "e5f6"

  Scenario: Truncate string exceeding maximum length
    Given a variable "$TITLE" with value "Customer Dashboard - Billing Overview"
    And a transformation step:
      | operation | length | suffix |
      | truncate  | 18     | ...    |
    When the transformation step is executed
    Then the result should equal "Customer Dashboard..."

  Scenario: Truncate with an empty suffix adds nothing
    Given a variable "$TITLE" with value "Customer Dashboard - Billing Overview"
    And a transformation step:
      | operation | length | suffix |
      | truncate  | 18     |        |
    When the transformation step is executed
    Then the result should equal "Customer Dashboard"

  Scenario: Truncate string under maximum length remains unchanged
    Given a variable "$TITLE" with value "Short"
    And a transformation step:
      | operation | length | suffix |
      | truncate  | 10     | ...    |
    When the transformation step is executed
    Then the result should equal "Short"

  Scenario: Empty input stays an empty string
    Given a variable "$CLUSTER" with value ""
    And a transformation step:
      | operation  | delimiter | side | count |
      | split-take | -         | left | 1     |
    When the transformation step is executed
    Then the result should equal ""
    And the result should be defined

  Scenario: Truncate never cuts an emoji into parts
    Given a variable "$LABEL" with value "🇩🇪 production"
    And a transformation step:
      | operation | length | suffix |
      | truncate  | 1      | ...    |
    When the transformation step is executed
    Then the result should equal "🇩🇪..."

  Scenario: Slice counts an emoji as one character
    Given a variable "$LABEL" with value "👩‍💻dev"
    And a transformation step:
      | operation | start |
      | slice     | 1     |
    When the transformation step is executed
    Then the result should equal "dev"
```

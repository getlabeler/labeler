# Specification: 03.2 - Splitting & Substring Transformations

## 1. Functional Requirements

1. **Operations**:
   - `split-take`: Splits the string by a delimiter and takes $N$ segments from either the left or right.
     - `splitDelimiter`: Character or string to split by (default: `"-"`).
     - `splitSide`: `"left"` or `"right"` (default: `"left"`).
     - `splitTake`: Positive integer specifying the number of segments to retain (default: `1`).
   - `slice`: Extracts a section of a string based on character index offsets.
     - `sliceStart`: Starting index (0-based, supports negative numbers for offset from end, default: `0`).
     - `sliceEnd`: Optional ending index (non-inclusive, supports negative numbers).
   - `truncate`: Restricts the maximum character length of a string, appending an optional suffix.
     - `truncateLength`: Maximum allowed character count before truncation (default: `20`).
     - `truncateSuffix`: String appended when truncation occurs (default: `"..."`).
2. **Failure & Boundary Semantics**:
   - `split-take`: If the delimiter does not exist in the string and `splitTake` is 1, the entire string is returned. If taking segments beyond available boundaries, it returns all available segments without throwing. If the input is empty or null, the optional is cleared (`undefined`).
   - `slice`: If index bounds are out of range, standard JavaScript slicing rules apply without throwing.
   - `truncate`: If input length $\le$ `truncateLength`, the original string is returned unaltered.

---

## 2. Configuration Schema (JSON)

```json
[
  {
    "sourceVariable": "$HOSTNAME",
    "targetVariable": "$SUBDOMAIN",
    "operation": "split-take",
    "splitDelimiter": ".",
    "splitSide": "left",
    "splitTake": 1
  },
  {
    "sourceVariable": "$COMMIT_HASH",
    "targetVariable": "$SHORT_SHA",
    "operation": "slice",
    "sliceStart": 0,
    "sliceEnd": 7
  },
  {
    "sourceVariable": "$PAGE_TITLE",
    "targetVariable": "$TAB_TITLE",
    "operation": "truncate",
    "truncateLength": 15,
    "truncateSuffix": "..."
  }
]
```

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
      | operation  | splitDelimiter | splitSide | splitTake |
      | split-take | -              | left      | 2         |
    When the transformation step is executed
    Then the result should equal "k8s-prod"

  Scenario: Split and take from right side
    Given a variable "$CLUSTER" with value "k8s-prod-us-east-1"
    And a transformation step:
      | operation  | splitDelimiter | splitSide | splitTake |
      | split-take | -              | right     | 2         |
    When the transformation step is executed
    Then the result should equal "east-1"

  Scenario: Slice character range
    Given a variable "$COMMIT" with value "a1b2c3d4e5f6"
    And a transformation step:
      | operation  | sliceStart | sliceEnd |
      | slice      | 0          | 7        |
    When the transformation step is executed
    Then the result should equal "a1b2c3d"

  Scenario: Truncate string exceeding maximum length
    Given a variable "$TITLE" with value "Customer Dashboard - Billing Overview"
    And a transformation step:
      | operation  | truncateLength | truncateSuffix |
      | truncate   | 18             | ...            |
    When the transformation step is executed
    Then the result should equal "Customer Dashboard..."

  Scenario: Truncate string under maximum length remains unchanged
    Given a variable "$TITLE" with value "Short"
    And a transformation step:
      | operation  | truncateLength | truncateSuffix |
      | truncate   | 10             | ...            |
    When the transformation step is executed
    Then the result should equal "Short"
```

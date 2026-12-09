# Specification: 04.5 - Diagonal Banner

## 1. Functional Requirements

1. **Purpose**: A diagonal banner is a straight colored strip with text that crosses one corner of the viewport. Depending on its settings it looks like a corner ribbon, a filled corner triangle, a horizontal banner (0°) or a vertical side banner (90°).
2. **Corner Anchoring**: The banner is anchored to one of four viewport corners: `top-left`, `top-right`, `bottom-left` or `bottom-right` (default `top-right`). It is anchored to the real viewport corner. It does not move when a `push-content` top banner shifts the page.
3. **Geometry**:
   - The strip is the band between two parallel lines: the **near edge** and the **far edge**. The strip extends to the viewport edges and is clipped by the viewport. Only the part inside the viewport is drawn.
   - **`height`** is the thickness of the strip, measured perpendicular to the strip.
   - **`distanceFromCorner`** is the shortest distance from the anchor corner to the near edge.
   - **`angle`** is the angle between the strip and the horizontal viewport edge at the anchor corner (the top edge for top corners, the bottom edge for bottom corners).
     - `0°`: the strip lies along the horizontal edge (it looks like a top or bottom banner).
     - `45°` (default): the classic corner ribbon.
     - `90°`: the strip lies along the vertical edge at the anchor corner (left side for left corners, right side for right corners).
   - **Formal definition**: Measure `x` (px) from the vertical viewport edge at the anchor corner towards the viewport center, and `y` (px) from the horizontal viewport edge at the anchor corner towards the viewport center. With `θ = angle`, `d = distanceFromCorner` and `h = height`, a viewport point is covered when:
     `d ≤ x·sin θ + y·cos θ ≤ d + h`
   - **Resulting shapes** (informative):
     - `d = 0`: the near edge touches the viewport only at the corner, so the drawn area is a **triangle** that covers the corner. At 45° each leg of the triangle is `h·√2` long.
     - `d > 0`: the drawn area is a **ribbon** that leaves the corner triangle of the page uncovered.
     - `θ = 0, d = 0`: a full-width strip of height `h` along the horizontal edge.
     - `θ = 90, d = 0`: a full-height strip of width `h` along the vertical edge.
   - **Value handling** (fail gracefully, never break the page or the configuration):
     - `angle` outside `0`–`90` is clamped to the nearest limit at render time, and a warning is logged.
     - A negative `distanceFromCorner` is treated as `0`, and a warning is logged.
     - A `height` that is missing, not a valid length or `≤ 0` uses the default, and a warning is logged.
4. **Text**:
   - The text (`content`) supports variable interpolation (for example `"$ENV"`), the same as banners.
   - The text is one line. It never wraps and never shrinks automatically.
   - The text runs parallel to the strip. It is centered across the strip thickness and centered along the visible part of the strip (the midpoint of the strip's center line inside the viewport).
   - Text that is longer than the visible part of the strip is cut off with an ellipsis (`…`).
   - **Readable direction**: The text always reads left to right and is never upside down. The text rotation is:
     - `top-left` and `bottom-right`: rotated counter-clockwise by `angle` (at 90° it reads bottom to top).
     - `top-right` and `bottom-left`: rotated clockwise by `angle` (at 90° it reads top to bottom).
   - Text uses a bold font weight, the same as banners.
5. **Overlay Only**: A diagonal banner always floats over the page. It never shifts page content, at any angle. It uses `pointer-events: none`, so all clicks reach the host page.
6. **Isolation and Layering**: The banner mounts inside the isolated Shadow DOM host (`#__labeler_indicator_host__`). When two or more indicators overlap (including two diagonal banners in the same corner), they layer in `actions` array order: a later action is drawn above an earlier one. There is no automatic stacking or offset; users separate banners with `distanceFromCorner`.
7. **Lifecycle**: Predicates, `isActive: false` and teardown behave the same as for every other action (`specs/04-action/spec.md`). On teardown, the element is removed and nothing remains on the page.
8. **Out of Scope (v1)**: `pulse`, `pulseDuration` and `flash` are not supported. If present, they are ignored.
9. **Testability Identifiers (page)**:
   - The banner element carries `data-testid="indicator-diagonal-banner"`.
   - It carries `data-corner` with the resolved corner, and `data-angle` with the resolved angle after clamping (for example `data-angle="45"`).
10. **Editor (Side Panel, Stage 4)**:
    - The action type selector (`select-action-type`) offers `Diagonal Banner` (value `diagonal_banner`).
    - The fields are in a group `diagonal-banner-options`. The diagonal banner uses its own test IDs, never the banner or badge ones:

      | Field | Test ID | Control | Default |
      |---|---|---|---|
      | Corner Position | `select-diagonal-corner` | select: Top Right, Top Left, Bottom Right, Bottom Left | `top-right` |
      | Banner Text (required) | `input-diagonal-text` | text | — |
      | Background Color | `input-diagonal-color-picker`, `input-diagonal-color` | color picker + text | `#dc2626` |
      | Text Color | `input-diagonal-text-color-picker`, `input-diagonal-text-color` | color picker + text | `#ffffff` |
      | Opacity | `input-diagonal-opacity` | number or slider, 0–1 | `1` |
      | Text Font | `input-diagonal-font` | text (CSS font family) | `sans-serif` |
      | Text Size | `input-diagonal-text-size` | px | `14px` |
      | Height | `input-diagonal-height` | px | `32px` |
      | Angle | `input-diagonal-angle` | number, 0–90, decimals allowed | `45` |
      | Distance from Corner | `input-diagonal-distance` | px, ≥ 0 | `48px` |

    - A live preview (`preview-diagonal-banner`) draws the strip in the chosen corner with the current settings.
    - While Banner Text is empty or only whitespace, the preview text is the prompt `(Enter banner text...)`, never a sample value such as `PROD`, so it cannot be mistaken for text the user typed. The example stays only as the input's `placeholder` attribute (`e.g. PROD {{$ENV}}`).
    - An empty or whitespace-only Banner Text blocks Save Action with the error `Banner text is required` (`error-diagonal-text`).
    - The editor accepts angle values only from 0 to 90 and distance values only from 0 up.
11. **Action Card (multiple-actions spec)**:
    - Type label: `Diagonal Banner`.
    - Thumbnail: a small page with a diagonal strip across the chosen corner, in the action's color.
    - Summary: `Diagonal banner (<corner>, <angle>°): '<text>'`, for example `Diagonal banner (top-right, 45°): 'PROD'`.

---

## 2. Configuration Schema (JSON)

Diagonal banners are declared as items within the configuration's `actions` array:

```json
{
  "type": "diagonal_banner",
  "corner": "top-right",
  "content": "PRODUCTION: $REGION",
  "color": "#B71C1C",
  "textColor": "#FFFFFF",
  "opacity": 0.9,
  "textFont": "sans-serif",
  "textSize": "14px",
  "height": "32px",
  "angle": 45,
  "distanceFromCorner": "48px",
  "predicate": "$REGION != 'dev'"
}
```

Filled corner triangle (distance 0):

```json
{ "type": "diagonal_banner", "corner": "bottom-left", "content": "UAT", "height": "60px", "distanceFromCorner": "0px" }
```

### JSON Compatibility Contract
- `type` must equal `"diagonal_banner"`. The type is new, so it has no legacy aliases.
- `content` is the text template and is required. It can contain variables.
- `corner` is optional: `"top-left"`, `"top-right"`, `"bottom-left"` or `"bottom-right"`. The default is `"top-right"`. An unknown value falls back to `"top-right"`.
- `color` is optional: a hex, rgb or named CSS color. The default is `"#dc2626"`.
- `textColor` is optional. The default is `"#ffffff"`.
- `opacity` is an optional number from `0.0` to `1.0`. The default is `1.0`.
- `textFont` is an optional CSS font family. The default is `"sans-serif"`.
- `textSize` is an optional px length. The default is `"14px"`.
- `height` is an optional px length (`"32px"`). A bare number string (`"32"`) or a number (`32`) means px. The default is `"32px"`.
- `distanceFromCorner` is an optional px length with the same rules as `height`. The default is `"48px"`.
- `angle` is an optional number in degrees. Decimals are allowed. The default is `45`. Values outside `0`–`90` are kept in the stored JSON but clamped at render time.
- `predicate` and `isActive` work the same as for every other action.
- Only px lengths are supported. Other units (`%`, `em`, `vw`) are not valid and use the default.
- All fields except `type` and `content` are optional, so older readers ignore the new type safely and new readers need no migration.

---

## 3. Acceptance Criteria & Validation

```gherkin
@action @diagonal-banner
Feature: Diagonal Banner
  As a user
  I want a colored diagonal strip with text across a corner of the page
  So that I see an environment flag that covers little of the page

  Scenario: Default diagonal banner
    Given a diagonal banner action with content "PROD" and no other fields
    When the banner is injected into the page
    Then the element with data-testid "indicator-diagonal-banner" must be visible
    And it must have data-corner "top-right" and data-angle "45"
    And its color must be "#dc2626" and its text color "#ffffff"
    And its thickness must be 32px and its near edge 48px from the top-right corner
    And its text must read "PROD"

  Scenario Outline: Anchoring to each corner
    Given a diagonal banner action with corner "<corner>" and content "<text>"
    When the banner is injected into the page
    Then the element with data-testid "indicator-diagonal-banner" must have data-corner "<corner>"
    And the strip must cross the "<corner>" corner of the viewport

    Examples:
      | corner       | text |
      | top-left     | DEV  |
      | top-right    | PROD |
      | bottom-left  | UAT  |
      | bottom-right | QA   |

  Scenario: Distance zero draws a triangle over the corner
    Given a diagonal banner action with corner "top-left", angle 45, height "40px" and distanceFromCorner "0px"
    When the banner is injected into the page
    Then the covered area must be the triangle with its right angle at the top-left corner
    And each leg of the triangle must be about 56.6px long

  Scenario: Distance greater than zero leaves the corner uncovered
    Given a diagonal banner action with corner "top-right", angle 45, height "32px" and distanceFromCorner "48px"
    When the banner is injected into the page
    Then the viewport point at the exact top-right corner must not be covered
    And the strip must cover the points between 48px and 80px from the corner, measured perpendicular to the strip

  Scenario: Angle zero looks like a horizontal banner
    Given a diagonal banner action with corner "top-left", angle 0, height "28px" and distanceFromCorner "0px"
    When the banner is injected into the page
    Then the strip must cover the full width of the viewport from the top edge down to 28px
    And the page content must not move

  Scenario: Angle 90 lies along the side of the corner
    Given a diagonal banner action with corner "bottom-right", angle 90, height "28px" and distanceFromCorner "0px"
    When the banner is injected into the page
    Then the strip must cover the full height of the viewport from the right edge to 28px in from it

  Scenario: Out-of-range angle is clamped
    Given a diagonal banner action with angle 120
    When the banner is injected into the page
    Then the element must have data-angle "90"
    And a warning must be logged
    And the stored configuration must still contain angle 120

  Scenario: Negative distance is treated as zero
    Given a diagonal banner action with distanceFromCorner "-10px"
    When the banner is injected into the page
    Then the banner must render as if distanceFromCorner were "0px"
    And a warning must be logged

  Scenario: Text interpolation and readable direction
    Given variable "$REGION" equals "us-east-1"
    And a diagonal banner action with corner "bottom-right", angle 45 and content "PROD $REGION"
    When the banner is injected into the page
    Then the banner text must be "PROD us-east-1"
    And the text must read left to right and must not be upside down

  Scenario Outline: Text direction at 90 degrees
    Given a diagonal banner action with corner "<corner>" and angle 90
    When the banner is injected into the page
    Then the text must read "<direction>"

    Examples:
      | corner       | direction      |
      | top-left     | bottom to top  |
      | bottom-right | bottom to top  |
      | top-right    | top to bottom  |
      | bottom-left  | top to bottom  |

  Scenario: Long text is cut off with an ellipsis
    Given a diagonal banner action with height "20px", distanceFromCorner "0px" and content longer than the visible strip
    When the banner is injected into the page
    Then the text must stay on one line
    And the text must end with "…" inside the visible strip

  Scenario: Overlay only and click-through
    Given a host page with a button under the diagonal banner
    And a diagonal banner action over that button
    When the user clicks the button through the banner
    Then the host page button must receive the click
    And the page layout must be the same as before the banner was injected

  Scenario: Anchored to the viewport when a top banner shifts the page
    Given a push-content top banner with height "28px"
    And a diagonal banner action with corner "top-right"
    When both are injected into the page
    Then the diagonal banner must stay anchored to the top-right corner of the viewport
    And it must be drawn above the top banner when it comes later in the actions array

  Scenario: Two diagonal banners in the same corner overlap in array order
    Given two diagonal banner actions with corner "top-right", content "A" and "B", in that order
    When the banners are injected into the page
    Then banner "B" must be drawn above banner "A"
    And neither banner may be offset automatically

  Scenario: Teardown
    Given a diagonal banner is rendered
    When the rule becomes inactive or the action predicate becomes false
    Then the element with data-testid "indicator-diagonal-banner" must be removed from the DOM

  Scenario: Pulse and flash are ignored
    Given a diagonal banner action with pulse true and flash true
    When the banner is injected into the page
    Then the banner must render without animation

  Scenario: Add a diagonal banner in the editor
    Given the action editor is open
    When the user selects "diagonal_banner" in "select-action-type"
    Then the group "diagonal-banner-options" must be visible
    And "input-diagonal-angle" must show 45
    And "input-diagonal-distance" must show 48
    And "input-diagonal-height" must show 32
    And "preview-diagonal-banner" must show a strip across the top-right corner

  Scenario: The editor preview shows a prompt until the user types banner text
    Given the diagonal banner editor is open with an empty "input-diagonal-text"
    Then the text of "preview-diagonal-banner" must read "(Enter banner text...)"
    And the preview must not read "PROD"
    When the user types "UAT" in "input-diagonal-text"
    Then the text of "preview-diagonal-banner" must read "UAT"
    When the user types only spaces in "input-diagonal-text"
    Then the text of "preview-diagonal-banner" must read "(Enter banner text...)"

  Scenario: Empty text blocks save
    Given the diagonal banner editor is open with an empty "input-diagonal-text"
    When the user clicks Save Action
    Then the action must not be saved
    And the error "Banner text is required" must be shown

  Scenario: Action card
    Given a configuration with a diagonal banner action with corner "top-right", angle 45 and content "PROD"
    When the configuration form is open
    Then the action card type label must be "Diagonal Banner"
    And the summary must be "Diagonal banner (top-right, 45°): 'PROD'"
    And the thumbnail must show a diagonal strip across the top-right corner
```

# Specification: 04.2 - Colored Page Borders

## 1. Functional Requirements
1. **Perimeter Framing**: Insets a continuous colored border framing the entire browser viewport.
2. **Click-Through Transparency**: Border overlays must never capture or block mouse clicks, selections, or scroll actions on the underlying page.
3. **Style Options**: Supports border line styles (`solid`, `dashed`, `double`) and widths (e.g. `2px`, `4px`, `6px`).
4. **Pulse Animation**: Supports a rhythmic pulsing animation of the outline at a specified cycle duration in seconds (defaults to 3 seconds).
5. **Flash on Tab Active**: Flashes the color change of the outline when the tab becomes active/visible.

---

## 2. Configuration Schema (JSON)

```json
{
  "border": {
    "width": "4px",
    "color": "#D32F2F",
    "style": "solid",
    "opacity": 0.85,
    "pulse": true,
    "pulseDuration": 3,
    "flash": true
  }
}
```

### JSON Compatibility Contract
- `width` is a CSS length string (e.g. `"4px"`). Defaults to `"4px"`.
- `color` is a hex or CSS color string.
- `style` is optional (`"solid"`, `"dashed"`, `"double"`); defaults to `"solid"`.
- `pulse` is an optional boolean (`true` or `false`); defaults to `false`.
- `pulseDuration` is an optional number in seconds; defaults to `3`.
- `flash` is an optional boolean (`true` or `false`); defaults to `false`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui-flags @borders
Feature: Colored Viewport Borders
  As a user
  I want a colored border framing the entire viewport
  So that I have an immediate ambient visual signal of the environment without obstructing page clicks

  Scenario: Render perimeter border
    Given a border indicator configured with color "#D32F2F" and width "5px"
    When the border renders on the page
    Then an inset border of "5px solid #D32F2F" must surround the viewport
    And the border overlay must permit all mouse clicks through to the underlying page
    And clicking elements near the edge of the screen must interact with the web app normally

  Scenario: Outline pulses with specified duration
    Given a border indicator configured with pulse enabled and pulseDuration 3
    When the border renders on the page
    Then the outline element must have the pulsing animation with duration "3s"

  Scenario: Outline flashes color change when tab becomes active
    Given a border indicator configured with flash enabled
    When the browser tab becomes active
    Then the outline element must trigger the color flash animation
```

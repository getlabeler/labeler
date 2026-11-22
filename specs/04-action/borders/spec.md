# Specification: 04.2 - Colored Page Borders

## 1. Functional Requirements
1. **Perimeter Framing**: Insets a continuous colored border framing the entire browser viewport inside the isolated Shadow DOM container (`#__labeler_indicator_host__`).
2. **Click-Through Transparency**: Border overlays must enforce `pointer-events: none` so they never capture or block mouse clicks, selections, or scroll actions on the underlying page.
3. **Style Options**: Supports border line styles (`solid`, `dashed`, `double`) and widths (e.g. `2px`, `4px`, `6px`; defaults to `4px`).
4. **Pulse Animation**: Supports an optional rhythmic pulsing animation of the outline at a specified cycle duration in seconds (defaults to 3 seconds).
5. **Flash on Tab Active**: Flashes the color change of the outline when the tab becomes active/visible.
6. **Testability Identifier**: The border element inside the Shadow DOM must carry `data-testid="indicator-border"`.

---

## 2. Configuration Schema (JSON)

Page borders are declared as items within the configuration's `actions` array:

```json
{
  "type": "page_border",
  "width": "4px",
  "color": "#D32F2F",
  "style": "solid",
  "opacity": 0.85,
  "pulse": true,
  "pulseDuration": 3,
  "flash": true
}
```

### JSON Compatibility Contract
- `type` must equal `"page_border"` (with `"border"` supported for legacy backwards compatibility).
- `width` is a CSS length string (e.g. `"4px"`). Defaults to `"4px"`.
- `color` is a hex, rgb, or named CSS color string.
- `style` is optional (`"solid"`, `"dashed"`, `"double"`); defaults to `"solid"`.
- `pulse` is an optional boolean; defaults to `false`.
- `pulseDuration` is an optional number in seconds; defaults to `3`.
- `flash` is an optional boolean; defaults to `false`.
- Legacy configurations declaring `"border": { ... }` or `"uiFlags": { "border": { ... } }` must be normalized automatically.

---

## 3. Acceptance Criteria & Validation

```gherkin
@action @borders
Feature: Colored Viewport Borders
  As a user
  I want a colored border framing the entire viewport
  So that I have an immediate ambient visual signal of the environment without obstructing page clicks

  Scenario: Render perimeter border with pointer transparency
    Given a border action configured with color "#D32F2F" and width "5px"
    When the border renders on the page
    Then an inset border element with data-testid "indicator-border" must frame the viewport
    And the border element must have "5px solid rgb(211, 47, 47)" styling
    And the border overlay must have pointer-events set to "none"
    And clicking elements near the screen perimeter must interact with the web app normally
```

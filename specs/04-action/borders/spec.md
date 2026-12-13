# Specification: 04.2 - Colored Page Borders

## 1. Functional Requirements
1. **Perimeter Framing**: Insets a continuous colored border framing the entire browser viewport inside the isolated Shadow DOM container (`#__labeler_indicator_host__`).
2. **Click-Through Transparency**: Border overlays must enforce `pointer-events: none` so they never capture or block mouse clicks, selections, or scroll actions on the underlying page.
3. **Style Options**: Supports border line styles (`solid`, `dashed`, `double`; default `"solid"`, wired directly to the rendered border style) and positive numeric px widths (default `4`).
4. **Pulse Animation**: Supports an optional rhythmic pulsing animation of the outline at a specified cycle duration in seconds (`pulseDuration > 0`, default `3`).
5. **Flash on Tab Active**: Flashes the color change of the outline when the tab becomes active/visible.
6. **Testability Identifier**: The border element inside the Shadow DOM must carry `data-testid="indicator-border"`.

---

## 2. Configuration Schema (JSON)

Page borders are declared as items within the configuration's `actions` array:

```json
{
  "type": "page-border",
  "width": 4,
  "color": "#D32F2F",
  "style": "solid",
  "opacity": 0.85,
  "pulse": true,
  "pulseDuration": 3,
  "flash": true
}
```

### JSON Compatibility Contract
- `type` must be `"page-border"`.
- `width` is an optional positive number in px (default `4`).
- `color` is an optional CSS color string (default `"#dc2626"`).
- `style` is optional (`"solid"`, `"dashed"`, `"double"`, default `"solid"`).
- `opacity` is an optional number `0..1` (default `1`).
- `pulse` is an optional boolean (default `false`).
- `pulseDuration` is an optional positive number in seconds (default `3`).
- `flash` is an optional boolean (default `false`).
- Legacy `page_border`, `border`, string `width` (e.g. `"4px"`), and config-level `border` / `uiFlags` are removed in v1.

---

## 3. Acceptance Criteria & Validation

```gherkin
@action @borders
Feature: Colored Viewport Borders
  As a user
  I want a colored border framing the entire viewport
  So that I have an immediate ambient visual signal of the environment without obstructing page clicks

  Scenario: Render perimeter border with pointer transparency and style
    Given a page-border action configured with color "#D32F2F", width 5, and style "dashed"
    When the border renders on the page
    Then an inset border element with data-testid "indicator-border" must frame the viewport
    And the border element must have "5px dashed rgb(211, 47, 47)" styling
    And the border overlay must have pointer-events set to "none"
    And clicking elements near the screen perimeter must interact with the web app normally
```

# Specification: 04.2 - Colored Page Borders

## 1. Functional Requirements
1. **Perimeter Framing**: Insets a continuous colored border framing the entire browser viewport.
2. **Click-Through Transparency**: Border overlays must never capture or block mouse clicks, selections, or scroll actions on the underlying page.
3. **Style Options**: Supports border line styles (`solid`, `dashed`, `double`) and widths (e.g. `2px`, `4px`, `6px`).

---

## 2. Configuration Schema (JSON)

```json
{
  "border": {
    "width": "4px",
    "color": "#D32F2F",
    "style": "solid",
    "opacity": 0.85
  }
}
```

### JSON Compatibility Contract
- `width` is a CSS length string (e.g. `"4px"`). Defaults to `"4px"`.
- `color` is a hex or CSS color string.
- `style` is optional (`"solid"`, `"dashed"`, `"double"`); defaults to `"solid"`.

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
```

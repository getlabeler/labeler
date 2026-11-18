# Specification: 04.1 - Banner Indicators

## 1. Functional Requirements
1. **Banner Styling**: Renders horizontal banners with configurable background color, text color, opacity, height, and typography.
2. **Variable Interpolation**: Any variable token in the content string (e.g. `"$ACCOUNT"`) must be substituted with its resolved runtime value.
3. **High Visibility**: Text must remain readable against the chosen background color with bold font weights.

---

## 2. Configuration Schema (JSON)

```json
{
  "banners": [
    {
      "type": "top_banner",
      "color": "#E65100",
      "textColor": "#FFFFFF",
      "opacity": 0.95,
      "bannerSize": "32px",
      "textSize": "14px",
      "textFont": "monospace",
      "content": "WARNING: $ACCOUNT"
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be `"top_banner"` or `"bottom_banner"`.
- `color` is a hex, rgb, or named CSS color string.
- `opacity` is a number from `0.0` to `1.0` (defaults to `1.0`).
- `content` can be a string template with variables. Older schemas using an object `{"type": "static", "text": "..."}` must also be parsed and normalized transparently.

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui-flags @banners
Feature: Banner Rendering and Interpolation
  As a user
  I want banners to render with high contrast and interpolated variable values
  So that I can see the resolved environment state clearly

  Scenario: Interpolate variable in banner text
    Given variable "$ACCOUNT" equals "Production-Customer-A"
    And a banner configured with template "WARNING: $ACCOUNT" and background "#E65100"
    When the banner renders
    Then the banner element text must be "WARNING: Production-Customer-A"
    And the banner background color must be "#E65100"
```

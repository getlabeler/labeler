# Specification: 04.1 - Banner Indicators

## 1. Functional Requirements
1. **Banner Styling**: Renders horizontal banners docked to the viewport inside the isolated Shadow DOM host (`#__labeler_indicator_host__`) with configurable background color, text color, opacity, height, and typography.
2. **Variable Interpolation**: Any variable token in the content string (e.g. `"$ACCOUNT"`) must be substituted with its resolved runtime value.
3. **High Visibility**: Text must remain readable against the chosen background color with bold font weights.
4. **No Hidden Content**: By default, a top banner shifts the whole host page down by its height so it never covers page content (see `top-banner/spec.md`).
5. **Testability Identifiers**:
   - Top banner element must carry `data-testid="indicator-banner-top"`.
   - Bottom banner element must carry `data-testid="indicator-banner-bottom"`.

---

## 2. Configuration Schema (JSON)

Banners are declared as items within the configuration's `actions` array:

```json
{
  "type": "banner",
  "position": "top",
  "color": "#E65100",
  "textColor": "#FFFFFF",
  "opacity": 0.95,
  "bannerSize": "32px",
  "textSize": "14px",
  "textFont": "monospace",
  "content": "WARNING: $ACCOUNT"
}
```

### JSON Compatibility Contract
- `type` can be `"banner"`, or legacy `"top_banner"` / `"bottom_banner"`.
- `position` must be `"top"` or `"bottom"` (defaults to `"top"`).
- `color` is a hex, rgb, or named CSS color string.
- `opacity` is an optional number from `0.0` to `1.0` (defaults to `1.0`).
- `content` can be a string template with variables. Older schemas using an object `{"type": "static", "text": "..."}` must also be parsed and normalized transparently.

---

## 3. Acceptance Criteria & Validation

```gherkin
@action @banners
Feature: Banner Rendering and Interpolation
  As a user
  I want banners to render with high contrast and interpolated variable values
  So that I can see the resolved environment state clearly

  Scenario: Interpolate variable in banner text
    Given variable "$ACCOUNT" equals "Production-Customer-A"
    And a top banner action configured with template "WARNING: $ACCOUNT" and color "#E65100"
    When the banner renders
    Then the banner element with data-testid "indicator-banner-top" must be visible
    And the banner element text must be "WARNING: Production-Customer-A"
```

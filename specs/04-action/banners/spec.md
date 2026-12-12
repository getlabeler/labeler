# Specification: 04.1 - Banner Indicators

## 1. Functional Requirements
1. **Banner Styling**: Renders horizontal banners docked to the viewport inside the isolated Shadow DOM host (`#__labeler_indicator_host__`) with configurable background color, text color, opacity, height, font family (`textFont`), and font size (`textSize`, default `14` px, rendered directly on the banner).
2. **Variable Interpolation**: Any `{{$VAR}}` token in `text` referencing a declared variable is substituted with its resolved runtime value (`specs/04-action/spec.md` rule 4).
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
  "positionMode": "push-content",
  "color": "#E65100",
  "textColor": "#FFFFFF",
  "opacity": 0.95,
  "height": 32,
  "textSize": 14,
  "textFont": "monospace",
  "text": "WARNING: {{$ACCOUNT}}"
}
```

### JSON Compatibility Contract
- `type` must be `"banner"`.
- `text` is required (non-blank string `/\S/`) and supports `{{$VAR}}` interpolation.
- `position` is optional: `"top"` or `"bottom"` (default `"top"`).
- `positionMode` is optional (`"push-content"` or `"fixed-overlay"`, default `"push-content"`) and is valid only when `position` is `"top"` (or omitted). Setting `positionMode` with `position: "bottom"` is a Layer 2 error.
- `color` (default `"#dc2626"`), `textColor` (default `"#ffffff"`), `textFont` (default `"sans-serif"`): optional CSS strings.
- `opacity`: optional number `0..1` (default `1`).
- `height`: optional number `> 0` (px; omitted = auto).
- `textSize`: optional number `> 0` (px; default `14`).
- Legacy fields (`content`, `font`, `bannerSize`, `pushContent`, object content, `top_banner`/`bottom_banner`) are removed in v1.

---

## 3. Acceptance Criteria & Validation

```gherkin
@action @banners
Feature: Banner Rendering and Interpolation
  As a user
  I want banners to render with high contrast, configured typography, and interpolated variable values
  So that I can see the resolved environment state clearly

  Scenario: Interpolate declared variable in banner text
    Given variable "$ACCOUNT" equals "Production-Customer-A"
    And a top banner action configured with text "WARNING: {{$ACCOUNT}}", color "#E65100", and textSize 16
    When the banner renders
    Then the banner element with data-testid "indicator-banner-top" must be visible
    And the banner element text must be "WARNING: Production-Customer-A"
    And the banner font size must be "16px"
```

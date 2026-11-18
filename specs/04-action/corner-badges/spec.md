# Specification: 04.3 - Corner Badges

## 1. Functional Requirements
1. **Corner Anchoring**: Pins a compact indicator badge to one of four corners: `top-left`, `top-right`, `bottom-left`, or `bottom-right`.
2. **Visual Presentation**: Badges can be rendered as angled ribbons or rounded pill tags.
3. **Variable Support**: Badge text supports variable interpolation (e.g. `"$CLUSTER"`).

---

## 2. Configuration Schema (JSON)

```json
{
  "cornerBadge": {
    "corner": "top-right",
    "text": "STAGING",
    "color": "#F57C00",
    "textColor": "#FFFFFF",
    "style": "pill",
    "opacity": 1.0
  }
}
```

### JSON Compatibility Contract
- `corner` must be one of `"top-left"`, `"top-right"`, `"bottom-left"`, or `"bottom-right"`.
- `text` is required.
- `style` can be `"pill"` or `"ribbon"`; defaults to `"pill"`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui-flags @badges
Feature: Corner Badges
  As a user
  I want compact badges in page corners
  So that I have persistent environment flags that consume minimal screen space

  Scenario Outline: Pinning badges to different corners
    Given a badge configured for corner "<corner>" with text "<text>"
    When the badge is injected
    Then the badge element must be anchored to "<corner>"
    And the badge text must read "<text>"

    Examples:
      | corner        | text      |
      | top-right     | STAGING   |
      | top-left      | UAT       |
      | bottom-right  | SANDBOX   |
      | bottom-left   | LOCALHOST |
```

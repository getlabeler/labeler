# Specification: 04.1.1 - Top Banner Positioning & Layout Shift

## 1. Functional Requirements
1. **Viewport Anchoring**: Top banners dock to the upper edge of the browser viewport and remain fixed during user scroll.
2. **Layout Shift Avoidance**: Supports an optional `pushContent` mode that adjusts top padding on the page body so fixed app headers are not obscured.
3. **Z-Index Layering**: Banners must float above web application elements using maximum z-index priority.

---

## 2. Configuration Schema (JSON)

```json
{
  "type": "top_banner",
  "color": "#D32F2F",
  "content": "PRODUCTION",
  "positionMode": "fixed-overlay",
  "pushContent": false
}
```

### JSON Compatibility Contract
- `positionMode` can be `"fixed-overlay"` or `"push-content"`; defaults to `"fixed-overlay"`.
- `pushContent` defaults to `false`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui-flags @banners @top-banner
Feature: Top Banner Positioning
  As a user
  I want top banners to stay visible at the top of the viewport
  So that I never miss an environment indicator while scrolling

  Scenario: Top banner fixed positioning
    Given a top banner with height "28px"
    When the banner is injected into the page
    Then the banner element must be fixed at the top edge of the viewport
    And the banner must remain visible when scrolling down the page
```

# Specification: 04.1.1 - Top Banner Positioning & Layout Shift

## 1. Functional Requirements
1. **Viewport Anchoring**: Top banners dock to the upper edge of the browser viewport inside the isolated Shadow DOM host (`#__labeler_indicator_host__`) and remain fixed during user scroll.
2. **Layout Shift Avoidance**: Supports an optional `pushContent` mode that adjusts top padding on the page body so fixed app headers are not obscured.
3. **Z-Index Layering**: Banners must float above web application elements using maximum z-index priority (`2147483647`).
4. **Testability Identifier**: Top banner element must carry `data-testid="indicator-banner-top"`.

---

## 2. Configuration Schema (JSON)

Top banners are declared as action items within the configuration's `actions` array:

```json
{
  "type": "banner",
  "position": "top",
  "color": "#D32F2F",
  "content": "PRODUCTION",
  "positionMode": "fixed-overlay",
  "pushContent": false
}
```

### JSON Compatibility Contract
- `type` is `"banner"` (legacy `"top_banner"` is accepted as an alias).
- `position` is `"top"`.
- `positionMode` can be `"fixed-overlay"` or `"push-content"`; defaults to `"fixed-overlay"`.
- `pushContent` defaults to `false`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@action @banners @top-banner
Feature: Top Banner Positioning
  As a user
  I want top banners to stay visible at the top of the viewport
  So that I never miss an environment indicator while scrolling

  Scenario: Top banner fixed positioning in Shadow DOM
    Given a top banner action with height "28px"
    When the banner is injected into the page
    Then the banner element with data-testid "indicator-banner-top" must be fixed at the top edge of the viewport
    And the banner must remain visible when scrolling down the page
```

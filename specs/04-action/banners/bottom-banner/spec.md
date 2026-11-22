# Specification: 04.1.2 - Bottom Banner Positioning

## 1. Functional Requirements
1. **Bottom Docking**: Anchors the banner to the lower edge of the viewport inside the isolated Shadow DOM host (`#__labeler_indicator_host__`), spanning the full screen width.
2. **Safe Insets**: Preserves visibility on displays with bottom gesture bars or system controls.
3. **Scroll Persistence**: The banner remains pinned at the bottom edge during page scrolling.
4. **Testability Identifier**: Bottom banner element must carry `data-testid="indicator-banner-bottom"`.

---

## 2. Configuration Schema (JSON)

Bottom banners are declared as action items within the configuration's `actions` array:

```json
{
  "type": "banner",
  "position": "bottom",
  "color": "#2E7D32",
  "content": "DEVELOPMENT - SANDBOX",
  "bannerSize": "28px",
  "opacity": 1.0
}
```

### JSON Compatibility Contract
- `type` is `"banner"` (legacy `"bottom_banner"` is accepted as an alias).
- `position` is `"bottom"`.
- `content` must be a valid text template.

---

## 3. Acceptance Criteria & Validation

```gherkin
@action @banners @bottom-banner
Feature: Bottom Banner Positioning
  As a user
  I want bottom banners docked to the bottom of the viewport
  So that top navigation menus remain unobstructed

  Scenario: Bottom banner placement in Shadow DOM
    Given a bottom banner action configured with text "DEVELOPMENT - SANDBOX"
    When the banner is rendered
    Then the banner element with data-testid "indicator-banner-bottom" must be fixed along the bottom edge of the viewport
    And the banner must remain docked at the bottom of the viewport during scroll
```

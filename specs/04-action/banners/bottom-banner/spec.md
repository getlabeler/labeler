# Specification: 04.1.2 - Bottom Banner Positioning

## 1. Functional Requirements
1. **Bottom Docking**: Anchors the banner to the lower edge of the viewport inside the isolated Shadow DOM host (`#__labeler_indicator_host__`), spanning the full screen width.
2. **Safe Insets**: Preserves visibility on displays with bottom gesture bars or system controls.
3. **Scroll Persistence**: The banner remains pinned at the bottom edge during page scrolling.
4. **No `positionMode`**: Bottom banners never shift page content. Setting `positionMode` on a banner with `position: "bottom"` is a Layer 2 validation error.
5. **Testability Identifier**: Bottom banner element must carry `data-testid="indicator-banner-bottom"`.

---

## 2. Configuration Schema (JSON)

Bottom banners are declared as action items within the configuration's `actions` array:

```json
{
  "type": "banner",
  "position": "bottom",
  "color": "#2E7D32",
  "text": "DEVELOPMENT - SANDBOX",
  "height": 28,
  "opacity": 1
}
```

### JSON Compatibility Contract
- `type` must be `"banner"`.
- `position` must be `"bottom"`.
- `text` is required (non-blank string `/\S/`) and supports `{{$VAR}}` interpolation.
- `positionMode` must not be set when `position` is `"bottom"` (Layer 2 error).
- Legacy `bottom_banner`, `content`, and `bannerSize` are removed in v1.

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

  Scenario: positionMode on a bottom banner fails Layer 2 validation
    Given a banner action with position "bottom" and positionMode "push-content"
    When Layer 2 semantic validation runs
    Then validation must fail with an error explaining that positionMode is only valid for top banners
```

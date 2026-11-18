# Specification: 04.1.2 - Bottom Banner Positioning

## 1. Functional Requirements
1. **Bottom Docking**: Anchors the banner to the lower edge of the viewport, spanning the full screen width.
2. **Safe Insets**: Preserves visibility on displays with bottom gesture bars or system controls.
3. **Scroll Persistence**: The banner remains pinned at the bottom edge during page scrolling.

---

## 2. Configuration Schema (JSON)

```json
{
  "type": "bottom_banner",
  "color": "#2E7D32",
  "content": "DEVELOPMENT - SANDBOX",
  "bannerSize": "28px",
  "opacity": 1.0
}
```

### JSON Compatibility Contract
- `type` must equal `"bottom_banner"`.
- `content` must be a valid text template.

---

## 3. Acceptance Criteria & Validation

```gherkin
@ui-flags @banners @bottom-banner
Feature: Bottom Banner Positioning
  As a user
  I want bottom banners docked to the bottom of the viewport
  So that top navigation menus remain unobstructed

  Scenario: Bottom banner placement
    Given a bottom banner configured with text "DEVELOPMENT - SANDBOX"
    When the banner is rendered
    Then the banner must be fixed along the bottom edge of the viewport
    And the banner must remain docked at the bottom of the viewport during scroll
```

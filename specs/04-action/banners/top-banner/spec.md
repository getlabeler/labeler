# Specification: 04.1.1 - Top Banner Positioning & Layout Shift

## 1. Functional Requirements
1. **Viewport Anchoring**: Top banners dock to the upper edge of the browser viewport inside the isolated Shadow DOM host (`#__labeler_indicator_host__`) and remain fixed during user scroll.
2. **Page Shift (default)**: When a top banner renders, the whole host page shifts down by the rendered banner height. The banner must never cover page content.
   - In-flow content (the top of the document) starts directly below the banner.
   - Host-page elements that are positioned from the top edge of the viewport (fixed elements, and sticky elements that stick to the page viewport, with a `top` of 0 or more) move down by the same offset. App headers, navigation bars and headers stacked below them keep their layout below the banner.
   - Elements with a negative `top` (off-screen drawers, skip links) do not move. Sticky elements inside a scroll box (for example, sticky table headers) do not move.
   - Elements that the page adds later, or that a class change pins or unpins, are followed.
   - A body that fills the viewport exactly (app-shell layouts) must not grow taller than the viewport because of the shift.
   - In such a body, a direct child with a minimum height equal to the viewport height (for example `min-height: 100vh`) gets its minimum height reduced by the offset, so the shift alone never adds a page scrollbar. Its own inline value is restored on teardown.
   - The page scroll position is not changed by the shift. When the user scrolls to the top of the page, the first line of page content is fully visible below the banner.
   - When two or more top banners are active, they stack below each other. The "push-content" banners stack first. The offset equals their total rendered height. "fixed-overlay" banners stack below them and do not add to the offset. If a banner height changes (for example, text that wraps), the offset updates to match.
3. **Overlay Opt-Out**: A top banner with `positionMode: "fixed-overlay"` floats over the page and does not shift it. This keeps the earlier overlay behavior for users who want it.
4. **Clean Restore**: When the top banner is removed (rule teardown, predicate becomes false, navigation to a non-matching URL, or a change to overlay mode), the page returns to its original layout. Inline styles that the host page set before the shift must be restored exactly. No offset may remain.
5. **Fail Gracefully**: If the page shift cannot be applied to a host page element, the extension logs the problem and still shows the banner. The shift must never break the host page.
6. **Z-Index Layering**: Banners must float above web application elements using maximum z-index priority (`2147483647`).
7. **Testability Identifier**: Top banner element must carry `data-testid="indicator-banner-top"`.

---

## 2. Configuration Schema (JSON)

Top banners are declared as action items within the configuration's `actions` array:

```json
{
  "type": "banner",
  "position": "top",
  "color": "#D32F2F",
  "content": "PRODUCTION",
  "bannerSize": "28px",
  "positionMode": "push-content"
}
```

### JSON Compatibility Contract
- `type` is `"banner"` (legacy `"top_banner"` is accepted as an alias).
- `position` is `"top"`.
- `positionMode` is optional. It can be `"push-content"` or `"fixed-overlay"`, and defaults to `"push-content"`.
- `pushContent` is a deprecated optional boolean alias. It is read only when `positionMode` is absent: `true` maps to `"push-content"` and `false` maps to `"fixed-overlay"`. New configurations must not write it.
- Configurations without either field get the page shift (`"push-content"`).

---

## 3. Acceptance Criteria & Validation

```gherkin
@action @banners @top-banner
Feature: Top Banner Positioning
  As a user
  I want top banners to stay visible at the top of the viewport without covering the site
  So that I never miss an environment indicator and can still use the whole page

  Scenario: Top banner fixed positioning in Shadow DOM
    Given a top banner action with height "28px"
    When the banner is injected into the page
    Then the banner element with data-testid "indicator-banner-top" must be fixed at the top edge of the viewport
    And the banner must remain visible when scrolling down the page

  Scenario: Page content shifts down by default
    Given a top banner action with height "28px" and no positionMode
    And the page is scrolled to the top
    When the banner is injected into the page
    Then the first page content element must start at or below 28px from the top edge of the viewport
    And no page content element may be hidden behind the banner

  Scenario: A full-height app shell gets no scrollbar from the shift
    Given a host page whose only body child has "min-height: 100vh" and whose content is shorter than the viewport
    And a top banner action with height "28px" and no positionMode
    When the banner is injected into the page
    Then the page must not be scrollable
    And when the banner is removed the wrapper's own min-height must be restored

  Scenario: Fixed app header moves below the banner
    Given a host page with a header fixed at the top edge of the viewport
    And a top banner action with height "28px" and no positionMode
    When the banner is injected into the page
    Then the top edge of the fixed header must be at or below the bottom edge of the banner
    And the fixed header must stay below the banner when scrolling down the page

  Scenario: Stacked headers keep their layout
    Given a host page with a header fixed at top "0px" and a second header fixed at top "50px"
    And a top banner action with height "28px" and no positionMode
    When the banner is injected into the page
    Then both headers must move down by 28px

  Scenario: Off-screen and scroll-box elements do not move
    Given a host page with an element fixed at top "-50px"
    And a sticky table header inside a scroll box
    And a top banner action with height "28px" and no positionMode
    When the banner is injected into the page
    Then neither element may move

  Scenario: Only push-content banners shift the page
    Given a "fixed-overlay" top banner with height "20px" and a "push-content" top banner with height "28px"
    When the banners are injected into the page
    Then the "push-content" banner must be at the top edge of the viewport
    And the "fixed-overlay" banner must be directly below it
    And the page must shift down by 28px

  Scenario: Overlay mode does not shift the page
    Given a top banner action with height "28px" and positionMode "fixed-overlay"
    When the banner is injected into the page
    Then the page layout must be the same as before the banner was injected
    And the banner must float over the top of the page

  Scenario: Legacy pushContent flag is honored
    Given a top banner action with pushContent false and no positionMode
    When the banner is injected into the page
    Then the page layout must be the same as before the banner was injected

  Scenario: Page layout restored on teardown
    Given a top banner is rendered in "push-content" mode
    And the host page body had its own inline top padding before the banner rendered
    When the rule becomes inactive
    Then the banner element must be removed from the DOM
    And the page content and fixed header must return to their original positions
    And the body inline top padding must equal its original value
```

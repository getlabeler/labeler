# Task INJ-01: Build Shadow DOM Visual Indicator Renderer

- **Status**: `[READY]`
- **Subsystem**: DOM Injection & Indicators
- **Related Files**:
  - `src/content/renderer.ts`
  - `src/content/styles.css`
  - `src/schema/labeler-rules.ts`

---

## 1. Objective
Build an isolated visual indicator renderer injected into web pages by the content script that displays banners, corner badges, and page borders using an encapsulated **Shadow DOM**.

---

## 2. Context & Motivation
Directly injecting HTML and CSS onto arbitrary third-party websites leads to CSS style collisions (e.g. host site styles altering extension banners or extension styles breaking host site layout). Using a host container with a closed Shadow Root guarantees strict style isolation and high `z-index` layering.

---

## 3. Detailed Requirements

1. **Shadow Root Host Container**:
   - Create a singleton container element `<div id="__labeler_root__">` appended to `document.documentElement` (or `document.body`).
   - Attach a closed Shadow Root: `container.attachShadow({ mode: 'closed' })`.

2. **Banner Implementations (`BannerType`)**:
   - `top_banner`: Fixed bar pinned across the top edge (`top: 0; left: 0; right: 0`), with optional page body margin offset so page content isn't obscured.
   - `bottom_banner`: Fixed bar pinned across the bottom edge (`bottom: 0; left: 0; right: 0`).
   - `corner_banner`: Small badge in the corner (top-right or top-left) angled or pinned.
   - `page_border`: Visual outline framing the viewport (e.g., solid 4px red inset border around the window).

3. **Styling & Customization**:
   - Apply configured properties: `color`, `opacity`, `bannerSize`, `textSize`, and `textFont`.
   - Ensure `pointer-events: none` on unobtrusive indicators (like borders) or dismiss buttons on banners so regular page clicks work uninterrupted.

4. **Lifecycle & Clean Up**:
   - Provide a `clearIndicators()` function to remove existing badges/banners when navigation occurs or rules change.
   - Re-render dynamically when rule configuration changes in storage without requiring full page reload.

---

## 4. Acceptance Criteria
- [ ] Visual indicators render on the target webpage without inheriting host page CSS or leaking styles to the host page.
- [ ] Supports top banners, bottom banners, corner badges, and full-page borders.
- [ ] Indicator content updates or disappears cleanly when rules are toggled in the popup.

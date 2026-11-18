# Task CFG-02: Update Manifest V3 Permissions and Declarations

- **Status**: `[READY]`
- **Subsystem**: Build & Extension Manifest
- **Related Files**:
  - `public/manifest.json`

---

## 1. Objective
Update `public/manifest.json` with the required Manifest V3 permissions, background service worker registration, content script injection definitions, and extension metadata.

---

## 2. Context & Motivation
The current `public/manifest.json` has empty permissions (`"permissions": []`), only specifies `"action": { "default_popup": "index.html" }`, and lacks icons, content scripts, and background worker declarations. Without these, Chrome cannot inject banners or read extension storage.

---

## 3. Detailed Requirements

1. **Service Worker Declaration**:
   - Add `"background": { "service_worker": "background.js", "type": "module" }`.

2. **Content Script Declaration**:
   - Add `"content_scripts"` matching `<all_urls>` with `"js": ["content.js"]` and `"run_at": "document_idle"`.

3. **Required Extension Permissions**:
   - Add `"storage"`: For storing label configurations and user preferences.
   - Add `"activeTab"`: For accessing current tab state.
   - Optional / Host Permissions:
     - Add `"host_permissions": ["<all_urls>"]` (or scoped permissions) to allow script injection and cookie access across domains.
     - Add `"cookies"` permission if cookie-based rules are handled by the background worker.

4. **Icons & UI Branding**:
   - Define icons in `"icons"` (16x16, 48x48, 128x128) using assets in `public/`.

---

## 4. Acceptance Criteria
- [ ] `public/manifest.json` is valid Manifest V3 schema without syntax errors.
- [ ] Chrome successfully loads the manifest without schema warnings in `chrome://extensions`.
- [ ] Storage and content script capabilities are recognized and active upon extension load.

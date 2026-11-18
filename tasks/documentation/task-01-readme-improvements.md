# Task DOC-01: Implement README Improvements & Developer Setup

- **Status**: `[READY]`
- **Subsystem**: Documentation
- **Related Files**:
  - `README.md`
  - `src/schema/labeler-rules.schema.json`

---

## 1. Objective
Update `README.md` to accurately reflect the project's early-stage development status, provide instructions for developer/unpacked installation in Chrome, link to the technical schema, explain the extension's architectural concept, and fix minor formatting inconsistencies.

---

## 2. Context & Motivation
The current README is written as if the extension is already published on the Chrome Web Store. Since the project is in early development, external contributors and testers need clear setup steps for loading unpacked builds in developer mode. Additionally, referencing the formal Zod/JSON schema bridges the gap between conceptual rules and actual code.

---

## 3. Detailed Requirements

1. **Add Project Status Badge / Notice**:
   - Add a prominent callout or badge near the top indicating the project is in **Early Development / Pre-Alpha**.
   - Note that Chrome Web Store distribution is planned for a future milestone.

2. **Add "Developer Installation / Load Unpacked" Section**:
   - Provide step-by-step instructions:
     ```bash
     bun install
     bun run build
     ```
   - Explain how to open `chrome://extensions` in Chromium/Chrome.
   - Instruct turning on "Developer mode" and clicking "Load unpacked" targeting the `build/` folder.
   - Mention `bun run build:watch` for real-time development.

3. **Link to Technical Specifications & Schemas**:
   - Reference the JSON schema in `src/schema/labeler-rules.schema.json` and Zod definition in `src/schema/labeler-rules.ts`.
   - Provide a sample JSON snippet showing an exportable rule structure matching the schema.

4. **Architecture Summary**:
   - Add a brief overview explaining the three main pieces: Popup UI (rule configuration), Content Script (isolated Shadow DOM indicator injection), and Background Worker (storage & cookie handling).

5. **Markdown & Formatting Fixes**:
   - Fix heading hierarchy: Change `# Tech Stack` and `# Get Started` from H1 (`#`) to H2 (`##`).
   - Standardize bullet point casing (e.g., change `tab names` to `Tab names` or `Browser tab titles` under Features).
   - Remove trailing whitespace on line 105 (`add page border `).

---

## 4. Acceptance Criteria
- [ ] `README.md` clearly states the pre-alpha development status.
- [ ] Developers can follow the documented steps to build and load the extension unpacked.
- [ ] Direct links/references to schema files are present.
- [ ] Heading hierarchy is uniform (H1 for title, H2 for main sections, H3 for sub-sections).

# Labeler Extension UI Wireframes

This directory contains interactive, clickable HTML wireframes demonstrating different UX and visual design directions for the **Labeler** browser extension.

---

## Design Options Available

### Option 1: Modern Slate Popup (`index.html`)
- **File**: [`wireframes/index.html`](file:///mnt/c/Users/benja/Documents/development/labeler/labeler/wireframes/index.html)
- **Form Factor**: Chromium Extension Dropdown Popup (400px - 440px) with split testing preview.
- **Visual Style**: Clean modern SaaS theme (Slate / Tailwind Dark, smooth cards, colored stage pills, intuitive icon buttons).

### Option 2: ChainGPT Labs Monospace Chrome Side Panel (`sidepanel-tech.html`)
- **File**: [`wireframes/sidepanel-tech.html`](file:///mnt/c/Users/benja/Documents/development/labeler/labeler/wireframes/sidepanel-tech.html)
- **Form Factor**: **Chrome Native Side Panel Extension** (docked vertically to the right of the browser window, 100vh height).
- **Visual Style**: Inspired by `labs.chaingpt.org`:
  - **Fonts**: Monospace typography (`JetBrains Mono`, `Space Mono`).
  - **Color Palette**: Dark tech greys & carbon (`#09090b`, `#0d0e12`, `#13141a`) paired with electric orange accents (`#ff6600`) and cyan/green status telemetry tags.
  - **Cyber/Dev HUD Components**: Technical section prefixes (`// TRIGGER_STAGE`, `// EXTRACTION(S)`), ASCII prompt search (`> grep`), terminal toggle switches (`[ON | OFF]`), and sharp high-tech cards with glow effects.

### Option 3: The 60–30–10 Proportion Rule (White, Green & Orange) (`sidepanel-60-30-10.html`)
- **File**: [`wireframes/sidepanel-60-30-10.html`](file:///mnt/c/Users/benja/Documents/development/labeler/labeler/wireframes/sidepanel-60-30-10.html)
- **Form Factor**: **Chrome Native Side Panel Extension** with built-in **Light / Dark Mode Toggle** (`☀️ Light` / `🌙 Dark`).
- **Visual Style**: Strict adherence to the **60–30–10 Proportion Rule**:
  - **60% Dominant (Canvas & Backgrounds)**:
    - *Light Mode*: Pure white (`#ffffff`) and soft alabaster surfaces (`#f8fafc`).
    - *Dark Mode*: Deep midnight canvas (`#090d16` / `#0f172a`).
  - **30% Secondary (Green Structural Hierarchy)**:
    - Emerald, forest green, and mint structural cards, section headers, badges, and stage containers (`#059669`, `#10b981`, `#ecfdf5`, `#f0fdf4`).
  - **10% Accent (Electric Orange CTAs)**:
    - High-visibility electric orange (`#ff6600`) reserved exclusively for primary action triggers (e.g. `+ Add`, `Save Configuration`, active toggle knobs, and critical notifications).

### Option 4: Conditional Actions & Predicate Builder Showcase (`sidepanel-predicates.html`)
- **File**: [`wireframes/sidepanel-predicates.html`](file:///mnt/c/Users/benja/Documents/development/labeler/labeler/wireframes/sidepanel-predicates.html)
- **Purpose**: Multi-solution comparative showcase for **Conditional Actions** exploring 3 different UX patterns (Rule Tree, Token Stream, and Formula Bar).

### Option 5: Dedicated Visual Rule Tree UI (`sidepanel-rule-tree-2026-11-21.html`) [SELECTED DESIGN]
- **File**: [`wireframes/sidepanel-rule-tree-2026-11-21.html`](file:///mnt/c/Users/benja/Documents/development/labeler/labeler/wireframes/sidepanel-rule-tree-2026-11-21.html)
- **Design Focus**: Production-ready mockup standardizing on the **Visual Rule Tree** UX pattern:
  - **Clean Stage Headers**: Static cardinality and requirement labels (`1:M`, `0:M`, `Required`, `Optional`) have been removed from the UI for a clean, modern interface.
  - **Contextual Form Validation**: Missing inputs (e.g. empty configuration name or missing domain pattern) are surfaced via dynamic inline validation errors (`border-color: red` and error caption) upon attempting to save, with automatic clearance on input.
  - **Full 4-Stage Pipeline**:
    - **1. Trigger Stage**: Domain exact or regex matching.
    - **2. Extractions Stage**: Extract values from Domain (with subdomain level selector), Path (with segment selector), or Query Parameter keys into user-provided `$VARIABLES`.
    - **3. Transformations Stage**: Transform variables with `to-upper`, `to-lower`, `trim`, `split-on-take-(left-right)`, or user-provided JS.
    - **4. Actions Stage (Visual Rule Tree)**: Define 0 to many visual actions (Banners, Borders, Diagonal Corner Ribbons, Tab Titles) with optional Rule Tree gating (nested groups representing parentheses, `AND`/`OR`/`XOR` operators, `NOT` toggles, and real-time truth evaluation).
  - **Focused Main Screen (`viewList`)**: Starts directly with the search bar, active tab configurations, and stored configurations without introductory sandbox clutter.
  - **Manage Screen Search Bar (`viewManage`)**: Includes a dedicated search input allowing users to filter rules by name or domain pattern while reordering precedence, viewing details, or deleting rules.
  - **Import File Picker (`ioModalOverlay`)**: The import modal provides a native file selector button (`📂 Choose .json File from Computer`) that reads local JSON files directly into the configuration engine, alongside manual pasting.

---

## Distinct "Internal" Demo Site Experience

To clearly differentiate the **host web application** from the **Labeler extension overlays**, the simulated internal site has an authentic enterprise SaaS / Cloud Console identity:
- **Styling**: Sans-serif typography (`Inter` / `Segoe UI`), corporate slate-light background (`#f8fafc`), and deep navy navigation header (`#0f172a`).
- **Internal Elements**:
  - Global resource search bar, region selector (`us-west-2`), notification bell, and user avatar (`dev@acme.corp`).
  - Hierarchical breadcrumbs (`Home / Compute / Kubernetes Clusters / alpha-staging-cluster.us-west`).
  - Cluster KPI metric cards (Active Workloads, CPU Allocation, Memory Usage, Current Tenant).
  - Microservices deployment data table with status badges and timestamps.
- **Visual Contrast**: The injected Labeler indicators (viewport outline perimeter, top/bottom banners, and diagonal corner ribbons) stand out prominently against the light enterprise application, allowing immediate visual recognition of what is being labeled.

---

## Manage Configurations & First-Match-Wins Precedence

In accordance with the updated specification (`specs/01-trigger/spec.md`), when multiple configurations match the current active site, **the first configuration in array order wins and executes**. Subsequent matching configurations are shadowed/ignored.

All wireframes now include a dedicated **Manage Configurations** management center:
- **Navigation**: Click the `⚙️ Manage` button in the header or the `⚙️ Manage Order & Priority` banner on the main list.
- **Drag-and-Drop Reordering**: Grab the `⠿` handle or click `▲` / `▼` to reorder rules. The array order directly determines execution precedence.
- **Live Precedence Feedback**:
  - The highest-ranking matching rule displays a green **`#1 [WINNING ACTIVE MATCH]`** badge.
  - Any subsequent matching rules display an amber **`⚠️ [SHADOWED (1st Wins)]`** badge.
  - Reordering rules instantly updates the browser simulator in real time to reflect the new winning configuration!
- **Rule Lifecycle Controls**:
  - Direct enable/disable switch per configuration.
  - `Edit` button transitions straight into the full multi-stage pipeline editor.
  - `Delete` button prompts for confirmation before removal.
- **Import / Export Center**:
  - Click `⬆ Export JSON` to inspect the raw schema-compliant configuration payload, copy it to the clipboard, or download it as `labeler-configurations.json`.
  - Click `⬇ Import JSON` to paste in custom configurations with built-in schema and JSON syntax validation.

---

## How to Test & Click Through

Open any HTML file directly in Google Chrome or any browser:
- **Option 5 (Dedicated Rule Tree UI — 2026-11-21)**: [`wireframes/sidepanel-rule-tree-2026-11-21.html`](file:///mnt/c/Users/benja/Documents/development/labeler/labeler/wireframes/sidepanel-rule-tree-2026-11-21.html)
- **Option 4 (Comparative Predicates Showcase)**: [`wireframes/sidepanel-predicates.html`](file:///mnt/c/Users/benja/Documents/development/labeler/labeler/wireframes/sidepanel-predicates.html)
- **Option 3 (60-30-10 Light/Dark Side Panel)**: [`wireframes/sidepanel-60-30-10.html`](file:///mnt/c/Users/benja/Documents/development/labeler/labeler/wireframes/sidepanel-60-30-10.html)
- **Option 2 (ChainGPT Monospace Side Panel)**: [`wireframes/sidepanel-tech.html`](file:///mnt/c/Users/benja/Documents/development/labeler/labeler/wireframes/sidepanel-tech.html)
- **Option 1 (Slate Popup)**: [`wireframes/index.html`](file:///mnt/c/Users/benja/Documents/development/labeler/labeler/wireframes/index.html)

Or launch a local HTTP server:
```bash
python3 -m http.server 8080 --directory wireframes
# Visit http://localhost:8080/sidepanel-60-30-10.html
```

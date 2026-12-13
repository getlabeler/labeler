# Labeler Project Glossary

This document defines canonical terms, concepts, UI screen names, pipeline stages, and architectural components used across the **Labeler** codebase, specifications, wireframes, and test suites.

---

## 1. Core Architecture & Pipeline Concepts

### Pipeline Stages
Labeler evaluates and renders ambient environment indicators through a strict sequential 4-stage pipeline:

$$\mathbf{Trigger\ (1:m) \longrightarrow Extract\ (0:m) \longrightarrow Transform\ (0:m) \longrightarrow Action\ (0:m)}$$

* **Configuration (or Rule)**: A complete, self-contained declarative definition containing an identifier (`id`), mandatory user-provided name (`name`), optional `description`, activation status (`enabled`, default `true`), triggers, extractions, transformations, and visual actions.
* **User-Provided Name**: A mandatory, human-readable label string assigned to each configuration by the user (e.g. `"Production Console Guard"`). Enables searching, sorting, and identifying configurations in the UI and version-controlled JSON files.
* **Stage 1: Trigger (`1:m`, Required)**: Gatekeeper condition evaluating the active webpage address. A configuration must define at least one trigger. Multiple triggers evaluate with **OR** logic (if any trigger matches, the configuration executes).
  * **Host Match (`host`)**: Case-insensitive comparison of the page hostname against a pattern string (`pattern`). Supports exact host matching (with `www.` equivalence), `*` wildcard globs (`*.example.com`, `localhost:*`), and optional `includeSubdomains: true` to match both the apex host and all subdomains.
  * **Regex Match (`regex`)**: Evaluates a linear-time (RE2) regular expression against an explicit `target` (`"url"`, `"host"`, or `"path"`, default `"url"`), with optional `caseSensitive` (default `false`).
* **Stage 2: Extract (`0:m`, Optional)**: Extracts dynamic runtime values from the target site into named variables. Each extraction's `targetVariable` must be unique within a configuration.
  * **Target Variable**: A named token referenced with `$` in predicates and `{{$NAME}}` in action text (e.g., `$CLUSTER`, `$ROLE`, `$TENANT`) that stores extracted runtime data. Stored in JSON without `$`.
  * **Sources**: Supported extraction types: `domain` (`tld`, `domain`), `subdomain` (1-based right-to-left `index`), `url` (`href`, `hostname`, `pathname`, `port`, `hash`), `query` (`key`), `cookie`, `local-storage`, `session-storage`, `meta` (`content` of a `<meta>` element in `<head>` matched by `name` or `property`), and `title` (the page's own title, never Labeler's tab label).
  * **Regex Capture (`capture`)**: Optional `{ pattern, group? }` applied uniformly across every extraction type (after `jsonPath` when present) using the RE2 engine.
  * **JSON Path (`jsonPath`)**: Dot/bracket path (e.g., `user.organization.tier`, `roles[0]`) used to traverse serialized JSON objects in `cookie`, `local-storage`, `session-storage`, and `meta` extractions.
  * **Default Value**: Fallback string applied only when an extraction result is `undefined` (never when it is `""`).
  * **Key-Scoped Access**: The extension reads a cookie, web storage value or meta element only for a key that a matching configuration references. It never lists storage keys, builds a map of all cookies or lists all meta elements (`specs/02-extract/spec.md` rule 6).
  * **Watched Key**: A cookie, `local-storage`, `session-storage` or `meta` key that the applied configuration references, or the page title when it has a `title` extraction. The content script checks watched keys for changes (`specs/02-extract/live-values/spec.md`).
  * **Live Value**: A watched cookie, storage or meta value that the page writes or changes after it loads. A change to a live value updates the indicators within about 1 s, without a reload and without replaying pulse or flash.
* **Stage 3: Transform (`0:m`, Optional)**: Mutates, translates, combines, or normalizes extracted variables before visual output.
  * **Transformation Step**: One entry in the flat `transformations` list. Each step has a unique `id`, exactly one `operation`, a `sourceVariable`, and an optional `targetVariable` (omitted means the step changes `sourceVariable` in place). Steps run in array order.
  * **Operations**: `to-upper`, `to-lower`, `capitalize`, `trim`, `split-take`, `slice`, `truncate`, `replace`, `replace-all`, `regex-replace`, `url-decode`, `base64-decode`, `lookup` (dictionary key-value translation), and `coalesce` (first defined — or with `skipEmpty: true`, first non-empty — value across `sourceVariable` and `others`).
* **Stage 4: Action (`0:m`, Optional)**: Produces visual indicators and browser tab modifications. Zero actions are explicitly supported to allow drafting rules and performing maintenance. Each action has an optional `id`, optional `enabled` flag (default `true`), and optional `predicate`.
  * **Action Types**:
    * `page-border`: Continuous colored border framing the entire viewport perimeter with `pointer-events: none` click-through transparency. Supports `width` (px number), `style` (`solid`, `dashed`, `double`), `color`, `opacity`, `pulse`, `pulseDuration`, and `flash`.
    * `banner`: Horizontal status bar docked to the `top` or `bottom` edge of the viewport. A top banner shifts the whole page down by its height by default (`positionMode: "push-content"`); `"fixed-overlay"` floats it over the page instead.
    * `corner-badge`: Compact pill indicator pinned to a viewport corner (`top-left`, `top-right`, `bottom-left`, `bottom-right`). Default background color is `#2e7d32`.
    * `diagonal-banner`: Colored strip with text that crosses one viewport corner at an `angle` (0°–90°, default 45°). `height` is the strip thickness (px number); `distanceFromCorner` is the shortest distance from the corner to the strip's near edge (px number; `0` gives a filled corner triangle). Always an overlay; it never shifts the page.
    * `browser-tab`: Dynamic modification of the browser tab title (`prefix`, `suffix`, or `replace`; default `prefix`), optional tab `color` (favicon and `theme-color`), and optional `groupTab` native tab grouping.
  * **Predicate (Conditional Action)**: Boolean expression gating individual action execution using operators `and`, `or`, `xor`, `not`, and parentheses `(...)` for nested grouping (e.g. `($ROLE == 'admin' and not ($DEBUG == 'true'))`). UI text calls it a **condition**; the JSON field stays `predicate`.
  * **Value State**: Each variable value is one of `value` (a non-empty string), `empty` (`""`) or `missing` (`undefined`). The UI shows a missing value as `missing`, never as `""`.
  * **Action Outcome**: What happens to one action of the applied configuration on a page: `shown`, `skipped-condition`, `skipped-disabled` or `skipped-invalid` (`specs/04-action/predicates/spec.md` rule 9). The UI shows it as `Shows here`, `Hidden here` or `Never shows`.
  * **Deciding Clause**: The one part of a condition that explains its result, for example the first false part of an `and` (`specs/04-action/predicates/spec.md` rule 10).
* **Evaluation Precedence (First-Match-Wins)**: When multiple configurations match the active webpage, the first matching configuration in array order executes. Subsequent matching configurations are skipped.
* **Enabled / Disabled**: The state of a configuration's or action's optional `enabled` flag (default `true`). A disabled configuration (`enabled: false`) never matches any page. A disabled action (`enabled: false`) is skipped at runtime, while its configuration still matches. Avoid "active" for this concept.
* **Match (Configuration Match)**: A configuration matches a page when it is enabled and at least one of its triggers matches the page URL. Predicates and actions play no part in matching; a configuration with zero actions, or with every action gated off by its predicate, still matches.
* **Applied Configuration**: The single configuration that runs on the current page: the first matching configuration in array order. A page has zero or one applied configuration. Avoid "active configuration" for this concept.
* **Shadowed Configuration**: A configuration that matches the current page but comes after the applied configuration in array order, so it does not run. A disabled configuration is never shadowed.
* **Evaluation Order (Configuration Order)**: The position of each configuration in the configurations array, shown to users as `#1`, `#2`, … It decides which matching configuration is applied. Users change it by reordering in the Management View.

---

## 2. User Interface Pages & Screen Names

The extension interface runs inside the Chrome Side Panel and consists of dedicated screens and dialogs:

### 1. Extension Shell & Header (`SidepanelHeader`)
* **Role**: Persistent top chrome hosting the brand title (`🏷️ Labeler`) and primary navigation controls.
* **Controls**:
  * `🏷️ Labeler` brand title button (`data-testid="btn-header-home"`): Switches to the Current Tab View.
  * `⚙ Manage` button (`data-testid="btn-header-manage"`): Switches to the Management View.
  * `+ Add` button (`data-testid="btn-header-add"`): Switches to the Add Configuration View.

### 1a. Current Tab View (`viewCurrentTab`)
* **Alternative Names**: *Primary Page*, *Home*. Avoid "Active View".
* **Test Identifier**: `data-testid="view-current-tab"`
* **Purpose**: The view the side panel opens on. Shows how the stored configurations relate to the page in the active tab.
* **Sections (in order)**:
  * **Applied Configuration** (`data-testid="section-applied"`): The applied configuration for the current page, or an empty state when none applies.
  * **Shadowed Configurations Warning** (`data-testid="section-shadowed"`): Lists shadowed configurations. Present only when at least one exists.
  * **All Configurations** (`data-testid="section-all-configurations"`): Read-only list of every configuration in evaluation order, each with a status: `Applied`, `Shadowed`, `No match` or `Disabled`.

### 2. Management View (`viewManage` / `tab-manage`)
* **Alternative Names**: *Configurations List View*, *Rules Manager Screen*, *Manage Configurations View*.
* **Test Identifier**: `data-testid="view-manage"`
* **Purpose**: Workspace for maintaining configurations: list, add, edit, delete, enable/disable and reorder (evaluation order).
* **Key Components**:
  * **Search Input** (`data-testid="search-input"`): Filter box querying configuration names and domain patterns.
  * **Configurations List** (`data-testid="config-list"`): Scrollable list of configuration cards.
  * **Configuration Card** (`data-testid="config-card-${id}"`): Card presenting the grip, evaluation position, rule name, trigger pattern, action summary, enable toggle and a status pill for the current page (`Applied`, `Shadowed`, `No match`, `Disabled`).
  * **Delete Button** (`data-testid="btn-delete-${id}"`): Immediate deletion trigger that updates persistent storage.
  * **Empty State** (`data-testid="empty-state"`): Prompt displayed when zero configurations exist, featuring an `+ Add Configuration` CTA button (`data-testid="btn-empty-add"`).

### 3. Add Configuration View (`viewAdd` / `view-add-config`)
* **Alternative Names**: *Configuration Builder View*, *New Rule Screen*, *MVD Setup View*.
* **Test Identifier**: `data-testid="view-add-config"`
* **Purpose**: Step-by-step authoring form for creating new configurations.
* **Key Components**:
  * **Name Input** (`data-testid="input-config-name"`): Mandatory name field with inline validation.
  * **Domain Input** (`data-testid="input-config-domain"`): Target domain field with automatic normalization (stripping `http://`, `https://`, and paths while preserving explicit `:port`).
  * **Extractions Summary** (`data-testid="section-extractions-summary"`): Stage 2 status indicator (defaults to `0 Configured`).
  * **Transformations Summary** (`data-testid="section-transformations-summary"`): Stage 3 status indicator (defaults to `0 Configured`).
  * **Action Summary** (`data-testid="section-action-summary"`): Stage 4 action preview displaying the unconditional Red Page Outline box (`data-testid="preview-border"`).
  * **Save Button** (`data-testid="btn-save-config"`): Validates and persists the configuration.
  * **Cancel Button** (`data-testid="btn-cancel"`): Aborts creation and returns to the view that opened the form.

### 4. Edit Configuration View (`viewEdit`)
* **Alternative Names**: *Configuration Editor Screen*, *Rule Details Screen*.
* **Purpose**: Detailed editing screen allowing full customization of triggers, variable extractions, lookup transformations, and multiple actions with their conditions (Condition Workbench, §6).

### 5. Import / Export View (`view-import-export`)
* **Alternative Names**: *Backup & Restore Screen*, *Config Transfer Screen*. Earlier documents call it the *Import / Export Modal* (`ioModal`); it is now a dedicated side panel view, not a pop-up.
* **Opened from**: the header `⋮` menu, item `Import / Export…`.
* **Purpose**: Backup and transfer of configurations (`specs/05-configuration/import-export/spec.md`):
  * **Export Configuration**: Downloads the valid stored configurations as `labeler-config.json`.
  * **Import Configuration**: File picker (`📂 Choose .json file`) that loads into a JSON text box for pasting. v1 supports only the `overwrite` strategy (the import replaces all stored items). `merge-skip` and `merge-replace` are future work.
  * **Replace Confirmation**: The *"Are you sure?"* dialog (`dialog-confirm-import`) that shows before an import replaces existing data.

### 5a. Reorderable List (design-system pattern)
* **Purpose**: The one project-wide pattern for any list whose order matters (configurations, actions; later transformations and extractions).
* **Grip (Drag Handle)**: The only control on a row at rest. Dragging it moves the row; clicking it lifts the row.
* **Lifted Row**: A row picked up for keyboard or click moving. Arrow keys (or its up/down chevrons) move it, Home/End jump to the ends, Enter/Space/click-away drop it, Escape cancels and restores the original order. Only one row is lifted at a time.
* **Drop**: The moment a move is committed. Each list decides what a drop does (configurations save immediately; actions update the unsaved form).

### 5b. Share Dialog and Paste Configuration View (`dialog-share`, `view-paste-config`)
* **Spec**: `specs/05-configuration/share-configuration/spec.md`.
* **Share Dialog**: Opened from a row menu item `Share…` in the Management View or the `Share` button of the applied configuration card. Copies one configuration as a share code or JSON, or downloads it as `labeler-<slug>.json`.
* **Share Code**: One configuration in one line of text: `labeler1:` followed by the base64url form of the deflated configuration file envelope. Not secret; it never holds values read from pages.
* **Paste Configuration View**: Opened from the header `⋮` menu item `Paste shared configuration…`, or by a paste anywhere in the Current Tab View or Management View. Shows a review (where it runs, what it reads, what it shows, the result on this tab), then **adds** the configuration at the end with a new `id`. It never replaces stored items. Avoid "import" for this flow; "import" means the full Import / Export.

### 6. Condition Workbench (`section-action-condition`)
* **Alternative Names**: *Unified Hybrid Workbench* (wireframe name), *Condition Editor*.
* **Spec**: `specs/06-user-interface/condition-workbench/spec.md`.
* **Purpose**: The part of the action editor that decides when an action shows. `Always` or `Only when…`, then one of two modes on the same predicate text:
  * **Visual mode**: rows of variable, test and value (`is`, `is not`, `contains`, `is one of`, `has a value`, `is empty`, `is missing`, …), joined by `all`, `any` or (for two rows) `only one`. No nesting.
  * **Formula mode**: the full predicate language in a text area with syntax colors, error marks, variable buttons and variable suggestions.
* **Result Line**: Shows if the action shows on the current tab (`Shows on this tab`, `Hidden on this tab`, `Never shows`) and the deciding clause.
* **Test Values**: Values the user sets to try a condition (`From tab`, `Text`, `Empty`, `Missing`). Never saved.
* **Tab Context**: The values of the draft configuration's variables on the active tab, sent by its content script (`specs/06-user-interface/tab-context/spec.md`).
* **Replaces**: The *Visual Rule Tree Builder* (`ruleTreeGroup`) of the earlier wireframes, with nested groups. Nested logic is now written in Formula mode.

---

## 3. Injected Overlay & DOM Architecture

* **Host Web Application (or Target Site)**: The underlying third-party web page (e.g. AWS Console, Cloudflare, internal admin dashboard) where content scripts inject indicators.
* **Indicator Host Container (`#__labeler_indicator_host__`)**:
  * Top-level host element (`data-testid="labeler-indicator-root"`) injected into `document.documentElement`.
  * Occupies full viewport dimensions (`position: fixed; width: 100%; height: 100%`) with maximum z-index (`2147483647`).
* **Isolated Shadow DOM (`attachShadow({ mode: "open" })`)**: Encapsulates indicator styles, preventing host application CSS resets or styles from interfering with extension banners, badges, and borders.
* **Click-Through Transparency**: Non-interactive indicators (such as `.labeler-page-border` / `data-testid="indicator-border"`) enforce `pointer-events: none` so user clicks pass unobstructed to underlying web application buttons and inputs.
* **SPA Navigation Observer**: Content script listeners intercepting `popstate`, `pushState`, and `replaceState` to trigger real-time re-evaluation during client-side routing in single-page applications.

---

## 4. Storage & Persistence Contracts

* **Extension Storage (`chrome.storage.local`)**: Non-volatile Chromium storage persisting configurations across browser restarts.
* **Library Storage Key (`"library"`)**: Single source key storing the versioned envelope `{ "schemaVersion": 1, "configurations": [...] }` in `chrome.storage.local` (and in the dev `localStorage` fallback).
* **Validated Copy (`"configurations_validated"`)**: Derived key the background worker writes from `"library"` with Layer 1 validated configurations (`{ "version": 2, "configurations": [...] }`). Content scripts read only this key, so they do not contain the schema library. It is never a source of configurations (`specs/05-configuration/spec.md`, requirement 8).
* **Development Storage Fallback (`localStorage`)**: Browser `window.localStorage` shim using the same `"library"` key and envelope when executing outside the Chromium extension runtime (e.g. Storybook or standalone Vite dev server).
* **Storage Change Event (`chrome.storage.onChanged`)**: Live reactive event triggering instant re-evaluation across content scripts when rules are created, edited, or deleted in the side panel. The background writes a new Validated Copy, and content scripts re-evaluate on its change.

---

## 5. UI Testability Standards

* **Stable Test Identifiers (`data-testid`)**: Explicit HTML attributes placed on all interactive and verified elements to ensure automated test suites (e.g. Playwright) never rely on fragile CSS class names or DOM positions.
* **Shadow DOM Piercing Locators**: CSS selector queries used by automated test runners that transparently traverse open Shadow DOM boundaries (e.g. `page.locator('[data-testid="indicator-border"]')`).

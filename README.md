# Labeler

**Labeler** is a Chromium browser extension (Manifest V3) that helps you quickly identify which **account, environment, or system** you are currently using by overlaying clear, configurable visual indicators directly on web pages and tabs.

It eliminates costly mistakes—such as running dangerous operations in production under the assumption that you are in staging or development—by injecting banners, corner badges, diagonal corner banners, viewport borders, and dynamic tab titles.

---

## High-Level Architecture

Labeler combines a **deterministic 4-step execution pipeline** with a **100% JSON-driven configuration system** designed for team collaboration and Git/GitHub version control:

```mermaid
flowchart TD
    subgraph ExecutionPipeline["1. 4-Step Execution Pipeline"]
        A["1. Trigger (1:m)<br/>Domain / Wildcard / Regex"] -->|Any Match = True| B["2. Extract (0:m)<br/>URL / Cookies / Web Storage"]
        A -->|All False| X["Stop / Teardown"]
        B --> C["3. Transform (0:m)<br/>Lookup / Casing / Format"]
        C --> D["4. Action (0:m)<br/>Banners, Badges, Diagonals, Borders, Tabs"]
    end

    subgraph ConfigLayer["2. JSON-Driven Configuration & Team Sync"]
        JSON["Portable JSON Configs<br/>(Strict Validation)"] <--> Ext["Extension Storage<br/>(chrome.storage.local)"]
        JSON <--> ImpExp["Import / Export Files"]
        JSON <--> GitSync["Git / GitHub Team Sync<br/>(Repo Sync, PRs, Versioning)"]
    end
```

### The 4-Step Pipeline Flow

Each configuration defines a mandatory user-provided name (`name: string`) and rules structured into 4 stages with distinct cardinalities:

| Stage | Cardinality | Required? | Role |
|---|---|---|---|
| **1. Trigger** | **`1:m`** | **Yes** (at least 1) | Evaluates whether the rule applies to the active URL/page. |
| **2. Extract** | **`0:m`** | Optional | Reads dynamic page data (URL, cookies, storage) into variables. |
| **3. Transform** | **`0:m`** | Optional | Transforms/maps extracted variables (lookups, casing, fallbacks). |
| **4. Action** | **`0:m`** | Optional | Applies visible indicators (banners, badges, diagonal banners, borders, tab titles). |

> **Why are Actions `0:m`?** In practice, an active configuration without an action produces no visible effect. However, allowing 0 actions makes the system exceptionally flexible during authoring, drafting, testing, and maintenance (e.g. temporarily disabling actions without deleting the rule).

---

#### 1. Trigger (`1:m`, Required)
The gatekeeper. One or more trigger conditions evaluated against the current page. By default, if **any** trigger matches (`true`), the pipeline proceeds. If all triggers evaluate to `false`, evaluation stops immediately and any active indicators from this rule are cleared:
* Exact domain or hostname matching (e.g., `app.example.com`)
* Wildcard matching (e.g., `*.staging.example.com`)
* Full URL regular expressions (e.g., `^https:\/\/([a-z0-9-]+)\.internal\.net\/.*$`)

> **Precedence Rule (First Match Wins):** If multiple configurations contain triggers that match the current site (e.g., a specific hostname rule and a broad wildcard rule), **the first configuration in the `configurations` array wins**. All subsequent matching configurations are skipped. Users control priority by ordering configurations in the list.

#### 2. Extract (`0:m`, Optional)
Zero or more extractor definitions that extract dynamic values from the browser environment and assign them to user-defined variables (e.g., `$MY_SUBDOMAIN`, `$TENANT_ID`, `$ACCOUNT_ROLE`):
* **URL Components**: Hostname, pathname segments, query parameters, or regex capture groups.
* **Web Storage**: Keys or JSON-path queries inside `localStorage` or `sessionStorage`.
* **Cookies**: One named cookie that the page can read, optionally through a JSON Path and a regex Pattern (for example, an account ID from a URL-encoded JSON identity cookie). `HttpOnly` cookies cannot be read, so the fallback value is used.
* **Meta Elements**: The `content` of one `<meta>` element in the page head, found by its `name` or `property` (for example, GitHub's `<meta name="user-login">` holds the signed-in user even though its user cookie is `HttpOnly`).

#### 3. Transform (`0:m`, Optional)
Zero or more transformation rules applied to extracted variables before actions are executed:
* **Value Mappings / Lookups**: Translate raw technical codes to friendly names (e.g., `"eu-west-1"` &rarr; `"Europe Production"`).
* **String Transformations**: Uppercase, lowercase, capitalize, trim, or regex replacements.
* **Fallback Values**: Deterministic defaults if an extracted value is missing or null.

#### 4. Action (`0:m`, Optional)
Zero or more actions executed using static text or variable interpolation:
* **Browser Tab Renaming**: Prepend, append, or replace tab titles (e.g., `[PROD] Dashboard`).
* **Top & Bottom Banners**: Fixed or floating banners with customizable color, text, font, and opacity.
* **Corner Badges**: Compact visual flags anchored to viewport corners (e.g., `STAGING`).
* **Diagonal Corner Banners**: A colored strip with text across one viewport corner. You can set the corner, angle (0–90°, default 45°), distance from the corner, height, colors, opacity, font, and text size. Out-of-range values are limited or replaced by defaults at render time, and the stored JSON is not changed.
* **Colored Page Borders**: Highlight the entire viewport with a distinct perimeter color (e.g., bright red for production).
* **Conditional Action Predicates**: Actions can define an optional `predicate` supporting `and`, `or`, `xor`, `not`, and parentheses `(...)` to execute conditionally based on runtime variables.
* **Shadow DOM Isolation**: Injected DOM elements reside inside an isolated Shadow Root so host page styles do not interfere with labels.

---

## Example Walkthrough

```text
1. Trigger (1:m):      URL matches regex "^https:\/\/([a-z0-9-]+)\.company\.io\/(.*)$"
                       OR domain matches "internal-preview.company.io"
2. Extract (0:m):      Capture regex group 1 -> assigned to variable $REGION
3. Transform (0:m):    Map $REGION: "eu-west" -> "EUROPE PRODUCTION", "us-east" -> "US PRODUCTION"
                       Default -> "GLOBAL PRODUCTION"
4. Action (0:m):
   - Action 1: Inset 4px red border around viewport
   - Action 2: Mount top banner "CRITICAL: $REGION" with background #D32F2F
   - Action 3: Prepend tab title with "[PROD - $REGION] "
   - Action 4: Diagonal red "PROD" strip across the top-right corner (45°)
```

### Corresponding JSON Configuration

Every configuration contains a mandatory user-provided `name` along with its triggers, extractions, transformations, and actions:

```json
{
  "version": "1.0.0",
  "configurations": [
    {
      "id": "prod-region-guard",
      "name": "Production Region Guard",
      "isActive": true,
      "triggers": [
        {
          "type": "regex",
          "pattern": "^https:\\/\\/([a-z0-9-]+)\\.company\\.io\\/.*"
        },
        {
          "type": "domain",
          "pattern": "internal-preview.company.io"
        }
      ],
      "extractions": [
        {
          "targetVariable": "REGION",
          "source": "url",
          "pattern": "^https:\\/\\/([a-z0-9-]+)\\.company\\.io\\/.*",
          "captureIndex": 1,
          "defaultValue": "global"
        }
      ],
      "transformations": [
        {
          "id": "t1",
          "operation": "lookup",
          "sourceVariable": "REGION",
          "map": {
            "eu-west": "EUROPE PRODUCTION",
            "us-east": "US PRODUCTION"
          },
          "default": "GLOBAL PRODUCTION"
        }
      ],
      "actions": [
        {
          "type": "tab_title",
          "mode": "prefix",
          "text": "[PROD - $REGION] "
        },
        {
          "type": "page_border",
          "width": "4px",
          "color": "#D32F2F"
        },
        {
          "type": "banner",
          "position": "top",
          "color": "#D32F2F",
          "opacity": 1.0,
          "content": "CRITICAL: $REGION",
          "predicate": "($REGION == 'EUROPE PRODUCTION' or not ($REGION == 'UNKNOWN REGION'))"
        },
        {
          "type": "diagonal_banner",
          "corner": "top-right",
          "content": "PROD",
          "color": "#B71C1C",
          "textColor": "#FFFFFF",
          "angle": 45,
          "distanceFromCorner": "48px",
          "height": "32px"
        }
      ]
    }
  ]
}
```

---

## JSON-Driven Configuration & Git/GitHub Team Integration

* **100% JSON-Driven**: All configurations—triggers, extractions, transformations, actions, and settings—are fully serialized as portable, declarative JSON.
* **Draft & Maintenance Flexibility**: With `0:m` extractions, transformations, and actions, users can author rules incrementally, staging triggers first and attaching actions later.
* **"Labels as Code" via Git / GitHub Integration**:
  * **Remote Repository Sync**: Teams subscribe browser extensions directly to a GitHub repository or raw URL (e.g. `https://raw.githubusercontent.com/my-org/infra-labels/main/labeler.json`).
  * **Pull Request Review**: Audit and review rule changes through normal GitHub PR workflows.
  * **Team-Wide Consistency**: Synchronize environment flags across developers, QA, DevOps, and support.

---

## Features

- 🏷 **Visual Environment Awareness**: Prevent environment mix-ups across hundreds of accounts and domains.
- ⚡ **Flexible 4-Step Pipeline**: `Trigger (1:m)` &rarr; `Extract (0:m)` &rarr; `Transform (0:m)` &rarr; `Action (0:m)`.
- 📄 **JSON-Driven Architecture**: Fully declarative, versionable, and portable configuration format.
- 🐙 **Git & GitHub Integration**: Sync rules directly from repositories to standardize environment labels across entire engineering teams.
- 🎨 **Multi-Action Overlays**: Combine banners, badges, diagonal banners, borders, and tab renaming simultaneously.
- 🔒 **Zero Page Interference**: Shadow DOM overlay ensures host website CSS does not corrupt Labeler indicators.
- 🧠 **Intuitive Popup Builder**: Manage, toggle, search, and edit label rules without writing code.

---

## Specifications

Detailed functional specifications and behavior scenarios in Gherkin syntax are organized hierarchically under [`specs/`](./specs):

- [`specs/spec.md`](./specs/spec.md) — Master pipeline architecture, cardinalities, and lifecycle.
- [`specs/01-trigger/`](./specs/01-trigger/) — Trigger evaluations (`1:m` domain, wildcard, regex).
- [`specs/02-extract/`](./specs/02-extract/) — Data extractions (`0:m` URL, cookies, storage).
- [`specs/03-transform/`](./specs/03-transform/) — Transformations (`0:m` lookups, casing, fallbacks).
- [`specs/04-action/`](./specs/04-action/) — Actions (`0:m` banners, badges, diagonal banners, borders, tab titles).
- [`specs/05-configuration/`](./specs/05-configuration/) — JSON schemas, file import/export, and team Git/GitHub repository synchronization.

---

## Tech Stack

| Layer | Tooling |
|---|---|
| **Runtime & Package Manager** | Bun |
| **Framework** | React 19 + TypeScript 5.9 |
| **Bundler** | Vite 7 |
| **Platform** | Chromium Browser Extension (Manifest V3) |
| **Validation** | Zod 4 |
| **UI Component Workbench** | Storybook 8.6 (`@storybook/react-vite`) |
| **Test Runner** | `bun:test` (unit tests) + Gherkin BDD specifications |

---

## Getting Started & Commands

Always use **Bun** for package management and script execution.

### Installation

```bash
bun install
```

### Development & UI Testing

```bash
# Run Vite dev server for popup UI preview in a regular browser window
bun run dev

# Run Storybook component workbench on port 6006
bun run storybook

# Build static Storybook preview/documentation
bun run build-storybook
```

### Running Tests & Linting

```bash
# Run all unit tests (schema validation, storage service, rule evaluation engine)
bun test

# Run code linter
bun run lint
```

### Building the Extension

```bash
# Build complete extension (bundles side panel, content script and background, then writes build/chrome/ and build/firefox/)
bun run build

# Build individual targets if needed:
bun run build:popup    # Popup UI bundle only
bun run build:content  # Standalone content script bundle only
```

### Loading Extension in Chrome / Chromium

1. Run `bun run build` to generate the `build/chrome/` (Chrome, Edge) and `build/firefox/` directories.
2. Open your browser and navigate to `chrome://extensions`.
3. Enable **Developer mode** using the toggle in the top-right corner.
4. Click **Load unpacked** and select the `build/chrome/` folder in this repository.
5. Inspect any webpage or click the extension puzzle piece icon in the browser toolbar to open the Labeler popup.


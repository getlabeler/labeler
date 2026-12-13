# Labeler Specifications Directory

This directory contains functional specifications for the **Labeler** project.

## Pipeline Architecture & Cardinality

The Labeler evaluation and rendering pipeline consists of 4 sequential stages:

$$\mathbf{Trigger\ (1:m) \longrightarrow Extract\ (0:m) \longrightarrow Transform\ (0:m) \longrightarrow Action\ (0:m)}$$

* **`triggers` (1:m, Required)**: A rule must have at least one trigger condition (`host` or `regex`). If multiple triggers are defined, any match triggers the rule.
* **`extractions` (0:m, Optional)**: Zero or more extractors pulling dynamic data into unique named variables (`$VAR`).
* **`transformations` (0:m, Optional)**: Zero or more transformations (casing, trimming, splitting, find/replace, decoding, lookups, coalesce).
* **`actions` (0:m, Optional)**: Zero or more actions (`banner`, `corner-badge`, `diagonal-banner`, `page-border`, `browser-tab`). While an enabled rule normally has actions, allowing 0 actions provides flexibility for drafting, testing, and maintenance.

---

## Specification Standards

1. **No Implementation Code**: Specifications are technology-agnostic. They do not contain TypeScript, JavaScript, or internal helper classes.
2. **JSON Definition & Schema Snippets**: Every specification includes the exact JSON structure and schema fragment governing that feature, guaranteeing backwards compatibility.
3. **Structured Scope**: Every `spec.md` is strictly limited to:
   - **Functional Requirements**: Clear behavioral rules and system constraints.
   - **Configuration Schema (JSON)**: The field definitions, supported values, and compatibility requirements.
   - **Acceptance Criteria & Validation**: Verifiable behavior written in Gherkin syntax (`Given`, `When`, `Then`).

---

## Directory Hierarchy & Structure

```text
specs/
├── spec.md                                      # Master Pipeline Architecture & Cardinalities
├── 01-trigger/                                  # Trigger Stage (1:m)
│   ├── spec.md                                  # Trigger gating & evaluation contract (host, regex)
│   ├── domain-match/                            # Host matching (exact + www. equivalence)
│   │   ├── spec.md                              # Exact host matching
│   │   └── subdomains/                          # Wildcard & includeSubdomains host matching
│   │       └── spec.md
│   └── regex/                                   # Regex URL/host/path pattern matching
│       └── spec.md
├── 02-extract/                                  # Extract Stage (0:m)
│   ├── spec.md                                  # Variable extraction engine & type system
│   ├── domain/                                  # Domain & Subdomain extraction (domain, subdomain)
│   │   └── spec.md
│   ├── url/                                     # URL component extraction (href, hostname, pathname, port, hash)
│   │   ├── spec.md
│   │   ├── query-params/                        # Query string extraction (see query-parameter/)
│   │   │   └── spec.md
│   │   └── regex-capture/                       # Regex capture extraction (capture: { pattern, group })
│   │       └── spec.md
│   ├── path/                                    # URL pathname extraction (type: "url", part: "pathname")
│   │   └── spec.md
│   ├── query-parameter/                         # Query string parameter parsing (type: "query")
│   │   └── spec.md
│   ├── storage/                                 # Web Storage extraction (local-storage, session-storage)
│   │   ├── spec.md                              # LocalStorage and SessionStorage key access
│   │   └── json-path/                           # Nested JSON structure traversal
│   │       └── spec.md
│   ├── cookies/                                 # Cookie value extraction (type: "cookie")
│   │   └── spec.md
│   ├── live-values/                             # Watched cookie/storage/meta keys and the title update indicators live
│   │   └── spec.md
│   ├── meta-tag/                                # <meta> element content (type: "meta", name or property)
│   │   └── spec.md
│   └── title/                                   # The page's own title, never Labeler's tab label (type: "title")
│       └── spec.md
├── 03-transform/                                # Transform Stage (0:m)
│   ├── spec.md                                  # Linear transformation engine & debug preview
│   ├── string-transforms/                       # Casing (to-upper, to-lower, capitalize) & trim
│   │   └── spec.md
│   ├── split-substring/                         # Splitting (split-take) & substring (slice, truncate)
│   │   └── spec.md
│   ├── find-replace/                            # Find & replace (replace, replace-all, regex-replace)
│   │   └── spec.md
│   ├── decoding/                                # Decoders (url-decode, base64-decode)
│   │   └── spec.md
│   ├── lookup-table/                            # Dictionary key-value lookups
│   │   └── spec.md
│   └── fallbacks/                               # Optional semantics (undefined vs empty "") & coalesce
│       └── spec.md
├── 04-action/                                   # Action Stage (0:m)
│   ├── spec.md                                  # Visual indicator actions & isolation
│   ├── banners/                                 # Horizontal page banners
│   │   ├── spec.md                              # General banner styles & variable interpolation
│   │   ├── top-banner/                          # Top viewport banner specification
│   │   │   └── spec.md
│   │   └── bottom-banner/                       # Bottom viewport banner specification
│   │       └── spec.md
│   ├── borders/                                 # Viewport perimeter colored borders
│   │   └── spec.md
│   ├── corner-badges/                           # Viewport corner badge pins
│   │   └── spec.md
│   ├── diagonal-banner/                         # Diagonal strip across a viewport corner (angle, height, distance)
│   │   └── spec.md
│   ├── tab-title/                               # Browser tab renaming & prefixes
│   │   └── spec.md
│   └── predicates/                              # Conditional action logic (and, or, xor, not, parens), outcome & explanation
│       └── spec.md
├── 05-configuration/                            # JSON Configuration & Team Sync
│   ├── spec.md                                  # JSON-driven config architecture & lifecycle
│   ├── json-schema/                             # Master JSON Schema & version migrations
│   │   └── spec.md
│   ├── import-export/                           # JSON export, import (overwrite) & Import / Export View
│   │   └── spec.md
│   ├── share-configuration/                     # Share one configuration (share code, JSON, file) & add a pasted one
│   │   └── spec.md
│   └── git-integration/                         # Team Git sync ("Labels as Code")
│       ├── spec.md                              # Remote repo subscription & polling
│       └── github-sync/                         # GitHub API, Personal Access Tokens, & PRs
│           └── spec.md
└── 06-user-interface/                           # Side Panel UI & Management
    ├── spec.md                                  # Side Panel shell, navigation, default view, & MVD Add flow
    ├── current-tab-view/                        # Primary page: applied, shadowed & all configurations
    │   └── spec.md
    ├── configuration-management/                # Management View: list, edit, delete, enable, search
    │   ├── spec.md
    │   └── reordering/                          # Configuration evaluation order (Reorderable List)
    │       └── spec.md
    ├── multiple-actions/                        # Multiple Actions Configuration & Ordering
    │   └── spec.md
    ├── tab-context/                             # Live variable values of the active tab for the editor
    │   └── spec.md
    ├── condition-workbench/                     # Conditional action editor: Always / Only when, Visual ⇄ Formula, live result
    │   └── spec.md
    ├── variable-syntax-help/                    # Action {{$var}} syntax tooltip & quick-insert chips
    │   └── spec.md
    └── design-system/                           # Shared UI patterns (project style guide)
        ├── reorderable-list/                    # Lift-to-move & drag reorder pattern for ordered lists
        │   └── spec.md
        └── dropdown-menu/                       # One menu style for action menus and select lists
            └── spec.md
```

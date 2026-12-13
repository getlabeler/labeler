# CLAUDE.md

Labeler is a Chromium extension (Manifest V3, React 19 + TypeScript + Vite, Bun) that puts banners, borders, corner badges and tab-title changes on web pages so users can tell which environment, account or system they are in.

**Replies:** Write all replies in ASD-STE100 Simplified Technical English (short sentences, active voice, one instruction per sentence, approved words only).

This file covers only what you need for every task. Everything else is in the documents listed under **Where to look**. Open them when the task calls for them, not up front.

## Commands (Bun only: never npm/yarn, never create lockfiles other than `bun.lock`)

```bash
bun install
bun test                 # unit tests under src/ (bunfig root = src)
bun run lint             # ESLint 9 flat config (has pre-existing errors; don't add new ones)
bun run build            # tsc -b + popup/sidepanel + content + background bundles -> build/chrome/ + build/firefox/
bun run storybook        # component workbench on :6006
bun run test:ui          # Storybook :6006 + mock sites :4100 + Playwright UI :9323, all together
bun run test:e2e         # Playwright against mock sites; requires `bun run build` first
MOCK_BASE_PORT=4200 bun run test:e2e   # isolated ports when running from a worktree
bun run test:e2e:firefox # smoke, host-access and cookie-extraction specs on Firefox (test:install-browsers:firefox once)
bun run test:e2e:edge    # full suite on Edge; skipped when Edge is not installed
bun run test:e2e:all     # every Playwright project
bun run test:e2e:docker  # full regression (Chromium, Edge, Firefox) in Docker; builds inside the image, needs only Docker
```

To try the extension, load `build/chrome/` unpacked at `chrome://extensions` with Developer mode on. Manifests are generated from `manifest/` (shared base + one overlay per browser); never hand-edit a `manifest.json`.

## Mental model

Every **configuration** runs through a 4-stage pipeline:

`Trigger (1:m, OR'd) → Extract (0:m) → Transform (0:m) → Action (0:m, optional predicate)`

- **First match wins.** Only the first matching configuration in array order runs.
- When every trigger fails, the configuration's indicators are torn down.
- Configurations are 100% JSON using the pre-release **v1** schema (`schemaVersion: 1`, strict discriminated unions, no legacy compatibility). Until the initial public release, breaking schema changes are allowed without migrations or legacy fallbacks; backwards compatibility starts at the initial public release.
- Storage uses a single source key, `"library"`, storing `{ schemaVersion: 1, configurations: [...] }` in `chrome.storage.local` (and in the dev `localStorage` fallback).
- Content scripts do not read `"library"`. They read `"configurations_validated"` (`VALIDATED_COPY_VERSION = 2`), a copy the background validates with Layer 1 schemas (`src/services/validated-copy.ts`). Never import `src/schema/configuration.ts`, `src/schema/configuration-file.ts`, `src/schema/parse.ts`, or `src/services/storage.ts` from `src/content/`: that pulls zod into every page. (`src/schema/values.ts` and `src/schema/validate.ts` are Zod-free.)

## Code map

| Area | Path |
|---|---|
| Side panel UI (the main UI; it is a side panel, not a popup) | `src/App.tsx`, `index.html` |
| Components (atoms / molecules / organisms, colocated `*.stories.tsx`) | `src/components/` |
| Pipeline engine (triggers, extractions, transformations, predicates, actions, resolved indicators) | `src/engine/` |
| Content script and Shadow DOM renderer, tab title | `src/content/` |
| Background service worker | `src/background/index.ts` |
| Schema v1: Zod-free `values.ts` & `validate.ts` (Layer 2); Zod `configuration.ts`, `configuration-file.ts`, `parse.ts` (Layer 1) | `src/schema/` |
| Typed storage with a `localStorage` fallback for dev and Storybook | `src/services/storage.ts` |
| E2E tests, mock sites, mock server | `tests/` |

## Non-negotiable rules

1. **Specs first.** Behavior is defined in `specs/**/spec.md` (Gherkin acceptance criteria). Read the relevant spec before you implement or change a feature. If the code, README or AGENT.md disagree with a spec, the spec wins.
2. **Schema first.** A new capability starts with a change in `src/schema/`.
3. **`data-testid` on every interactive or asserted element**, in kebab-case: `btn-*`, `input-*`, `select-*`, `toggle-*-<id>`, `<entity>-row-<id>`, `dialog-*`, `indicator-*`. Specs list the exact IDs, so use those.
4. **Inject into pages only through the Shadow DOM** (the renderer uses `mode: "open"` so Playwright can pierce it). Non-interactive overlays use `pointer-events: none`.
5. **Fail gracefully on the host page.** A bad regex or a missing cookie/storage value gets logged and must never break the site.
6. **Presentational components stay pure.** They take props and callbacks only and never call `chrome.*` or `document.cookie`. Each one gets a CSF3 story (`satisfies Meta<...>`).
7. Use the terminology in `glossary.md`.

## Where to look (progressive disclosure)

Read a document only when the task needs it.

| When you are… | Read |
|---|---|
| Implementing or changing any pipeline behavior | `specs/README.md` (index and spec standards), then the specific `specs/0N-*/…/spec.md` |
| Unsure of overall semantics, cardinality or precedence | `specs/spec.md` |
| Working on triggers | `specs/01-trigger/` |
| Working on extractions (domain/PSL, path, query, cookies, storage) | `specs/02-extract/` |
| Working on transforms (casing, split, replace, decode, lookup, fallbacks) | `specs/03-transform/` |
| Working on actions (banners, borders, badges, tab title, predicates) | `specs/04-action/` |
| Working on JSON schema, import/export or Git/GitHub sync | `specs/05-configuration/` |
| Working on side panel screens, navigation or multiple actions | `specs/06-user-interface/`, `glossary.md` §2, `wireframes/` |
| Naming things, UI screen names, overlay DOM, storage contracts | `glossary.md` |
| Writing stories, test IDs or Playwright tests (full standards and examples) | `AGENT.md` (sections "UI Testability" and "Storybook Standards") |
| Writing or debugging E2E tests | `tests/e2e/fixtures/extension.ts`, `tests/server/mock-server.ts`, `playwright.config.ts` |
| Working in parallel branches or worktrees | `docs/git-worktrees.md` (worktrees go in `../.worktrees/`) |
| Needing product intent or the original design | `design_docs/prd.md`, `design_docs/tdd.md` |
| Needing a user-facing overview and example JSON | `README.md` |

### Known stale docs (check against code and specs)

- In `AGENT.md`, the "Repository Structure", "Core Architecture" and "Immediate Development Milestones" sections are out of date. The content script, background worker, engine and storage already exist, the UI is a **side panel**, and the Shadow DOM is `open`, not `closed`.
- `design_docs/` still describes an earlier popup-based plan.

## Parallel work in worktrees and the test harness

Use git worktrees for parallel or multi-agent work. Don't switch branches in the main checkout. The full guide is in `docs/git-worktrees.md`.

```bash
git worktree add ../.worktrees/<name> -b feat/<name>   # run from the main checkout
cd ../.worktrees/<name> && bun install                  # fast: hardlinks from Bun's cache
bun run build                                           # required: e2e loads THIS worktree's build/chrome/
MOCK_BASE_PORT=4200 bun run test:e2e                    # one base port per worktree
git worktree remove ../.worktrees/<name>                # after the branch is merged
```

- **Ports:** main uses `4100`. Give each worktree its own base port (`4200`, `4300`, …). On the base port, the mock server runs a virtual-host router (`app.`, `spa.`, `state.`, `stress.` and `console.labeler.test:<base>`). The individual sites also run directly on base+1 through base+5 (MPA, SPA, state mutator, CSS stress test, cloud console). The cloud console (`console.labeler.test`) sets an HttpOnly `console-session` cookie and a readable, URL-encoded JSON `console-userInfo` cookie from the server: `?account=<12 digits>&role=user|assumed-role&arn=<raw>&signout=1`.
- **Site fixtures:** realistic copies of surveyed real sites (shapes only, placeholder values) run on base+6 through base+16: `x.`, `gcp.`, `mail.`/`drive.`/`docs.google.`, `dash.`, `github.`, `www.facebook.`, `www.instagram.`, `studio.`, `www.reddit.`, `azure.` and `stripe.labeler.test`. The cloud console also renders the AWS head meta (`/ec2/home`, `/iam/home`, `<region>.console.labeler.test`). Server parts are in `tests/server/site-fixtures.ts`; each `tests/e2e/site-*.spec.ts` runs the site's documented recipe with only the trigger host changed.
- **The harness is self-contained:** Playwright's `webServer` starts the mock server. Each run gets a fresh Chromium profile, and `--host-resolver-rules` maps `*.test`, `*.internal` and `*.local` to 127.0.0.1, so e2e runs need no `/etc/hosts` changes.
- **State mutator seeding:** `state.labeler.test` seeds storage from the URL: `?clear=1&local.<k>=<v>&session.<k>=<v>&cookie.<k>=<v>&delay=<ms>`, plus meta elements: `meta.<name>=<v>` and `metaprop.<p>=<v>` (head), `metanocontent.<name>=1` (head, no `content`) and `bodymeta.<name>=<v>` (body), and the page title: `title=<v>` (`seed-status` shows `pending`/`applied`).
- **Manual inspection:** run `MOCK_BASE_PORT=<base> bun run test:mocks`. Opening `*.labeler.test` in a normal browser needs host entries, which you can set up with `bun run test:setup-hosts`.
- **Browsers:** each browser is a Playwright project (`chromium`, `msedge`, `firefox`) chosen by the `browserTarget` fixture option. Edge loads `build/chrome/`; Firefox loads `build/firefox/` through `playwright-webextext` and resolves test hosts with the `network.dns.localDomains` pref (add new test hosts to `FIREFOX_LOCAL_DOMAINS` in the fixture). Playwright cannot drive `moz-extension://` pages, so specs that run on Firefox use `openExtensionPage` and `seedConfigurations`, which go through the Firefox remote debugging protocol (`tests/e2e/fixtures/firefox-rdp.ts`). The `currentTab` harness runs on Chromium and Edge only.
- **Docker regression:** `bun run test:e2e:docker` builds `tests/docker/Dockerfile` (Playwright image + Edge for Linux + Bun), builds the extension inside it and runs every project. Arguments go to `playwright test` (e.g. `--project=msedge`). Results are copied to `tests/test-results` and `tests/playwright-report`. To run it from two worktrees at the same time, give each its own image tag (`LABELER_E2E_IMAGE=labeler-e2e-<worktree> bun run test:e2e:docker`), so the builds do not replace each other's image. It covers the browsers, not Windows itself (paths, line endings, hosts file).
- **Playwright constraints:** it uses 1 worker, runs in headed/new-headless mode (extensions require it), and needs Chromium, which you install once with `bun run test:install-browsers`.
- **No `git stash`:** do not use `git stash` while other worktrees are active. All worktrees share one stash list, so the changes of parallel sessions can cross. Save work in progress as a WIP commit or with `git diff > file.patch`.

## Workflow

- Commits use Conventional Commits with scopes, e.g. `feat(ui): …`, `fix(triggers): …`, `docs(specs): …`.
- Feature work goes on `feat/<name>` branches and is merged into `main`.
- Before you finish a change, run `bun test`. Also run `bun run build` when bundles or the manifest change, and `bun run test:e2e` for UI, content-script or overlay changes.

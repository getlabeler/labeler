# Review of the Schema v1 Proposal

**Date:** 2026-12-10 · **Reviewed:** `README.md`, `01-target-schema.md`, `02-migration-plan.md` at `08dec21`

## Verdict

The direction is correct. Keep these parts:

- strict discriminated unions on all four stages
- `capture: { pattern, group }` on every extraction type
- `jsonPath` on meta
- no `sync` block in the portable file
- defaults in one Zod-free module
- two validation layers
- the render model moved out of `src/schema/`

The proposal still has gaps. Close them before Step 1. Five of them are **blocking**: the schema shape or the contract changes. The others are smaller.

## Method

Each finding below was checked against the current code. Eleven findings have a test. The test file is at `/tmp/claude-1000/s/780792286133/scratchpad/schema-review.test.ts`. It imports from this worktree. To run it, copy it into `src/` and run `bun test src/<file>`. Result: **13 pass, 0 fail**. Each test asserts the defect, so a pass proves that the defect exists today.

The proposal's own claims were also checked: `{}` passes `extractionSchema` (C1); a legacy `Label` with `name: ""` passes (C2); `pattern` is ignored on `path` (C3, the Stripe draft); and the `content || text` vs `text || content` order differs (`action-draft.ts:138` vs `banner-resolver.ts`). All are **confirmed**.

---

## Blocking

### B1. No fallback between sources. One variable can be written twice, and the last write wins. (Test G1)

Cloudflare needs "sessionStorage `cf_login_email`, else localStorage `_zaraz_email`". The schema allows only one way to write this: two extractions with the same `targetVariable`. The test shows that the found value is **erased** when the second source is missing (`EMAIL` is `undefined`). Azure needs the same pattern ("the tenant from the hash, else a default on other pages").

Layer 2 checks that transformation ids are unique, but not that extraction targets are unique.

**Change:**
- Layer 2 error: each extraction `targetVariable` is unique in the configuration.
- Add a transformation `{ operation: "coalesce", sourceVariable, others: [...], targetVariable, skipEmpty?: boolean }`. It gives the first value that is not missing. Its default is `skipEmpty: false`, so `""` counts as a value (R3, `02-extract` §5).

### B2. Templates are not validated, and they still read page data that no extraction declares. (Tests G2, G3)

- The GitHub draft writes `"text": "WORK · $WHO"`. The schema accepts it, and the badge shows the literal text `WORK · $WHO`. In the proposal, the bare-`$VAR` check is an **optional warning**.
- `{{tenant}}` reads the `tenant` query parameter, and `{{environment}}` reads `?env=`, with no extraction. In the proposal, the removal of these reads is "if you want … verify against tests first".
- Layer 2 checks the variables in predicates. It does not check `{{$NAME}}` in `text`.

**Change:**
- Layer 2 **error**: a `{{…}}` token that is not `{{$NAME}}` with a declared `NAME`.
- Layer 2 **warning (required, not optional)**: a bare `$NAME` that matches a declared variable.
- Step 4 **must** remove the implicit template reads (`{{hostname}}`, `{{path}}`, query names, `{{environment}}`, `{{cookie.x}}`, `{{localStorage.x}}`). Otherwise the strict schema still hides reads of page data.

### B3. The background evaluates `browser-tab` with the URL only. (Tests G4, G4b)

`syncTab` calls `resolveTabActions` with `urlContextFromUrl(url)`, so it has no cookies, storage or meta. The tests show:

- For the tab group title `AWS {{$REGION}}` (REGION from meta), the content script gives `AWS us-east-1`, but the background gives `AWS `.
- A tab action with the predicate `$ROLE == 'admin'` (from a cookie) runs on the page but is skipped in the background. So the title prefix and the tab group disagree.

The proposal keeps `groupTab` and `color` on `browser-tab`, so the schema itself allows this mismatch.

**Change:** choose one rule and put it in the spec:
- (a) The content script sends the resolved tab action (text, color, group) to the background. The background evaluates only when no page data is used. **Recommended.**
- (b) Layer 2 rejects page-data variables in the text or predicate of a `groupTab: true` action.

Also consider splitting `browser-tab` into title, color and group actions, so each effect has its own predicate.

### B4. The stored data has no version marker.

`storage.ts` writes a bare array to `configurations` (and `labeler_rules`). The proposal keeps the key name `configurations` and a bare array. After v1.0, a migration cannot tell a stored v1 array from a v2 array. Also, a developer profile that has old items under the same key gives a list of "invalid" items with no clear reason.

**Change:** store `{ "schemaVersion": 1, "configurations": [...] }` under a **new** key (for example `library`). Leave `configurations` unread, or delete it once. The storage loader then runs the same migration chain as import.

### B5. Rejecting invalid predicates at import contradicts the current specs.

The plan makes import all-or-nothing on Layer 2, and Layer 2 includes predicate syntax and undeclared variables. But:

- `specs/06-user-interface/multiple-actions/spec.md:34` requires that the action card show a predicate error "without the editor open, for example after an import".
- `specs/04-action/predicates/spec.md` rule 9 defines the outcome `skipped-invalid` for exactly this case.

**Change:** decide one of two things:
- (a) Predicate problems are **warnings** on import (the item is stored, and the action shows `Never shows`). This matches the specs, and a synced file with one typo then does not block the whole team's update. **Recommended.**
- (b) Keep them as errors, and update both specs in Step 1.

Either way, write down which Layer 2 checks are errors and which are warnings.

---

## Should fix

### S1. `caseSensitive` on `domain` and `wildcard` triggers can only break matching. (Test G5)

`new URL()` lowercases hostnames. So `{ pattern: "App.Example.com", caseSensitive: true }` never matches `https://App.Example.com/`. Remove `caseSensitive` from both host trigger types. Keep it (or `flags`) on `regex` only.

### S2. Two trigger types do the same thing. This breaks principle 1. (Test G6)

`{ type: "domain", match: "subdomain", pattern: "example.com" }` and `{ type: "wildcard", pattern: "*.example.com", includeApex: true }` give the same result on all 5 hosts tested. Merge them into one host trigger. The `*` glob then does the subdomain-only case, and one flag adds the apex.

**Example:** `{ type: "host", pattern: "*.example.com" }` matches subdomains only. `{ type: "host", pattern: "example.com", includeSubdomains: true }` matches the apex and all subdomains.

### S3. The version check must run before the structural parse. (Test G7)

With `schemaVersion: z.literal(1)` in Layer 1, a version-2 file fails with Zod's generic literal error. The "requires a newer version of Labeler" message in Layer 2 never runs. Read `schemaVersion` first: if it is greater than 1, stop with the upgrade message, else run the migrations, then Layer 1, then Layer 2.

### S4. `z.string().trim().min(1)` breaks two of the proposal's own principles. (Test G8)

- The generated JSON Schema has only `minLength: 1`, so `"   "` passes the published schema but fails Zod. This is not 1:1 (principle 6).
- `.trim()` rewrites the parsed value (`"  Prod  "` becomes `"Prod"`), so a parse changes the stored data (principle 5).

Use `z.string().regex(/\S/)` instead. It goes into the JSON Schema as `pattern` and does not change the value.

### S5. Changes in behavior that the proposal does not mark

| Field | Today | Proposal | Source |
|---|---|---|---|
| `corner-badge` default color | `#2e7d32` (green) | `#dc2626` (red) | `banner-resolver.ts:170` |
| `diagonal-banner.angle` outside 0–90 | stored, clamped at render, warning | invalid (schema bounds) | `diagonal-banner/spec.md:23,108` and its "clamped" scenario |
| tab `mode` default | `replace` | `prefix` (open choice) | `pipeline-evaluator.ts` |

Each one is acceptable before release. Each one needs a spec change in Step 1, and the plan must list them.

### S6. Actions have no stable `id`.

The proposal uses client-only row keys. That is enough for the editor. But the enterprise plan needs a per-action identity for these features:

- readable sync diffs
- rollback
- "mandatory" locks
- outcome reports that survive a reorder

Make `id` optional on actions now. The editor always writes it. Adding a required field later is a breaking change; adding an optional one now costs nothing.

---

## Minor

- **M1.** `metadata.updatedAt` with `z.iso.datetime()` rejects `"2026-12-10"` (test G9). This fails the whole import of a hand-written file. Accept `z.iso.date()` too, or make it a warning.
- **M2.** `{ type: "domain", part: "hostname" }` and `{ type: "url", part: "hostname" }` read the same value. Keep one of them.
- **M3.** README open choice 4: prefer the split `type: "subdomain"` variant. Then the rule is structural and appears in the JSON Schema. It is not hidden in Layer 2.
- **M4.** Opportunity: let `color` fields accept a `{{$VAR}}` template, with a lookup step that maps an environment to a color. This turns "one action per color with a predicate" into one action. The GitHub draft would go from 4 actions to 3. It is additive, so it can also come after v1.0.
- **M5.** The website already serves the current loose schema at `/schemas/v1/config.schema.json`. Finish Step 7 before the website goes live.

## Answers to the README open choices

1. Use `"tab-title"` if B3 splits the tab action. Use `"browser-tab"` if it stays one action.
2. Use `"prefix"`, and record it in S5.
3. Use `"enabled"`.
4. Use a split `subdomain` type (M3).

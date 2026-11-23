# Task ENG-02: Add a `json-path` Transformation Operation

- **Status**: `[BACKLOG]`
- **Subsystem**: Rule Evaluation Engine (Transform stage)
- **Related Files**:
  - `specs/03-transform/` (new sub-spec, e.g. `json-path/spec.md`)
  - `specs/03-transform/spec.md` (operation list and parameter table)
  - `specs/05-configuration/json-schema/spec.md`
  - `src/schema/configuration.ts`
  - `src/engine/` (transform evaluator)

---

## 1. Objective
Add a `json-path` transformation operation that reads one value from JSON text held in a variable. Example: read `env` from a decoded JWT payload.

---

## 2. Context & Motivation
`base64-decode` now accepts base64url, so users can decode a JWT payload in three steps (see `specs/03-transform/decoding/spec.md`). The result is JSON text such as `{"name":"Zoë","env":"qa"}`. No transformation can read one field from that text. Users must show the full JSON or use a fragile `regex-replace`.

Web Storage extraction already has a JSON path feature (`specs/02-extract/storage/json-path/spec.md`). The new operation should use the same path syntax, so users learn one syntax.

---

## 3. Detailed Requirements

1. **Spec first**: Write `specs/03-transform/json-path/spec.md` before you change code. Use the flat step shape: `{ "id", "operation": "json-path", "sourceVariable", "targetVariable"?, "path" }`.
2. **Path syntax**: Reuse the dot-notation syntax of the storage JSON path spec (e.g. `user.organization.tier`). Decide if array indexes (e.g. `roles.0`) are supported, and make both specs agree.
3. **Output types**:
   - A string value is output as written.
   - A number or boolean is output as its JSON text (`42`, `true`).
   - An object or array: decide between JSON text output or clearing the value. Write the decision in the spec.
   - A JSON `null` and a missing path: clear the value (`undefined`), never `""`.
4. **Failure**: Text that is not valid JSON clears the value (`undefined`). It never breaks the host page.
5. **Optional safety**: An `undefined` input gives `undefined`.
6. **Security note**: A JWT signature is not verified. The spec must say that decoded claims are for display only.

---

## 4. Acceptance Criteria
- [ ] `specs/03-transform/json-path/spec.md` exists, with Gherkin scenarios for a string, a number, a nested path, a missing path, `null`, and invalid JSON.
- [ ] A scenario reads `env` from a full JWT in four steps (split, split, decode, json-path).
- [ ] The operation is in the operation list, the parameter table and the JSON Schema spec.
- [ ] The storage JSON path spec and the new spec use the same path syntax.
- [ ] `bun test` passes with unit tests for each scenario.

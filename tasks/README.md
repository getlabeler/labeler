# Project Tasks & Roadmaps

This directory tracks structured implementation tasks for the **Labeler** Chrome extension. Tasks are organized into domain-specific subdirectories corresponding to the core subsystems and milestones.

---

## Directory Overview

| Directory | Scope / Subsystem | Description |
|---|---|---|
| [`documentation/`](./documentation/) | Documentation & Specs | README updates, project status, developer guides, and Technical Design Document (TDD). |
| [`build-and-config/`](./build-and-config/) | Build & Extension Manifest | Vite multi-entry bundling (popup, content script, background worker) and Manifest V3 permissions. |
| [`storage/`](./storage/) | Storage Layer | Typed `chrome.storage.local` / `sync` abstraction with local dev mock fallback. |
| [`rule-engine/`](./rule-engine/) | Rule Evaluation Engine | Logic for evaluating URL components, cookies, and web storage against Zod rule schemas. |
| [`injection-engine/`](./injection-engine/) | DOM Injection & Indicators | Shadow DOM overlay rendering for banners, corner badges, borders, and tab titles. |
| [`popup-ui/`](./popup-ui/) | Extension Popup Interface | React UI for managing labels, building rules, and importing/exporting JSON configs. |

---

## Task Lifecycle & Conventions

- **Status labels**: `[BACKLOG]`, `[READY]`, `[IN PROGRESS]`, `[DONE]`
- Each task includes:
  - **Objective**: Summary of what needs to be accomplished.
  - **Context & Motivation**: Why this task exists and architectural context.
  - **Detailed Requirements**: Bulleted specification.
  - **Files Involved**: Target files to create or modify.
  - **Acceptance Criteria**: Verifiable conditions for completion.

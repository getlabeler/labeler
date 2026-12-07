# Parallel Development with Git Worktrees in Labeler

This document details how to use **Git Worktrees** (`git worktree`) for parallel feature development, multi-agent workflows, and isolated end-to-end testing across the **Labeler** ecosystem.

---

## 1. Why Git Worktrees in this Project?

In a multi-repository project with active UI components and an automated browser test harness, switching branches with `git checkout` / `git switch` causes friction:
1. It overwrites the working tree, requiring stashing uncommitted work.
2. It invalidates Vite build caches and unpacked Chrome extension artifacts in `build/`.
3. It makes running simultaneous test runs across two branches impossible due to filesystem and port locks.

With **Git Worktrees**, a single cloned repository can have **multiple branches checked out simultaneously in separate directories**:
- Branch `main` stays active in `labeler/`.
- Branch `feat/regex-triggers` is checked out in `.worktrees/feat-regex-triggers/`.
- Both branches can be edited, built, and tested at the exact same time.

---

## 2. Collision-Free Architecture for Parallel Runs

Running parallel development across worktrees requires three levels of isolation, all built directly into our toolchain:

| Collision Vector | Problem | Built-in Project Solution |
|---|---|---|
| **Network Ports** | Two worktrees running mock servers will collide on port `4100` (`EADDRINUSE`). | **Configurable `MOCK_BASE_PORT`**: Each worktree can run on an offset base port (e.g. `4100`, `4200`, `4300`). |
| **Browser Contexts** | Multiple Playwright instances sharing user data dirs lock Chromium. | **Unique Temporary Profiles**: `tests/e2e/fixtures/extension.ts` launches Chromium with unique `tmp/user-data-${random}` paths. |
| **Fake Domain Names** | Local testing against `app.labeler.test` across different ports. | **Chromium `--host-resolver-rules`**: Resolves `*.test` to `127.0.0.1` regardless of port, allowing `app.labeler.test:4100` and `app.labeler.test:4200` simultaneously. |
| **Dependencies** | Checking out multiple worktrees could waste disk space and install time. | **Bun Global Cache**: `bun install` inside a new worktree uses hardlinks from `~/.bun/install/cache` (< 1 second install time). |

---

## 3. Directory Conventions

All parallel worktrees should be placed inside a root-level `.worktrees/` directory (which is ignored by `.gitignore` in both the root and `labeler`):

```text
/labeler/ (Meta-Repo Root)
├── .worktrees/                              <-- Ignored directory for parallel worktrees
│   ├── feat-rule-ordering/                  <-- Parallel branch for feature A
│   │   ├── src/
│   │   ├── build/
│   │   └── package.json
│   └── fix-banner-collision/                <-- Parallel branch for bugfix B
│       ├── src/
│       ├── build/
│       └── package.json
├── Makefile                                 <-- Root orchestration
└── labeler/                                 <-- Primary working tree (main branch)
```

---

## 4. Step-by-Step Workflow

### Step 1: Create a New Parallel Worktree
From inside the `labeler/` directory, create a new branch and attach it to a worktree:

```bash
cd labeler

# Create a new branch 'feat/smart-extract' in a parallel worktree
git worktree add ../.worktrees/feat-smart-extract -b feat/smart-extract
```

### Step 2: Initialize the Worktree
Navigate to the new worktree and link dependencies (near-instantaneous with Bun):

```bash
cd ../.worktrees/feat-smart-extract
bun install
```

### Step 3: Build and Test in Parallel (Port Offsets)
Each parallel worktree should use a distinct base port. Choose a port offset (e.g. `4200`, `4300`, `4400`):

```bash
# Build the unpacked extension inside this worktree
bun run build

# Run automated Playwright E2E tests on port 4200 (isolated from main on 4100)
MOCK_BASE_PORT=4200 bun run test:e2e
```

> [!TIP]
> If you are running the mock server standalone for manual browser inspection:
> ```bash
> MOCK_BASE_PORT=4200 bun run test:mocks
> ```
> Sites will be available at:
> - Router: `http://app.labeler.test:4200`
> - Direct MPA: `http://localhost:4201`
> - Direct SPA: `http://localhost:4202`
> - Direct Mutator: `http://localhost:4203`
> - Direct CSS Lab: `http://localhost:4204`
> - Direct Cloud Console: `http://localhost:4205` (router host `console.labeler.test`)

### Step 4: Committing Changes
Commit code directly inside the worktree:
```bash
git add .
git commit -m "feat(extract): implement smart extractor parsing"
git push -u origin feat/smart-extract
```

### Step 5: Clean Up When Work is Merged
Once the pull request is merged, prune and remove the worktree:

```bash
cd ../../labeler

# Remove the worktree folder and git reference
git worktree remove ../.worktrees/feat-smart-extract

# Delete the local feature branch (if desired)
git branch -d feat/smart-extract
```

---

## 5. Quick Worktree Reference Commands

```bash
# List all active worktrees
git worktree list

# Inspect lock status or prune deleted worktree metadata
git worktree prune

# Lock a worktree to prevent accidental pruning
git worktree lock ../.worktrees/<name> --reason "Active long-term task"
```

# Building Labeler from source

These steps rebuild the store packages from this source code. The Firefox package they produce is byte-identical to the one uploaded to Firefox Add-ons (AMO).

## Requirements

- **OS:** Ubuntu 24.04 LTS. The release build and the reproducibility check both use it.
- **Bun 1.4.5**, exactly. This is the version pinned in `package.json` (`"packageManager": "bun@1.4.5"`). Packaging stops with an error on any other version, because another version can bundle different bytes.
- **Bun is required.** `npm install` and `npm run build` are not supported.
- **Node.js is not needed.** The build runs TypeScript (`tsc`) and Vite under Bun (`bun --bun`). If Node.js is installed, the build does not use it, whatever its version.

## Steps

1. Install the tools that the Bun installer needs:

   ```bash
   sudo apt-get update && sudo apt-get install -y curl unzip
   ```

2. Install Bun 1.4.5 and put it on `PATH`:

   ```bash
   curl -fsSL https://bun.sh/install | bash -s "bun-v1.4.5"
   export PATH="$HOME/.bun/bin:$PATH"
   bun --version   # prints 1.4.5
   ```

3. Unzip the source package into an empty folder and go into it:

   ```bash
   mkdir labeler && cd labeler
   unzip -q ../labeler-source-0.1.0.zip
   ```

4. Install the dependencies at the exact versions in `bun.lock`:

   ```bash
   bun install --frozen-lockfile
   ```

5. Build and package:

   ```bash
   bun run package
   ```

   This builds the extension and zips it. Unzipped source is not a git checkout, so the command prints a warning that it did not write the source zip. That warning is expected.

## Output

| File | Store |
|---|---|
| `build/labeler-firefox-0.1.0.zip` | Firefox Add-ons |
| `build/labeler-chrome-0.1.0.zip` | Chrome Web Store and Microsoft Edge Add-ons |

The unpacked builds are in `build/firefox/` and `build/chrome/`.

To compare the rebuilt package with the uploaded one:

```bash
sha256sum build/labeler-firefox-0.1.0.zip
```

The hash matches the uploaded file. The zips are deterministic: files are sorted, and every entry gets the same timestamp, permissions and compression level.

## Network access

`bun install` downloads the packages listed in `bun.lock` from the npm registry. Nothing else uses the network: `bun run package` makes no network requests.

## Unit tests

```bash
bun test
```

## What the build does

`bun run package` runs these steps:

1. `scripts/release-checks.ts` stops the build if the Bun version, `NODE_ENV` or this file does not match `package.json`. `NODE_ENV` must be unset or `production`.
2. `tsc -b` type-checks the code. It writes no build output, only its cache in `node_modules/.tmp/`.
3. Three Vite builds bundle and minify the side panel (`index.html`), the content script (`vite.content.config.ts`) and the background script (`vite.background.config.ts`).
4. `scripts/build-targets.ts` writes a manifest for each browser from `manifest/base.json` and `manifest/<browser>.json`, and copies `LICENSE`, `NOTICE` and `THIRD_PARTY_NOTICES.md` into each build. It records the Bun version in `build/build-info.json`.
5. `scripts/package.ts` zips each build.

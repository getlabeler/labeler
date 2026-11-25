# Manifests

`bun run build` generates one `manifest.json` per browser from these files:

- `base.json`: keys every browser shares.
- `chrome.json`: Chrome and Edge overlay (output: `build/chrome/`).
- `firefox.json`: Firefox overlay (output: `build/firefox/`).

Merge rules (`src/build/manifest.ts`): objects merge key by key, arrays and scalars replace the base value, and `null` removes a key. Do not keep a hand-written `manifest.json` anywhere else.

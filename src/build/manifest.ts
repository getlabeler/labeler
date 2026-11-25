/**
 * Per-browser manifest generation.
 *
 * `manifest/base.json` holds the keys every browser shares. Each browser has an overlay
 * (`manifest/<browser>.json`) that is merged on top:
 * - objects merge key by key,
 * - arrays and scalars replace the base value,
 * - `null` removes the key.
 */
export type ManifestJson = Record<string, unknown>;

export const BROWSER_TARGETS = ['chrome', 'firefox'] as const;
export type BrowserTarget = (typeof BROWSER_TARGETS)[number];

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function mergeManifest(base: ManifestJson, overlay: ManifestJson): ManifestJson {
  const result: ManifestJson = structuredClone(base);
  for (const [key, value] of Object.entries(overlay)) {
    if (value === null) {
      delete result[key];
    } else if (isPlainObject(value) && isPlainObject(result[key])) {
      result[key] = mergeManifest(result[key] as ManifestJson, value);
    } else {
      result[key] = structuredClone(value);
    }
  }
  return result;
}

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

/**
 * Chrome, Edge and Firefox accept 1 to 4 dot-separated integers from 0 to 65535, with no
 * leading zeros. Semver extras such as `-beta.1` or `+build` are rejected by the stores.
 */
const STORE_VERSION = /^(0|[1-9]\d{0,4})(\.(0|[1-9]\d{0,4})){0,3}$/;

export function assertStoreVersion(version: unknown): asserts version is string {
  const valid =
    typeof version === 'string' && STORE_VERSION.test(version) && version.split('.').every((part) => Number(part) <= 65535);
  if (!valid) {
    throw new Error(
      `Invalid extension version ${JSON.stringify(version)} in package.json: use 1 to 4 dot-separated integers from 0 to 65535 (e.g. 1.2.3).`
    );
  }
}

/**
 * Builds one browser's manifest. `version` comes from package.json, the single source of the
 * version: the base and the overlays must not set it.
 */
export function buildManifest(base: ManifestJson, overlay: ManifestJson, version: unknown): ManifestJson {
  for (const [source, json] of [['manifest/base.json', base], ['the browser overlay', overlay]] as const) {
    if ('version' in json) {
      throw new Error(`Remove "version" from ${source}: the build takes the version from package.json.`);
    }
  }
  assertStoreVersion(version);
  const { manifest_version, name, ...rest } = mergeManifest(base, overlay);
  return { manifest_version, name, version, ...rest };
}

import { newConfigurationId, type Configuration } from "../schema/configuration";
import {
  parseStoredLibrary,
  rawItemId,
  type RejectedConfiguration,
  type StoredLibraryEntry,
} from "../schema/parse";
import { LIBRARY_KEY, SCHEMA_VERSION } from "../schema/values";
import { isExtensionContextInvalidated } from "./context-invalidation";

export { LIBRARY_KEY };
export type { RejectedConfiguration };

/**
 * Thrown when a read-modify-write encounters a newer or damaged `library` envelope in storage,
 * preventing the write from silently erasing unrecognized or future-version data.
 */
export class LibraryVersionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LibraryVersionError";
  }
}

function isChromeStorageAvailable(): boolean {
  if (
    typeof chrome === "undefined" ||
    chrome.storage === undefined ||
    chrome.storage.local === undefined
  ) {
    return false;
  }
  // An invalidated extension context (empty chrome.runtime.id) still counts as chrome storage.
  // The calls below then fail and are caught. Falling back to localStorage here would read and
  // write the host page's own storage from the content script.
  return true;
}

function getFallbackStorage(): Storage | null {
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  if (typeof localStorage !== "undefined") {
    return localStorage;
  }
  return null;
}

function warnRejected(source: string, rejected: RejectedConfiguration[]): void {
  for (const r of rejected) {
    console.warn(
      `[Labeler] Skipped invalid configuration from ${source} (index ${r.index}, id ${r.id ?? "<none>"}): ${r.error}`
    );
  }
}

/**
 * Reads the raw `"library"` document from `chrome.storage.local` (or `localStorage` fallback).
 */
async function readRawLibrary(): Promise<unknown> {
  if (isChromeStorageAvailable()) {
    try {
      const data = (await chrome.storage.local.get(LIBRARY_KEY)) as Record<string, unknown>;
      return data[LIBRARY_KEY];
    } catch (err) {
      if (isExtensionContextInvalidated(err)) {
        return undefined;
      }
      throw err;
    }
  }
  const fallback = getFallbackStorage();
  if (fallback) {
    const rawStr = fallback.getItem(LIBRARY_KEY);
    if (!rawStr) return undefined;
    return JSON.parse(rawStr);
  }
  return undefined;
}

/**
 * Counts the raw stored items for a raw library value. When the stored library has a
 * version/envelope error (e.g. a newer schemaVersion or damaged payload), returns the
 * length of `raw.configurations` if it is an array, or 1 if unrecognized, so import
 * overwrite still prompts confirmation rather than silently skipping the dialog.
 */
function rawStoredItemCount(raw: unknown): number {
  if (raw === undefined || raw === null) return 0;
  const parsed = parseStoredLibrary(raw);
  if (!parsed.versionError) return parsed.items.length;
  console.warn(`[Labeler] Stored "${LIBRARY_KEY}" payload has an incompatible envelope: ${parsed.versionError}`);
  if (raw && typeof raw === "object" && !Array.isArray(raw) && "configurations" in raw) {
    const configs = (raw as { configurations: unknown }).configurations;
    if (Array.isArray(configs)) return configs.length;
  }
  return 1;
}

/**
 * Like `getConfigurations`, but a storage read error throws instead of returning `[]`.
 * The background's validated-copy publisher uses it: on an error it must keep the last
 * good copy, not publish an empty one to every tab.
 *
 * Uses version gate + Layer 1 structural validation only (per item), never Layer 2, so
 * future stricter Layer 2 checks never drop stored configurations.
 */
export async function readConfigurationsOrThrow(): Promise<Configuration[]> {
  const parsed = parseStoredLibrary(await readRawLibrary());
  if (parsed.versionError) {
    console.warn(`[Labeler] Ignoring invalid "${LIBRARY_KEY}" storage payload: ${parsed.versionError}`);
    return [];
  }
  warnRejected("storage", parsed.rejected);
  return parsed.configs;
}

/**
 * The current library state read from storage: valid configurations plus any
 * incompatible/damaged envelope error that blocks writes.
 */
export interface LibraryState {
  configs: Configuration[];
  error: string | null;
}

/**
 * Reads the library state from storage, returning both valid configurations and any
 * envelope/version error (such as a newer `schemaVersion` or extra top-level keys) so
 * the side panel can warn the user instead of silently showing an empty list.
 */
export async function getLibraryState(): Promise<LibraryState> {
  try {
    const parsed = parseStoredLibrary(await readRawLibrary());
    if (parsed.versionError) {
      console.warn(`[Labeler] Ignoring invalid "${LIBRARY_KEY}" storage payload: ${parsed.versionError}`);
      return { configs: [], error: parsed.versionError };
    }
    warnRejected("storage", parsed.rejected);
    return { configs: parsed.configs, error: null };
  } catch (err) {
    if (isExtensionContextInvalidated(err)) {
      return { configs: [], error: null };
    }
    console.warn("[Labeler] Failed to read configurations from storage:", err);
    const reason = err instanceof Error ? err.message : String(err);
    return { configs: [], error: `Could not read stored configurations: ${reason}` };
  }
}

/**
 * Reads all valid configurations from `chrome.storage.local` (or `localStorage` in dev/Storybook)
 * under the single `"library"` key (`{ schemaVersion: 1, configurations }`).
 * Invalid items are excluded and logged; storage is not modified.
 */
export async function getConfigurations(): Promise<Configuration[]> {
  return (await getLibraryState()).configs;
}

/**
 * Counts the raw stored items, valid and invalid. The import confirmation uses it,
 * because an import replaces invalid items too. An unreadable payload counts as 0;
 * a newer or damaged library envelope reports its configurations length (or 1) so
 * import confirmation is never silently skipped.
 */
export async function getStoredItemCount(): Promise<number> {
  try {
    return rawStoredItemCount(await readRawLibrary());
  } catch (err) {
    if (!isExtensionContextInvalidated(err)) {
      console.warn("[Labeler] Failed to read configurations from storage:", err);
    }
    return 0;
  }
}

/**
 * Reads stored items for a read-modify-write in a single Layer 1 pass.
 * Refuses to overwrite a newer or damaged library envelope by throwing `LibraryVersionError`.
 * Invalid items stay in the list so the write keeps them untouched.
 */
async function readEntriesForWrite(): Promise<StoredLibraryEntry[]> {
  let raw: unknown;
  try {
    raw = await readRawLibrary();
  } catch (err) {
    if (!isExtensionContextInvalidated(err)) {
      console.warn("[Labeler] Failed to read configurations from storage:", err);
    }
    return [];
  }
  const parsed = parseStoredLibrary(raw);
  if (parsed.versionError) {
    throw new LibraryVersionError(parsed.versionError);
  }
  return parsed.entries;
}

function entriesToItems(entries: StoredLibraryEntry[]): unknown[] {
  return entries.map((e) => e.config ?? e.raw);
}

/**
 * Serializes all storage mutations in this JS context. Each mutation reads,
 * modifies and writes the whole library document, so overlapping calls would otherwise
 * lose updates. A failed mutation does not block the queue.
 */
let mutationQueue: Promise<void> = Promise.resolve();

function enqueueMutation<T>(task: () => Promise<T>): Promise<T> {
  const result = mutationQueue.then(task);
  mutationQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

async function writeItems(items: unknown[]): Promise<void> {
  const payload = { schemaVersion: SCHEMA_VERSION, configurations: items };
  if (isChromeStorageAvailable()) {
    try {
      await chrome.storage.local.set({ [LIBRARY_KEY]: payload });
    } catch (err) {
      if (!isExtensionContextInvalidated(err)) {
        throw err;
      }
    }
  } else {
    const fallback = getFallbackStorage();
    if (fallback) {
      fallback.setItem(LIBRARY_KEY, JSON.stringify(payload));
    }
  }
}

/**
 * Persists the complete list of configurations to the `"library"` key.
 */
export async function saveConfigurations(configs: Configuration[]): Promise<void> {
  await enqueueMutation(() => writeItems(configs));
}

/** The stored items changed between the import confirmation and the write. */
export class StoredItemsChangedError extends Error {
  readonly actualCount: number;
  readonly expectedCount: number;

  constructor(actualCount: number, expectedCount: number) {
    super(
      `storage now holds ${actualCount} item${actualCount === 1 ? "" : "s"}, not ${expectedCount}. Check the counts and import again.`
    );
    this.name = "StoredItemsChangedError";
    this.actualCount = actualCount;
    this.expectedCount = expectedCount;
  }
}

/**
 * Replaces every stored item, valid and invalid, with `configs` in one write to `"library"`
 * (import `overwrite`, specs/05-configuration/import-export/spec.md §1.4).
 * When `expectedItemCount` is set, the write happens only if storage still holds that
 * many raw items; otherwise it throws StoredItemsChangedError and changes nothing.
 */
export async function replaceConfigurations(configs: Configuration[], expectedItemCount?: number): Promise<void> {
  await enqueueMutation(async () => {
    if (expectedItemCount !== undefined) {
      const actual = rawStoredItemCount(await readRawLibrary());
      if (actual !== expectedItemCount) throw new StoredItemsChangedError(actual, expectedItemCount);
    }
    await writeItems(configs);
  });
}

/**
 * Saves a new evaluation order in one write to `"library"`
 * (specs/06-user-interface/configuration-management/reordering/spec.md §1.3).
 * Only array positions change: no order field is added. Stored items that are
 * not in `ids` (including invalid stored items) keep their relative order after
 * the ordered ones.
 */
export async function reorderConfigurations(ids: readonly string[]): Promise<void> {
  await enqueueMutation(async () => {
    const entries = await readEntriesForWrite();
    const keyed = entries.map((entry, index) => ({
      id: (entry.config ? entry.config.id : rawItemId(entry.raw)) ?? `\u0000unkeyed-${index}`,
      entry,
    }));
    await writeItems(entriesToItems(orderByIds(keyed, ids).map((k) => k.entry)));
  });
}

/**
 * Sorts items into the order of `ids`. Items whose id is not listed keep their
 * relative order after the listed ones. Pure; items are not changed.
 */
export function orderByIds<T extends { id: string }>(items: readonly T[], ids: readonly string[]): T[] {
  const rank = new Map(ids.map((id, index) => [id, index]));
  return items
    .map((item, index) => ({ item, rank: rank.get(item.id) ?? ids.length + index }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item);
}

/** Adds a new configuration to storage. */
export async function addConfiguration(config: Configuration): Promise<void> {
  await enqueueMutation(async () => {
    const entries = await readEntriesForWrite();
    await writeItems([...entriesToItems(entries), config]);
  });
}

/**
 * Adds a pasted configuration at the end of the evaluation order with a new id, made the
 * same way as Clone (specs/05-configuration/share-configuration/spec.md rule 13). One write
 * to `"library"`; every other stored item, invalid items included, stays unchanged.
 * Returns the saved configuration and its 1-based position after the write.
 */
export async function appendSharedConfiguration(
  config: Configuration,
  enabled: boolean
): Promise<{ configuration: Configuration; position: number }> {
  return enqueueMutation(async () => {
    const entries = await readEntriesForWrite();
    const configuration: Configuration = { ...config, id: newConfigurationId(), enabled };
    const items = [...entriesToItems(entries), configuration];
    await writeItems(items);
    return { configuration, position: items.length };
  });
}

/** Deletes a configuration by ID. */
export async function deleteConfiguration(id: string): Promise<void> {
  await enqueueMutation(async () => {
    const entries = await readEntriesForWrite();
    await writeItems(entriesToItems(entries.filter((e) => (e.config ? e.config.id : rawItemId(e.raw)) !== id)));
  });
}

/** Updates an existing configuration by ID. */
export async function updateConfiguration(
  id: string,
  updates: Partial<Configuration>
): Promise<Configuration | null> {
  return enqueueMutation(async () => {
    const entries = await readEntriesForWrite();
    let updatedConfig: Configuration | null = null;
    for (const entry of entries) {
      if (entry.config?.id !== id) continue;
      updatedConfig = { ...entry.config, ...updates };
      entry.config = updatedConfig;
    }
    if (updatedConfig) {
      await writeItems(entriesToItems(entries));
    }
    return updatedConfig;
  });
}

/** Clones an existing configuration, creating a new unique ID with "(copy)" appended. */
export async function cloneConfiguration(id: string): Promise<Configuration | null> {
  return enqueueMutation(async () => {
    const entries = await readEntriesForWrite();
    const source = entries.find((e) => e.config?.id === id)?.config;
    if (!source) return null;

    const clone: Configuration = {
      ...source,
      id: newConfigurationId(),
      name: `${source.name} (copy)`,
    };

    await writeItems([...entriesToItems(entries), clone]);
    return clone;
  });
}

/** Subscribes to `"library"` storage change events, delivering both valid configs and any envelope error. */
export function onLibraryStateChange(callback: (state: LibraryState) => void): () => void {
  if (isChromeStorageAvailable()) {
    let readSequence = 0;
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (isExtensionContextInvalidated()) {
        return;
      }
      if (areaName === "local" && LIBRARY_KEY in changes) {
        // Re-read storage so the side panel and the background's validated copy always agree,
        // including after `storage.local.clear()`.
        const read = ++readSequence;
        void getLibraryState().then((state) => {
          // Only the newest read reports: an older one finishing later has older data.
          if (read === readSequence && !isExtensionContextInvalidated()) callback(state);
        });
      }
    };
    try {
      chrome.storage.onChanged.addListener(listener);
      return () => {
        try {
          chrome.storage.onChanged.removeListener(listener);
        } catch {
          // ignore context invalidation
        }
      };
    } catch {
      // Context invalidated: never subscribe to the host page's storage events instead.
      return () => {};
    }
  }

  // Fallback for window storage event (cross-tab/window in dev/Storybook)
  if (typeof window !== "undefined") {
    const storageListener = (e: StorageEvent) => {
      if (e.key !== LIBRARY_KEY) return;
      if (!e.newValue) {
        callback({ configs: [], error: null });
        return;
      }
      try {
        const parsed = parseStoredLibrary(JSON.parse(e.newValue));
        if (parsed.versionError) {
          console.warn(`[Labeler] Ignoring invalid "${LIBRARY_KEY}" storage change: ${parsed.versionError}`);
          callback({ configs: [], error: parsed.versionError });
          return;
        }
        warnRejected("storage change", parsed.rejected);
        callback({ configs: parsed.configs, error: null });
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        callback({ configs: [], error: `Could not read stored configurations: ${reason}` });
      }
    };
    window.addEventListener("storage", storageListener);
    return () => window.removeEventListener("storage", storageListener);
  }

  return () => {};
}

/** Subscribes to `"library"` storage change events. */
export function onStorageChange(callback: (configs: Configuration[]) => void): () => void {
  return onLibraryStateChange((state) => callback(state.configs));
}

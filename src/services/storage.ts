import { newConfigurationId, type Configuration } from "../schema/configuration";
import {
  parseConfigurationItem,
  parseStoredLibrary,
  type RejectedConfiguration,
} from "../schema/parse";
import { LIBRARY_KEY, SCHEMA_VERSION } from "../schema/values";
import { isExtensionContextInvalidated } from "./context-invalidation";

export { LIBRARY_KEY };
export type { RejectedConfiguration };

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

function rawItemId(item: unknown): string | undefined {
  if (item && typeof item === "object" && "id" in item) {
    const id = (item as { id: unknown }).id;
    if (typeof id === "string") return id;
  }
  return undefined;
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
 * Reads the raw stored items without filtering out invalid entries.
 * Invalid items are kept so that writes preserve them untouched in storage.
 */
async function readStoredItems(): Promise<unknown[]> {
  const parsed = parseStoredLibrary(await readRawLibrary());
  if (parsed.versionError) {
    console.warn(`[Labeler] Ignoring invalid "${LIBRARY_KEY}" storage payload: ${parsed.versionError}`);
    return [];
  }
  return parsed.items;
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
 * Reads all valid configurations from `chrome.storage.local` (or `localStorage` in dev/Storybook)
 * under the single `"library"` key (`{ schemaVersion: 1, configurations }`).
 * Invalid items are excluded and logged; storage is not modified.
 */
export async function getConfigurations(): Promise<Configuration[]> {
  try {
    return await readConfigurationsOrThrow();
  } catch (err) {
    if (!isExtensionContextInvalidated(err)) {
      console.warn("[Labeler] Failed to read configurations from storage:", err);
    }
  }
  return [];
}

/**
 * Counts the raw stored items, valid and invalid. The import confirmation uses it,
 * because an import replaces invalid items too. An unreadable payload counts as 0.
 */
export async function getStoredItemCount(): Promise<number> {
  try {
    return (await readStoredItems()).length;
  } catch (err) {
    if (!isExtensionContextInvalidated(err)) {
      console.warn("[Labeler] Failed to read configurations from storage:", err);
    }
    return 0;
  }
}

/** A stored item: the Layer 1 validated configuration, or null when the raw item is invalid. */
interface StoredEntry {
  raw: unknown;
  config: Configuration | null;
}

/**
 * Reads stored items for a read-modify-write. Mirrors `getConfigurations`: an unreadable
 * payload counts as empty. Invalid items stay in the list so the write keeps them.
 */
async function readEntriesForWrite(): Promise<StoredEntry[]> {
  let items: unknown[] = [];
  try {
    items = await readStoredItems();
  } catch (err) {
    if (!isExtensionContextInvalidated(err)) {
      console.warn("[Labeler] Failed to read configurations from storage:", err);
    }
  }
  return items.map((raw) => {
    const result = parseConfigurationItem(raw);
    return { raw, config: result.ok ? result.config : null };
  });
}

function entriesToItems(entries: StoredEntry[]): unknown[] {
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
      const actual = (await readStoredItems()).length;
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

/** Subscribes to `"library"` storage change events. */
export function onStorageChange(callback: (configs: Configuration[]) => void): () => void {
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
        void getConfigurations().then((configs) => {
          // Only the newest read reports: an older one finishing later has older data.
          if (read === readSequence && !isExtensionContextInvalidated()) callback(configs);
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
        callback([]);
        return;
      }
      try {
        const parsed = parseStoredLibrary(JSON.parse(e.newValue));
        if (parsed.versionError) {
          console.warn(`[Labeler] Ignoring invalid "${LIBRARY_KEY}" storage change: ${parsed.versionError}`);
          callback([]);
          return;
        }
        warnRejected("storage change", parsed.rejected);
        callback(parsed.configs);
      } catch {
        // ignore parsing error
      }
    };
    window.addEventListener("storage", storageListener);
    return () => window.removeEventListener("storage", storageListener);
  }

  return () => {};
}

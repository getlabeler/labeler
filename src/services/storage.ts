import { labelSchema, type Label } from "../schema/labeler-rules";
import { configurationSchema, newConfigurationId, type Configuration } from "../schema/configuration";
import { isExtensionContextInvalidated } from "./context-invalidation";

const CONFIGURATIONS_KEY = "configurations";
const STORAGE_KEY = "labeler_rules";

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

/**
 * An item that failed validation and was excluded from the result.
 * `index` is the item's position in the source array.
 */
export interface RejectedConfiguration {
  index: number;
  id?: string;
  error: string;
}

export interface ImportResult {
  success: boolean;
  count: number;
  rejected: RejectedConfiguration[];
  error?: string;
}

type ParseResult = { ok: true; config: Configuration } | { ok: false; error: string };

function formatIssues(issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>): string {
  return issues
    .map((issue) => {
      const path = issue.path.map(String).join(".");
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join("; ");
}

/**
 * Validates one raw item against the configuration schema, then the legacy Label schema.
 * Items that match neither are rejected. Legacy aliases (enabled, match, content, labels,
 * rules/uiLabels) are accepted through the schemas themselves.
 */
function parseConfigItem(item: unknown): ParseResult {
  const confResult = configurationSchema.safeParse(item);
  if (confResult.success) {
    return { ok: true, config: confResult.data as Configuration };
  }
  const labelResult = labelSchema.safeParse(item);
  if (labelResult.success) {
    return { ok: true, config: labelResult.data as unknown as Configuration };
  }
  return { ok: false, error: formatIssues(confResult.error.issues) };
}

function rawItemId(item: unknown): string | undefined {
  if (item && typeof item === "object" && "id" in item) {
    const id = (item as { id: unknown }).id;
    if (typeof id === "string") return id;
  }
  return undefined;
}

export function validateItems(items: unknown[]): { configs: Configuration[]; rejected: RejectedConfiguration[] } {
  const configs: Configuration[] = [];
  const rejected: RejectedConfiguration[] = [];
  items.forEach((item, index) => {
    const result = parseConfigItem(item);
    if (result.ok) {
      configs.push(result.config);
    } else {
      rejected.push({ index, id: rawItemId(item), error: result.error });
    }
  });
  return { configs, rejected };
}

function warnRejected(source: string, rejected: RejectedConfiguration[]): void {
  for (const r of rejected) {
    console.warn(
      `[Labeler] Skipped invalid configuration from ${source} (index ${r.index}, id ${r.id ?? "<none>"}): ${r.error}`
    );
  }
}

/**
 * Finds the configuration array in a stored, imported or changed payload: the
 * payload itself, or its `configurations` key, or its legacy `labels` key.
 * When both keys are present, `configurations` wins. Returns null when there
 * is no array.
 */
export function findItems(raw: unknown): unknown[] | null {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const items = obj.configurations || obj.labels;
  return Array.isArray(items) ? items : null;
}

/** Like findItems, but an empty array when there is no array. */
function extractItems(raw: unknown): unknown[] {
  return findItems(raw) ?? [];
}

/**
 * Reads the raw stored items without validation. Invalid items are kept so that
 * writes can preserve them untouched in storage.
 */
async function readStoredItems(): Promise<unknown[]> {
  if (isChromeStorageAvailable()) {
    try {
      const data = (await chrome.storage.local.get([CONFIGURATIONS_KEY, STORAGE_KEY])) as Record<string, unknown>;
      return extractItems(data[CONFIGURATIONS_KEY] || data[STORAGE_KEY]);
    } catch (err) {
      if (isExtensionContextInvalidated(err)) {
        return [];
      }
      throw err;
    }
  }
  const fallback = getFallbackStorage();
  if (fallback) {
    const rawStr = fallback.getItem(CONFIGURATIONS_KEY) || fallback.getItem(STORAGE_KEY);
    if (!rawStr) return [];
    return extractItems(JSON.parse(rawStr));
  }
  return [];
}

/**
 * Like getConfigurations, but a storage read error throws instead of returning [].
 * The background's validated-copy publisher uses it: on an error it must keep the last
 * good copy, not publish an empty one to every tab.
 */
export async function readConfigurationsOrThrow(): Promise<Configuration[]> {
  const { configs, rejected } = validateItems(await readStoredItems());
  warnRejected("storage", rejected);
  return configs;
}

/**
 * Reads all configurations from chrome.storage.local (or localStorage in dev/test).
 * Supports both "configurations" and legacy "labeler_rules" storage keys.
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

/** A stored item: the validated configuration, or null when the raw item is invalid. */
interface StoredEntry {
  raw: unknown;
  config: Configuration | null;
}

/**
 * Reads stored items for a read-modify-write. Mirrors getConfigurations: an unreadable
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
    const result = parseConfigItem(raw);
    return { raw, config: result.ok ? result.config : null };
  });
}

function entriesToItems(entries: StoredEntry[]): unknown[] {
  return entries.map((e) => e.config ?? e.raw);
}

/**
 * Serializes all storage mutations in this JS context. Each mutation reads,
 * modifies and writes the whole array, so overlapping calls would otherwise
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
  if (isChromeStorageAvailable()) {
    try {
      await chrome.storage.local.set({
        [CONFIGURATIONS_KEY]: items,
        [STORAGE_KEY]: items,
      });
    } catch (err) {
      if (!isExtensionContextInvalidated(err)) {
        throw err;
      }
    }
  } else {
    const fallback = getFallbackStorage();
    if (fallback) {
      fallback.setItem(CONFIGURATIONS_KEY, JSON.stringify(items));
      fallback.setItem(STORAGE_KEY, JSON.stringify(items));
    }
  }
}

/**
 * Persists the complete list of configurations to storage.
 * Saves to both "configurations" and "labeler_rules" to guarantee cross-compatibility.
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
 * Replaces every stored item, valid and invalid, with `configs` in one write to both
 * keys (import `overwrite`, specs/05-configuration/import-export/spec.md §1.4).
 * When `expectedItemCount` is set, the write happens only if storage still holds that
 * many raw items; otherwise it throws StoredItemsChangedError and changes nothing.
 * The check and the write run in the mutation queue, so no other write in this
 * context can come between them.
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
 * Saves a new evaluation order in one write to both storage keys
 * (specs/06-user-interface/configuration-management/reordering/spec.md §1.3).
 * Only array positions change: no order field is added. Stored items that are
 * not in `ids` (including invalid stored items) keep their relative order after
 * the ordered ones. Runs in the mutation queue, so it reads the latest stored list.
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

/**
 * Adds a new configuration to storage.
 */
export async function addConfiguration(config: Configuration): Promise<void> {
  await enqueueMutation(async () => {
    const entries = await readEntriesForWrite();
    await writeItems([...entriesToItems(entries), config]);
  });
}

/**
 * Adds a pasted configuration at the end of the evaluation order with a new id, made the
 * same way as Clone (specs/05-configuration/share-configuration/spec.md rule 13). One write
 * to both keys; every other stored item, invalid items included, stays unchanged.
 * Returns the saved configuration and its 1-based position after the write.
 */
export async function appendSharedConfiguration(
  config: Configuration,
  isActive: boolean
): Promise<{ configuration: Configuration; position: number }> {
  return enqueueMutation(async () => {
    const entries = await readEntriesForWrite();
    // The legacy `enabled` flag is removed, so the chosen `isActive` alone decides.
    const configuration: Configuration = { ...config, id: newConfigurationId(), isActive };
    delete configuration.enabled;
    const items = [...entriesToItems(entries), configuration];
    await writeItems(items);
    return { configuration, position: items.length };
  });
}

/**
 * Deletes a configuration by ID.
 */
export async function deleteConfiguration(id: string): Promise<void> {
  await enqueueMutation(async () => {
    const entries = await readEntriesForWrite();
    await writeItems(entriesToItems(entries.filter((e) => (e.config ? e.config.id : rawItemId(e.raw)) !== id)));
  });
}

/**
 * Updates an existing configuration by ID.
 */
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

/**
 * Clones an existing configuration, creating a new unique ID with "(copy)" appended.
 */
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

// =======================================================================
// Backward-compatibility aliases for Label-based tests and consumers
// =======================================================================

export async function getLabels(): Promise<Label[]> {
  const configs = await getConfigurations();
  return configs as unknown as Label[];
}

export async function saveLabels(labels: Label[]): Promise<void> {
  await saveConfigurations(labels as unknown as Configuration[]);
}

export async function addLabel(label: Label): Promise<void> {
  await addConfiguration(label as unknown as Configuration);
}

export async function updateLabel(id: string, updates: Partial<Label>): Promise<void> {
  await updateConfiguration(id, updates as unknown as Partial<Configuration>);
}

export async function deleteLabel(id: string): Promise<void> {
  await deleteConfiguration(id);
}

/**
 * Exports current configuration as a formatted JSON string.
 */
export async function exportConfig(): Promise<string> {
  const configs = await getConfigurations();
  const configObj = {
    version: "1.0.0",
    configurations: configs,
    labels: configs, // dual key support
  };
  return JSON.stringify(configObj, null, 2);
}

/**
 * Imports a JSON configuration string with validation.
 * Invalid items are skipped and listed in `rejected`; valid items are imported.
 * If the payload has items but none are valid, storage is not changed and
 * `success` is false.
 */
export async function importConfig(
  jsonString: string,
  mergeStrategy: "merge" | "replace" = "merge"
): Promise<ImportResult> {
  let items: unknown[];
  try {
    const collection = findItems(JSON.parse(jsonString));
    if (!collection) {
      return {
        success: false,
        count: 0,
        rejected: [],
        error: "No configurations array found (expected \"configurations\" or \"labels\")",
      };
    }
    items = collection;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid JSON format";
    return { success: false, count: 0, rejected: [], error: message };
  }

  const { configs: validConfigs, rejected } = validateItems(items);
  warnRejected("import", rejected);

  if (items.length > 0 && validConfigs.length === 0) {
    return {
      success: false,
      count: 0,
      rejected,
      error: `No valid configurations to import (${rejected.length} rejected)`,
    };
  }

  try {
    if (mergeStrategy === "replace") {
      await enqueueMutation(() => writeItems(validConfigs));
      return { success: true, count: validConfigs.length, rejected };
    }

    await enqueueMutation(async () => {
      const entries = await readEntriesForWrite();
      const existingIds = new Set(entries.map((e) => e.config?.id ?? rawItemId(e.raw)));
      const merged = entriesToItems(entries);

      for (const item of validConfigs) {
        if (existingIds.has(item.id)) {
          merged.push({ ...item, id: newConfigurationId() });
        } else {
          merged.push(item);
        }
      }

      await writeItems(merged);
    });
    return { success: true, count: validConfigs.length, rejected };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save configurations";
    return { success: false, count: 0, rejected, error: message };
  }
}

/**
 * Subscribes to storage change events.
 */
export function onStorageChange(
  callback: (configs: Configuration[]) => void
): () => void {
  if (isChromeStorageAvailable()) {
    let readSequence = 0;
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (isExtensionContextInvalidated()) {
        return;
      }
      if (areaName === "local" && (CONFIGURATIONS_KEY in changes || STORAGE_KEY in changes)) {
        // Read both keys again, exactly as the background's validated copy does
        // (src/background/validated-copy-publisher.ts). The change payload alone misses a
        // removal (storage.local.clear()), a legacy { labels } object and the rule that
        // `configurations` wins over `labeler_rules`; the side panel and the page would disagree.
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

  // Fallback for window storage event (cross-tab/window)
  if (typeof window !== "undefined") {
    const storageListener = (e: StorageEvent) => {
      if ((e.key === CONFIGURATIONS_KEY || e.key === STORAGE_KEY) && e.newValue) {
        try {
          const items = findItems(JSON.parse(e.newValue));
          if (items) {
            const { configs, rejected } = validateItems(items);
            warnRejected("storage change", rejected);
            callback(configs);
          }
        } catch {
          // ignore parsing error
        }
      }
    };
    window.addEventListener("storage", storageListener);
    return () => window.removeEventListener("storage", storageListener);
  }

  return () => {};
}

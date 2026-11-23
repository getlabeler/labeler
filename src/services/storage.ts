import { labelSchema, type Label } from "../schema/labeler-rules";
import { configurationSchema, type Configuration } from "../schema/configuration";

const CONFIGURATIONS_KEY = "configurations";
const STORAGE_KEY = "labeler_rules";

function isChromeStorageAvailable(): boolean {
  return (
    typeof chrome !== "undefined" &&
    chrome.storage !== undefined &&
    chrome.storage.local !== undefined
  );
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
 * Normalizes any raw item into a valid Configuration or Label.
 */
function parseConfigItem(item: unknown): Configuration | null {
  const confResult = configurationSchema.safeParse(item);
  if (confResult.success) {
    return confResult.data as Configuration;
  }
  const labelResult = labelSchema.safeParse(item);
  if (labelResult.success) {
    return labelResult.data as unknown as Configuration;
  }
  // If item is an object with id and name, keep it as Configuration
  if (item && typeof item === "object" && "id" in item && "name" in item) {
    return item as Configuration;
  }
  return null;
}

/**
 * Reads all configurations from chrome.storage.local (or localStorage in dev/test).
 * Supports both "configurations" and legacy "labeler_rules" storage keys.
 */
export async function getConfigurations(): Promise<Configuration[]> {
  try {
    if (isChromeStorageAvailable()) {
      const data = (await chrome.storage.local.get([CONFIGURATIONS_KEY, STORAGE_KEY])) as Record<string, unknown>;
      const raw = data[CONFIGURATIONS_KEY] || data[STORAGE_KEY];
      if (!raw) return [];
      const items = Array.isArray(raw) ? raw : ((raw as Record<string, unknown>).labels || (raw as Record<string, unknown>).configurations || []);
      if (!Array.isArray(items)) return [];
      return items.map(parseConfigItem).filter((c): c is Configuration => c !== null);
    }

    const fallback = getFallbackStorage();
    if (fallback) {
      const rawStr = fallback.getItem(CONFIGURATIONS_KEY) || fallback.getItem(STORAGE_KEY);
      if (!rawStr) return [];
      const parsed = JSON.parse(rawStr);
      const items = Array.isArray(parsed) ? parsed : (parsed.labels || parsed.configurations || []);
      if (!Array.isArray(items)) return [];
      return items.map(parseConfigItem).filter((c): c is Configuration => c !== null);
    }
  } catch (err) {
    console.warn("[Labeler] Failed to read configurations from storage:", err);
  }
  return [];
}

/**
 * Persists the complete list of configurations to storage.
 * Saves to both "configurations" and "labeler_rules" to guarantee cross-compatibility.
 */
export async function saveConfigurations(configs: Configuration[]): Promise<void> {
  if (isChromeStorageAvailable()) {
    await chrome.storage.local.set({
      [CONFIGURATIONS_KEY]: configs,
      [STORAGE_KEY]: configs,
    });
  } else {
    const fallback = getFallbackStorage();
    if (fallback) {
      fallback.setItem(CONFIGURATIONS_KEY, JSON.stringify(configs));
      fallback.setItem(STORAGE_KEY, JSON.stringify(configs));
    }
  }
}

/**
 * Saves a new evaluation order in one write to both storage keys
 * (specs/06-user-interface/configuration-management/reordering/spec.md §1.3).
 * Only array positions change: no order field is added. Stored configurations
 * that are not in `ids` keep their relative order after the ordered ones.
 */
export async function reorderConfigurations(ids: readonly string[]): Promise<void> {
  await saveConfigurations(orderByIds(await getConfigurations(), ids));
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
  const existing = await getConfigurations();
  await saveConfigurations([...existing, config]);
}

/**
 * Deletes a configuration by ID.
 */
export async function deleteConfiguration(id: string): Promise<void> {
  const existing = await getConfigurations();
  await saveConfigurations(existing.filter((c) => c.id !== id));
}

/**
 * Updates an existing configuration by ID.
 */
export async function updateConfiguration(
  id: string,
  updates: Partial<Configuration>
): Promise<Configuration | null> {
  const existing = await getConfigurations();
  let updatedConfig: Configuration | null = null;
  const updatedList = existing.map((c) => {
    if (c.id !== id) return c;
    updatedConfig = { ...c, ...updates };
    return updatedConfig;
  });
  if (updatedConfig) {
    await saveConfigurations(updatedList);
  }
  return updatedConfig;
}

/**
 * Clones an existing configuration, creating a new unique ID with "(copy)" appended.
 */
export async function cloneConfiguration(id: string): Promise<Configuration | null> {
  const existing = await getConfigurations();
  const source = existing.find((c) => c.id === id);
  if (!source) return null;

  const clone: Configuration = {
    ...source,
    id: `config-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    name: `${source.name} (copy)`,
  };

  await saveConfigurations([...existing, clone]);
  return clone;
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
  const existing = await getConfigurations();
  const updated = existing.map((item) => {
    if (item.id !== id) return item;
    return { ...item, ...updates };
  });
  await saveConfigurations(updated);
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
 */
export async function importConfig(
  jsonString: string,
  mergeStrategy: "merge" | "replace" = "merge"
): Promise<{ success: boolean; count: number; error?: string }> {
  try {
    const raw = JSON.parse(jsonString);
    const items = raw.configurations || raw.labels || (Array.isArray(raw) ? raw : []);
    const validConfigs = items
      .map(parseConfigItem)
      .filter((c: Configuration | null): c is Configuration => c !== null);

    if (mergeStrategy === "replace") {
      await saveConfigurations(validConfigs);
      return { success: true, count: validConfigs.length };
    }

    const current = await getConfigurations();
    const existingIds = new Set(current.map((c) => c.id));
    const merged = [...current];

    for (const item of validConfigs) {
      if (existingIds.has(item.id)) {
        merged.push({ ...item, id: crypto.randomUUID ? crypto.randomUUID() : `item-${Date.now()}` });
      } else {
        merged.push(item);
      }
    }

    await saveConfigurations(merged);
    return { success: true, count: validConfigs.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid JSON format";
    return { success: false, count: 0, error: message };
  }
}

/**
 * Subscribes to storage change events.
 */
export function onStorageChange(
  callback: (configs: Configuration[]) => void
): () => void {
  if (isChromeStorageAvailable()) {
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName === "local" && (changes[CONFIGURATIONS_KEY] || changes[STORAGE_KEY])) {
        const change = changes[CONFIGURATIONS_KEY] || changes[STORAGE_KEY];
        const newValues = change?.newValue;
        if (Array.isArray(newValues)) {
          const valid = newValues
            .map(parseConfigItem)
            .filter((c): c is Configuration => c !== null);
          callback(valid);
        }
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }

  // Fallback for window storage event (cross-tab/window)
  if (typeof window !== "undefined") {
    const storageListener = (e: StorageEvent) => {
      if ((e.key === CONFIGURATIONS_KEY || e.key === STORAGE_KEY) && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          const items = Array.isArray(parsed) ? parsed : (parsed.configurations || parsed.labels || []);
          if (Array.isArray(items)) {
            const valid = items
              .map(parseConfigItem)
              .filter((c): c is Configuration => c !== null);
            callback(valid);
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

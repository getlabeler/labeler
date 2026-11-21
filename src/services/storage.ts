import { labelSchema, labelerRulesSchema, type Label } from "../schema/labeler-rules";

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
 * Reads all configured labels from chrome.storage.local (or localStorage in dev mode).
 */
export async function getLabels(): Promise<Label[]> {
  try {
    if (isChromeStorageAvailable()) {
      const data = await chrome.storage.local.get(STORAGE_KEY);
      const raw = data[STORAGE_KEY];
      if (!raw || !Array.isArray(raw)) return [];
      return raw.filter((item) => {
        const result = labelSchema.safeParse(item);
        return result.success;
      });
    }

    const fallback = getFallbackStorage();
    if (fallback) {
      const raw = fallback.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item) => labelSchema.safeParse(item).success);
    }
  } catch (err) {
    console.warn("[Labeler] Failed to read labels from storage:", err);
  }
  return [];
}

/**
 * Persists the complete list of labels to storage.
 */
export async function saveLabels(labels: Label[]): Promise<void> {
  const validated = labels.filter((label) => labelSchema.safeParse(label).success);

  if (isChromeStorageAvailable()) {
    await chrome.storage.local.set({ [STORAGE_KEY]: validated });
  } else {
    const fallback = getFallbackStorage();
    if (fallback) {
      fallback.setItem(STORAGE_KEY, JSON.stringify(validated));
    }
  }
}

/**
 * Adds a new label to storage.
 */
export async function addLabel(label: Label): Promise<void> {
  const validated = labelSchema.parse(label);
  const existing = await getLabels();
  await saveLabels([...existing, validated]);
}

/**
 * Updates an existing label by ID.
 */
export async function updateLabel(id: string, updates: Partial<Label>): Promise<void> {
  const existing = await getLabels();
  const updated = existing.map((label) => {
    if (label.id !== id) return label;
    const merged = { ...label, ...updates };
    return labelSchema.parse(merged);
  });
  await saveLabels(updated);
}

/**
 * Deletes a label by ID.
 */
export async function deleteLabel(id: string): Promise<void> {
  const existing = await getLabels();
  await saveLabels(existing.filter((label) => label.id !== id));
}

/**
 * Exports current configuration as a formatted JSON string.
 */
export async function exportConfig(): Promise<string> {
  const labels = await getLabels();
  const config = { labels };
  labelerRulesSchema.parse(config);
  return JSON.stringify(config, null, 2);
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
    const parsed = labelerRulesSchema.parse(raw);

    if (mergeStrategy === "replace") {
      await saveLabels(parsed.labels);
      return { success: true, count: parsed.labels.length };
    }

    const current = await getLabels();
    const existingIds = new Set(current.map((l) => l.id));
    const merged = [...current];

    for (const label of parsed.labels) {
      if (existingIds.has(label.id)) {
        merged.push({ ...label, id: crypto.randomUUID() });
      } else {
        merged.push(label);
      }
    }

    await saveLabels(merged);
    return { success: true, count: parsed.labels.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid JSON format";
    return { success: false, count: 0, error: message };
  }
}

/**
 * Subscribes to storage change events.
 */
export function onStorageChange(callback: (labels: Label[]) => void): () => void {
  if (isChromeStorageAvailable()) {
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName === "local" && changes[STORAGE_KEY]) {
        const newValues = changes[STORAGE_KEY].newValue;
        if (Array.isArray(newValues)) {
          const validated = newValues.filter((l) => labelSchema.safeParse(l).success);
          callback(validated);
        }
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }

  // Fallback for window storage event (cross-tab/window)
  if (typeof window !== "undefined") {
    const storageListener = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            callback(parsed.filter((l) => labelSchema.safeParse(l).success));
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

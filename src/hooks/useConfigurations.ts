import { useCallback, useEffect, useState } from "react";
import { isEnabled, type Configuration } from "../schema";
import {
  addConfiguration,
  appendSharedConfiguration,
  cloneConfiguration,
  deleteConfiguration,
  getLibraryState,
  onLibraryStateChange,
  orderByIds,
  reorderConfigurations,
  replaceConfigurations,
  updateConfiguration,
  type LibraryState,
} from "../services/storage";
import {
  configurationUpdate,
  newConfiguration,
  type ConfigurationFormResult,
} from "../components/organisms/configuration-form";

/**
 * Runs a fire-and-forget list mutation (clone, toggle, delete, reorder) so storage
 * rejections (such as `LibraryVersionError`) never go unhandled and always surface
 * a user-visible error message while syncing state back to storage.
 */
export async function runSafeLibraryMutation(
  actionLabel: string,
  operation: () => Promise<unknown>,
  onError: (message: string) => void,
  reload: () => Promise<void>
): Promise<boolean> {
  try {
    await operation();
    await reload();
    return true;
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.warn(`[Labeler] Failed to ${actionLabel}:`, err);
    await reload();
    onError(`Could not ${actionLabel}: ${reason}`);
    return false;
  }
}

/**
 * The stored configurations, kept live with storage changes, and the operations of the
 * Management View and the configuration form. Each operation writes storage, then reloads.
 */
export function useConfigurations() {
  const [configs, setConfigs] = useState<Configuration[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);

  const applyState = useCallback((state: LibraryState) => {
    setConfigs(state.configs);
    setStorageError(state.error);
  }, []);

  const reload = useCallback(async () => {
    applyState(await getLibraryState());
  }, [applyState]);

  useEffect(() => {
    void getLibraryState().then(applyState);
    return onLibraryStateChange(applyState);
  }, [applyState]);

  const clone = async (id: string) => {
    await runSafeLibraryMutation("clone configuration", () => cloneConfiguration(id), setStorageError, reload);
  };

  const toggleActive = async (id: string) => {
    const target = configs.find((c) => c.id === id);
    if (!target) return;
    await runSafeLibraryMutation(
      "update configuration",
      () => updateConfiguration(id, { enabled: !isEnabled(target) }),
      setStorageError,
      reload
    );
  };

  // Delete removes at once; no confirmation dialog (configuration-management spec §1.4).
  const remove = async (id: string) => {
    await runSafeLibraryMutation("delete configuration", () => deleteConfiguration(id), setStorageError, reload);
  };

  // A drop saves the new evaluation order at once, in one write to "library" (reordering spec §1.3).
  // The list shows the new order at once; chrome.storage.onChanged then confirms it.
  const reorder = async (orderedIds: string[]) => {
    setConfigs((prev) => orderByIds(prev, orderedIds));
    await runSafeLibraryMutation(
      "save configuration order",
      () => reorderConfigurations(orderedIds),
      setStorageError,
      reload
    );
  };

  /** Saves the form: updates the configuration with `id`, or adds a new one when `id` is null. */
  const save = async (id: string | null, form: ConfigurationFormResult) => {
    if (id) {
      const existing = configs.find((c) => c.id === id);
      if (existing) await updateConfiguration(id, configurationUpdate(existing, form));
    } else {
      await addConfiguration(newConfiguration(form));
    }
    await reload();
  };

  /**
   * Replaces every stored item, valid and invalid, with `configurations` in one write
   * to "library", only if storage still holds `expectedStoredCount` raw items (import `overwrite`, specs/05-configuration/import-export/spec.md §1.4).
   */
  const replaceAll = async (configurations: Configuration[], expectedStoredCount?: number) => {
    await replaceConfigurations(configurations, expectedStoredCount);
    await reload();
  };

  /**
   * Adds a pasted configuration at the end with a new id (share-configuration spec rule 13).
   * Returns the saved configuration and its position after the write.
   */
  const addShared = async (configuration: Configuration, enabled: boolean) => {
    const result = await appendSharedConfiguration(configuration, enabled);
    await reload();
    return result;
  };

  return { configs, storageError, clone, toggleActive, remove, reorder, save, replaceAll, addShared };
}

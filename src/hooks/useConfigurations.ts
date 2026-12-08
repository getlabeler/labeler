import { useCallback, useEffect, useState } from "react";
import type { Configuration } from "../schema";
import {
  addConfiguration,
  appendSharedConfiguration,
  cloneConfiguration,
  deleteConfiguration,
  getConfigurations,
  onStorageChange,
  orderByIds,
  reorderConfigurations,
  replaceConfigurations,
  updateConfiguration,
} from "../services/storage";
import {
  configurationUpdate,
  newConfiguration,
  type ConfigurationFormResult,
} from "../components/organisms/configuration-form";

/**
 * The stored configurations, kept live with storage changes, and the operations of the
 * Management View and the configuration form. Each operation writes storage, then reloads.
 */
export function useConfigurations() {
  const [configs, setConfigs] = useState<Configuration[]>([]);

  const reload = useCallback(async () => {
    setConfigs(await getConfigurations());
  }, []);

  useEffect(() => {
    void getConfigurations().then(setConfigs);
    return onStorageChange(setConfigs);
  }, []);

  const clone = async (id: string) => {
    await cloneConfiguration(id);
    await reload();
  };

  const toggleActive = async (id: string) => {
    const target = configs.find((c) => c.id === id);
    if (!target) return;
    await updateConfiguration(id, { isActive: target.isActive === false });
    await reload();
  };

  // Delete removes at once; no confirmation dialog (configuration-management spec §1.4).
  const remove = async (id: string) => {
    await deleteConfiguration(id);
    await reload();
  };

  // A drop saves the new evaluation order at once, in one write to both keys (reordering spec §1.3).
  // The list shows the new order at once; chrome.storage.onChanged then confirms it.
  const reorder = async (orderedIds: string[]) => {
    setConfigs((prev) => orderByIds(prev, orderedIds));
    try {
      await reorderConfigurations(orderedIds);
    } catch (err) {
      console.warn("[Labeler] Failed to save configuration order:", err);
      await reload();
    }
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
   * to both storage keys, only if storage still holds `expectedStoredCount` raw items (import `overwrite`, specs/05-configuration/import-export/spec.md §1.4).
   */
  const replaceAll = async (configurations: Configuration[], expectedStoredCount?: number) => {
    await replaceConfigurations(configurations, expectedStoredCount);
    await reload();
  };

  /**
   * Adds a pasted configuration at the end with a new id (share-configuration spec rule 13).
   * Returns the saved configuration and its position after the write.
   */
  const addShared = async (configuration: Configuration, isActive: boolean) => {
    const result = await appendSharedConfiguration(configuration, isActive);
    await reload();
    return result;
  };

  return { configs, clone, toggleActive, remove, reorder, save, replaceAll, addShared };
}

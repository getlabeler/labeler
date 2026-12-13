/**
 * The Validated Copy: the configurations as Layer 1 schemas output them, written by the
 * background worker to `configurations_validated` (specs/05-configuration/spec.md, requirement 8).
 *
 * The content script runs on every page, so it reads this copy and never imports Zod
 * (`src/schema/configuration.ts`, `configuration-file.ts`, `parse.ts`) or `src/services/storage.ts`.
 * Keep this file free of runtime imports from those modules: type imports and Zod-free
 * `src/schema/values.ts` only.
 */
import type { Configuration } from "../schema/configuration";
import { VALIDATED_COPY_KEY, VALIDATED_COPY_VERSION } from "../schema/values";
import { isExtensionContextInvalidated } from "./context-invalidation";

export { VALIDATED_COPY_KEY, VALIDATED_COPY_VERSION };

/** Runtime message: asks the background to write the copy now. */
export const PUBLISH_CONFIGURATIONS_MESSAGE = "labeler:publish-configurations";

export interface ValidatedCopy {
  version: number;
  configurations: Configuration[];
}

const ARRAY_FIELDS = ["triggers", "extractions", "transformations", "actions"] as const;

/**
 * Shape check for one item of the copy. The background already validated it with Layer 1
 * schemas; this only protects the host page from a damaged or foreign value (CLAUDE.md, rule 5).
 */
export function hasConfigurationShape(item: unknown): item is Configuration {
  if (!item || typeof item !== "object" || Array.isArray(item)) return false;
  const record = item as Record<string, unknown>;
  if (typeof record.id !== "string") return false;
  return ARRAY_FIELDS.every((field) => {
    const list = record[field];
    if (list === undefined) return true;
    // The engine reads properties of every entry, so a null or text entry would throw.
    return Array.isArray(list) && list.every((entry) => !!entry && typeof entry === "object" && !Array.isArray(entry));
  });
}

/**
 * The configurations in a stored copy, or null when the value is not a copy of the current
 * version (missing, older format, damaged). Items with a wrong shape are skipped and logged.
 */
export function readCopyValue(value: unknown): Configuration[] | null {
  if (!value || typeof value !== "object") return null;
  const copy = value as Partial<ValidatedCopy>;
  if (copy.version !== VALIDATED_COPY_VERSION || !Array.isArray(copy.configurations)) return null;
  const configurations: Configuration[] = [];
  copy.configurations.forEach((item, index) => {
    if (hasConfigurationShape(item)) {
      configurations.push(item);
    } else {
      console.warn(`[Labeler] Skipped a malformed item in ${VALIDATED_COPY_KEY} (index ${index}).`);
    }
  });
  return configurations;
}

/**
 * Asks the background to write the copy. The copy then arrives as a storage change.
 * When the background cannot answer (it is restarting, or the extension is updating), it
 * tries again after each delay in `retryDelaysMs`, so one lost message cannot leave the page
 * empty. Never throws.
 */
export function requestValidatedCopy(retryDelaysMs: readonly number[] = [500, 2000]): void {
  const attempt = (remaining: readonly number[]) => {
    const retry = () => {
      if (remaining.length === 0 || isExtensionContextInvalidated()) return;
      setTimeout(() => attempt(remaining.slice(1)), remaining[0]);
    };
    try {
      const sent = chrome.runtime?.sendMessage?.({ type: PUBLISH_CONFIGURATIONS_MESSAGE }) as Promise<unknown> | undefined;
      void sent?.catch?.(retry);
    } catch {
      // Invalidated extension context: there is no background to ask.
    }
  };
  attempt(retryDelaysMs);
}

/**
 * Reads the copy. Returns null when there is no current copy; the caller then calls
 * requestValidatedCopy() and waits for onValidatedCopyChange. Returns [] when storage cannot be read.
 */
export async function readValidatedCopy(): Promise<Configuration[] | null> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) return [];
  try {
    const data = (await chrome.storage.local.get(VALIDATED_COPY_KEY)) as Record<string, unknown>;
    return readCopyValue(data[VALIDATED_COPY_KEY]);
  } catch (err) {
    if (isExtensionContextInvalidated(err)) return [];
    console.warn("[Labeler] Could not read the configurations:", err);
    return [];
  }
}

/** Calls back with the new configurations each time the background writes a current copy. */
export function onValidatedCopyChange(callback: (configs: Configuration[]) => void): () => void {
  if (typeof chrome === "undefined" || !chrome.storage?.onChanged) return () => {};
  const listener = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
    if (areaName !== "local" || !changes[VALIDATED_COPY_KEY]) return;
    if (isExtensionContextInvalidated()) return;
    const configs = readCopyValue(changes[VALIDATED_COPY_KEY].newValue);
    if (configs) {
      callback(configs);
    } else {
      // Removed (for example storage.local.clear()) or an old format: render nothing until a
      // new copy arrives (spec 05 requirement 8), and ask for one.
      callback([]);
      requestValidatedCopy();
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
    return () => {};
  }
}

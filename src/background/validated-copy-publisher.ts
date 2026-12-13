/**
 * Writes the Validated Copy for content scripts (specs/05-configuration/spec.md, requirement 8).
 * The background bundles Zod anyway, so it validates here once (Layer 1 only, per item), and
 * every page reads the result as plain data (`src/services/validated-copy.ts`).
 */
import { readConfigurationsOrThrow } from "../services/storage";
import type { Configuration } from "../schema/configuration";
import { LIBRARY_KEY } from "../schema/values";
import {
  PUBLISH_CONFIGURATIONS_MESSAGE,
  VALIDATED_COPY_KEY,
  VALIDATED_COPY_VERSION,
  type ValidatedCopy,
} from "../services/validated-copy";

/** JSON with object keys in sorted order, so equal values give equal text. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, (v as Record<string, unknown>)[k]]))
      : v
  );
}

/** The storage keys the copy is derived from. A change to the copy itself never counts. */
const SOURCE_KEYS = [LIBRARY_KEY] as const;

export interface PublisherDeps {
  readConfigurations: () => Promise<Configuration[]>;
  readStored: () => Promise<unknown>;
  write: (copy: ValidatedCopy) => Promise<void>;
}

const chromeDeps: PublisherDeps = {
  // Throws on a read error, so publish() logs it and keeps the last good copy.
  readConfigurations: readConfigurationsOrThrow,
  readStored: async () => (await chrome.storage.local.get(VALIDATED_COPY_KEY))[VALIDATED_COPY_KEY],
  write: (copy) => chrome.storage.local.set({ [VALIDATED_COPY_KEY]: copy }),
};

/**
 * Creates the publisher. publish() runs one at a time; a call made while one runs makes
 * exactly one more run after it, which reads storage again. So the last copy always
 * matches the last stored state, however many changes arrive together.
 */
export function createValidatedCopyPublisher(deps: PublisherDeps = chromeDeps) {
  let running: Promise<boolean> | null = null;
  let again = false;

  async function runOnce(): Promise<void> {
    const copy: ValidatedCopy = { version: VALIDATED_COPY_VERSION, configurations: await deps.readConfigurations() };
    // Skip an unchanged copy (spec 05 requirement 8). Compare with sorted keys: Chrome gives
    // back stored objects with their keys in sorted order, not in the order they were written.
    if (stableStringify(await deps.readStored()) === stableStringify(copy)) return;
    await deps.write(copy);
  }

  /** Resolves true when the last run wrote the copy or found it current, false when it failed. */
  function publish(): Promise<boolean> {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      let ok = false;
      try {
        do {
          again = false;
          try {
            await runOnce();
            ok = true;
          } catch (err) {
            ok = false;
            console.error("[Labeler] Failed to publish the validated configurations:", err);
          }
        } while (again);
      } finally {
        running = null;
      }
      return ok;
    })();
    return running;
  }

  return { publish };
}

/** True when a storage change touches the stored library (not the validated copy). */
export function isSourceChange(changes: Record<string, unknown>, areaName: string): boolean {
  return areaName === "local" && SOURCE_KEYS.some((key) => key in changes);
}

/** Registers the listeners. Call once at the top level of the background script. */
export function startValidatedCopyPublisher(
  publisher: { publish: () => Promise<boolean> } = createValidatedCopyPublisher()
): void {
  if (typeof chrome === "undefined" || !chrome.storage?.local) return;

  // Every start of the worker (browser start, install, update, wake-up) checks the copy.
  void publisher.publish();

  chrome.storage.onChanged?.addListener((changes, areaName) => {
    if (isSourceChange(changes, areaName)) void publisher.publish();
  });

  chrome.runtime?.onMessage?.addListener((message, _sender, sendResponse) => {
    if ((message as { type?: unknown } | null)?.type !== PUBLISH_CONFIGURATIONS_MESSAGE) return undefined;
    void publisher.publish().then((ok) => sendResponse({ ok }));
    return true; // the response is sent asynchronously
  });
}

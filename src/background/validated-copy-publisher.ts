/**
 * Writes the Validated Copy for content scripts (specs/05-configuration/spec.md, requirement 8).
 * The background bundles zod anyway, so it validates here once, and every page reads the
 * result as plain data (src/services/validated-copy.ts).
 */
import { getConfigurations } from "../services/storage";
import type { Configuration } from "../schema/configuration";
import {
  PUBLISH_CONFIGURATIONS_MESSAGE,
  VALIDATED_COPY_KEY,
  VALIDATED_COPY_VERSION,
  type ValidatedCopy,
} from "../services/validated-copy";

/** The storage keys the copy is derived from. A change to the copy itself never counts. */
const SOURCE_KEYS = ["configurations", "labeler_rules"];

export interface PublisherDeps {
  readConfigurations: () => Promise<Configuration[]>;
  readStored: () => Promise<unknown>;
  write: (copy: ValidatedCopy) => Promise<void>;
}

const chromeDeps: PublisherDeps = {
  readConfigurations: getConfigurations,
  readStored: async () => (await chrome.storage.local.get(VALIDATED_COPY_KEY))[VALIDATED_COPY_KEY],
  write: (copy) => chrome.storage.local.set({ [VALIDATED_COPY_KEY]: copy }),
};

/**
 * Creates the publisher. publish() runs one at a time; a call made while one runs makes
 * exactly one more run after it, which reads storage again. So the last copy always
 * matches the last stored state, however many changes arrive together.
 */
export function createValidatedCopyPublisher(deps: PublisherDeps = chromeDeps) {
  let running: Promise<void> | null = null;
  let again = false;

  async function runOnce(): Promise<void> {
    const copy: ValidatedCopy = { version: VALIDATED_COPY_VERSION, configurations: await deps.readConfigurations() };
    // Skip an unchanged copy: each write wakes every content script.
    if (JSON.stringify(await deps.readStored()) === JSON.stringify(copy)) return;
    await deps.write(copy);
  }

  function publish(): Promise<void> {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      try {
        do {
          again = false;
          try {
            await runOnce();
          } catch (err) {
            console.error("[Labeler] Failed to publish the validated configurations:", err);
          }
        } while (again);
      } finally {
        running = null;
      }
    })();
    return running;
  }

  return { publish };
}

/** True when a storage change touches the stored configurations (not the copy). */
export function isSourceChange(changes: Record<string, unknown>, areaName: string): boolean {
  return areaName === "local" && SOURCE_KEYS.some((key) => key in changes);
}

/** Registers the listeners. Call once at the top level of the background script. */
export function startValidatedCopyPublisher(publisher = createValidatedCopyPublisher()): void {
  if (typeof chrome === "undefined" || !chrome.storage?.local) return;

  // Every start of the worker (browser start, install, update, wake-up) checks the copy.
  void publisher.publish();

  chrome.storage.onChanged?.addListener((changes, areaName) => {
    if (isSourceChange(changes, areaName)) void publisher.publish();
  });

  chrome.runtime?.onMessage?.addListener((message, _sender, sendResponse) => {
    if ((message as { type?: unknown } | null)?.type !== PUBLISH_CONFIGURATIONS_MESSAGE) return undefined;
    void publisher.publish().then(() => sendResponse({ ok: true }));
    return true; // the response is sent asynchronously
  });
}

/**
 * Injects `content.js` into an already-open tab when the manifest content script
 * has not run there (tabs open before install, update, reload, or host-access grant).
 */

export interface ScriptingApi {
  executeScript(injection: {
    target: { tabId: number };
    files?: string[];
    func?: () => unknown;
  }): Promise<Array<{ result?: unknown }>>;
}

/** Coalesces concurrent ensure calls for the same tab so overlapping events inject at most once. */
const inFlight = new Map<number, Promise<boolean>>();

/**
 * Probes the tab's isolated world for `__labelerContentLoaded` and injects `content.js`
 * only when absent. Returns `true` when `content.js` is present after the call, `false`
 * when `scripting` is unavailable or injection fails (restricted page, closed tab, etc.).
 */
export function ensureContentScript(
  tabId: number,
  scripting?: ScriptingApi
): Promise<boolean> {
  if (!scripting) return Promise.resolve(false);

  const pending = inFlight.get(tabId);
  if (pending) return pending;

  const task = (async (): Promise<boolean> => {
    try {
      // Skip when the manifest (or an earlier sync) already loaded content.js in this isolated world.
      // Keep the flag name literal here because `func` is serialized and run inside the tab.
      const [probe] = await scripting.executeScript({
        target: { tabId },
        func: () =>
          (globalThis as { __labelerContentLoaded?: boolean }).__labelerContentLoaded === true,
      });
      if (probe?.result === true) {
        return true;
      }
      await scripting.executeScript({
        target: { tabId },
        files: ["content.js"],
      });
      return true;
    } catch {
      // Restricted page (e.g. Chrome Web Store), closed tab, or revoked host access.
      return false;
    }
  })().finally(() => {
    // Runs on a microtask after `inFlight.set(tabId, task)`, even if executeScript throws synchronously.
    if (inFlight.get(tabId) === task) {
      inFlight.delete(tabId);
    }
  });

  inFlight.set(tabId, task);
  return task;
}

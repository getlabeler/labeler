/**
 * Helper to detect if the Chrome extension context has been invalidated.
 *
 * When an extension is reloaded, updated, or uninstalled, any content scripts
 * already running in existing browser tabs lose connection to the extension runtime.
 * In this state:
 * - `chrome.runtime.id` becomes undefined
 * - calls to `chrome.*` APIs (such as `chrome.storage.local.get`) throw `Error: Extension context invalidated.`
 *
 * Such errors are expected lifecycle events and must not be logged as noisy warnings/errors
 * to avoid polluting `chrome://extensions/?errors=...`.
 */

export function isExtensionContextInvalidated(err?: unknown): boolean {
  if (err !== undefined && err !== null) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes("Extension context invalidated") ||
      msg.includes("context invalidated")
    ) {
      return true;
    }
  }
  try {
    if (
      typeof chrome !== "undefined" &&
      chrome.runtime &&
      "id" in chrome.runtime &&
      !chrome.runtime.id
    ) {
      return true;
    }
  } catch {
    // Accessing chrome.runtime on a torn-down or dead extension context throws.
    return true;
  }
  return false;
}

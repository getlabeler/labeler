import { isExtensionContextInvalidated } from "../services/context-invalidation";

/**
 * Detects client-side (SPA) URL changes from the content script.
 *
 * The content script runs in an ISOLATED world. The page calls `history.pushState` /
 * `history.replaceState` on its own MAIN-world `history` object, so a wrapper installed in the
 * isolated world never runs for those calls. This module listens to signals that do reach the
 * isolated world instead:
 * - the Navigation API (`navigation` `currententrychange` / `navigatesuccess`, Chromium 102+),
 *   which fires for main-world pushState / replaceState as well;
 * - `popstate` (back/forward) and `hashchange`;
 * - a `labeler:url-changed` runtime message that the background worker sends when
 *   `chrome.tabs.onUpdated` reports `changeInfo.url` (fallback when the Navigation API is absent).
 *
 * Several signals can report the same change, so `onChange` runs only when `location.href`
 * differs from the last href it saw.
 */

/** Runtime message the background worker sends when a tab's URL changes. */
export const URL_CHANGED_MESSAGE = "labeler:url-changed";

type MessageListener = (message: unknown) => void;

interface MinimalEventTarget {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface UrlChangeEnvironment {
  window: MinimalEventTarget;
  navigation?: MinimalEventTarget;
  onMessage?: {
    addListener(listener: MessageListener): void;
    removeListener(listener: MessageListener): void;
  };
  getHref(): string;
}

const WINDOW_EVENTS = ["popstate", "hashchange"] as const;
const NAVIGATION_EVENTS = ["currententrychange", "navigatesuccess"] as const;

export function isUrlChangedMessage(message: unknown): boolean {
  return (
    typeof message === "object" &&
    message !== null &&
    (message as { type?: unknown }).type === URL_CHANGED_MESSAGE
  );
}

function defaultEnvironment(): UrlChangeEnvironment {
  const nav = (window as { navigation?: MinimalEventTarget }).navigation;
  const onMessage =
    typeof chrome !== "undefined" ? (chrome.runtime?.onMessage as UrlChangeEnvironment["onMessage"]) : undefined;
  return {
    window,
    navigation: nav && typeof nav.addEventListener === "function" ? nav : undefined,
    onMessage: onMessage && typeof onMessage.addListener === "function" ? onMessage : undefined,
    getHref: () => window.location.href,
  };
}

/**
 * Calls `onChange(href)` once per real URL change. Returns a function that removes every listener.
 */
export function watchUrlChanges(
  onChange: (href: string) => void,
  env: UrlChangeEnvironment = defaultEnvironment()
): () => void {
  let lastHref = env.getHref();

  const check = (): void => {
    let href: string;
    try {
      href = env.getHref();
    } catch {
      return;
    }
    if (href === lastHref) return;
    lastHref = href;
    try {
      onChange(href);
    } catch (err) {
      // Never break the host page's own event dispatch.
      if (!isExtensionContextInvalidated(err)) {
        console.warn("[Labeler] URL change handler:", err);
      }
    }
  };

  const onMessage: MessageListener = (message) => {
    if (isUrlChangedMessage(message)) check();
  };

  for (const type of WINDOW_EVENTS) env.window.addEventListener(type, check);
  for (const type of NAVIGATION_EVENTS) env.navigation?.addEventListener(type, check);
  env.onMessage?.addListener(onMessage);

  return () => {
    for (const type of WINDOW_EVENTS) env.window.removeEventListener(type, check);
    for (const type of NAVIGATION_EVENTS) env.navigation?.removeEventListener(type, check);
    env.onMessage?.removeListener(onMessage);
  };
}

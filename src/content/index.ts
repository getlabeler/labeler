import { onValidatedCopyChange, readValidatedCopy, requestValidatedCopy } from "../services/validated-copy";
import { isExtensionContextInvalidated } from "../services/context-invalidation";
import {
  browserSources,
  createPageDataReader,
  getCurrentPageContext,
  getActiveBanners,
  getActiveTabActions,
  watchedKeys,
} from "../engine/evaluator";
import { getIndicatorRenderer } from "./renderer";
import { createLiveValueWatcher, type LiveValueWatcher } from "./live-values";
import { getTabIndicatorManager } from "./tab-title";
import { watchUrlChanges } from "./url-change";
import { evaluateTabContext } from "../engine/tab-context";
import type { PageDataSources } from "../engine/context/page-context";

/**
 * Flag set on the content-script isolated world after the first run. The background worker
 * reads it to skip re-injection, and later runs of this bundle use it to do nothing.
 */
export const CONTENT_LOADED_FLAG = "__labelerContentLoaded";

/**
 * Custom event dispatched on `document` when a fresh content script initializes.
 * Any orphaned content script from a previous extension instance (whose context is
 * invalidated) hears it synchronously and restores the page title, favicons, and page
 * shifts before the new instance captures baseline page state.
 */
export const TEARDOWN_EVENT = "__labeler_teardown__";

type ContentGlobal = typeof globalThis & { [CONTENT_LOADED_FLAG]?: boolean };

/**
 * The page data sources of the content script. The page title comes from the tab manager, so
 * a title extraction reads the page's own title, never Labeler's tab label (title spec rule 2).
 */
const pageSources: PageDataSources = {
  ...browserSources,
  title: () => getTabIndicatorManager().getPageTitle(),
};

/** Why the page is evaluated. Only "live" (a watched value changed) skips pulse and flash. */
type EvaluationReason = "load" | "configuration" | "navigation" | "live";

let liveValues: LiveValueWatcher | null = null;
/** Increases on each evaluation; an evaluation that a later one overtook draws nothing. */
let evaluationGeneration = 0;
/** The tab actions last applied, so an unchanged result writes no title. */
let lastTabActionsKey: string | null = null;

/**
 * Evaluates current page and updates visual overlays. Cookies and web storage are read
 * on demand, only for referenced keys (specs/02-extract/spec.md rule 6).
 */
async function evaluateAndRender(reason: EvaluationReason): Promise<void> {
  const generation = ++evaluationGeneration;
  if (isExtensionContextInvalidated()) {
    liveValues?.stop();
    return;
  }
  // The background's validated copy (specs/05-configuration/spec.md, requirement 8). Without a
  // current copy, ask for one and render nothing: the copy arrives as a storage change.
  const copy = await readValidatedCopy();
  if (copy === null) requestValidatedCopy();
  const configs = copy ?? [];
  if (isExtensionContextInvalidated()) {
    liveValues?.stop();
    return;
  }
  // A later evaluation (navigation, configuration or live change) started while this one
  // waited for the configurations: it has newer data, so this one stops here.
  if (generation !== evaluationGeneration) return;
  // Never let an evaluation error escape onto the host page (CLAUDE.md, rule 5).
  try {
    const context = getCurrentPageContext(pageSources);
    const activeBanners = getActiveBanners(configs, context);
    const activeTabs = getActiveTabActions(configs, context);

    getIndicatorRenderer().render(activeBanners, { live: reason === "live" });

    const tabKey = JSON.stringify(activeTabs);
    if (tabKey !== lastTabActionsKey || reason !== "live") {
      const tabIndicatorManager = getTabIndicatorManager();
      if (activeTabs.length > 0) {
        tabIndicatorManager.apply(activeTabs);
      } else if (lastTabActionsKey !== "[]") {
        tabIndicatorManager.clear();
      }
      lastTabActionsKey = tabKey;
    }

    // Watch the keys this evaluation depends on; the values it read are the baseline.
    liveValues?.update(watchedKeys(configs, context), context.data.cached);
  } catch (err) {
    console.warn("[Labeler] Could not evaluate the configurations on this page:", err);
  }
}

/**
 * Initializes the content script once per isolated world.
 * Returns false when an earlier run already initialized it.
 */
export function initContentScript(): boolean {
  const g = globalThis as ContentGlobal;
  if (g[CONTENT_LOADED_FLAG] === true) {
    return false;
  }
  g[CONTENT_LOADED_FLAG] = true;

  // Synchronously tear down any orphaned content script from an earlier extension instance
  // (update/reload) before capturing the page's original title and layout styles.
  if (typeof document !== "undefined" && typeof document.dispatchEvent === "function") {
    const teardownEvent =
      typeof Event === "function" ? new Event(TEARDOWN_EVENT) : ({ type: TEARDOWN_EVENT } as Event);
    document.dispatchEvent(teardownEvent);
  }

  // Create the singletons now so the tab manager captures the untouched page title.
  getIndicatorRenderer();
  getTabIndicatorManager();

  // Live values: check the watched cookie and storage keys while the tab is visible
  // (specs/02-extract/live-values/spec.md). No page function is patched.
  liveValues = createLiveValueWatcher({
    createReader: () => createPageDataReader(pageSources),
    onChange: () => evaluateAndRender("live"),
    // The title observer of the tab manager reports the page's own title changes, only while a
    // title extraction is watched (title spec rule 6).
    subscribeTitle: (onTitleChange) => {
      const manager = getTabIndicatorManager();
      manager.onPageTitleChange(onTitleChange);
      return () => manager.onPageTitleChange(null);
    },
  });

  // Initial evaluation on script injection
  let onDomContentLoaded: (() => void) | null = null;
  if (document.readyState === "loading") {
    onDomContentLoaded = () => {
      onDomContentLoaded = null;
      evaluateAndRender("load");
    };
    document.addEventListener("DOMContentLoaded", onDomContentLoaded);
  } else {
    evaluateAndRender("load");
  }

  // Re-evaluate when the background writes a new validated copy (after every change to the
  // stored configurations, from the side panel, import or sync).
  const stopCopyChange = onValidatedCopyChange(() => {
    evaluateAndRender("configuration");
  });

  // Re-evaluate on client-side routing & SPA navigation. The page's own history.pushState /
  // replaceState calls happen in the main world and cannot be wrapped from this isolated world,
  // so watchUrlChanges listens to the Navigation API, popstate/hashchange and the background's
  // url-changed message, and runs once per real URL change.
  // We provide a unified onMessage adapter so that only one runtime message listener is registered
  // for both SPA URL changes and Tab Context requests (specs/06-user-interface/tab-context/spec.md).
  let runtimeListener:
    | ((
        message: unknown,
        sender: chrome.runtime.MessageSender,
        sendResponse: (response?: unknown) => void
      ) => boolean | undefined)
    | null = null;

  const onMessageAdapter = {
    addListener: (urlListener: (msg: unknown) => void) => {
      if (typeof chrome !== "undefined" && chrome.runtime?.onMessage?.addListener) {
        runtimeListener = (message, _sender, sendResponse) => {
          if (isExtensionContextInvalidated()) {
            return false;
          }
          urlListener(message);
          if (message && typeof message === "object" && (message as { type?: unknown }).type === "labeler/tab-context-request") {
            const req = message as { draft: Parameters<typeof evaluateTabContext>[0]; requestId: number };
            try {
              const context = getCurrentPageContext(pageSources);
              const response = evaluateTabContext(req.draft, context, req.requestId);
              sendResponse(response);
            } catch {
              sendResponse({
                type: "labeler/tab-context-response",
                requestId: req.requestId,
                state: "unavailable",
                reason: "Labeler could not read the values on this page.",
              });
            }
          }
          return false;
        };
        chrome.runtime.onMessage.addListener(runtimeListener);
      }
    },
    removeListener: () => {
      if (!runtimeListener) return;
      const listener = runtimeListener;
      runtimeListener = null;
      try {
        chrome.runtime?.onMessage?.removeListener?.(listener);
      } catch {
        // Ignore invalidated extension context.
      }
    },
  };

  const nav = typeof window !== "undefined" && "navigation" in window
    ? (window as { navigation?: EventTarget }).navigation
    : undefined;
  const stopUrlChanges = watchUrlChanges(() => {
    evaluateAndRender("navigation");
  }, {
    window,
    navigation: nav && typeof nav.addEventListener === "function" ? nav : undefined,
    onMessage: onMessageAdapter,
    getHref: () => window.location.href,
  });

  // Listen for teardown requests from a newer extension instance after an update or reload.
  // Ignored while this extension context is still valid, so a host page cannot spoof it.
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    const handleTeardown = () => {
      try {
        if (!isExtensionContextInvalidated()) return;
        document.removeEventListener?.(TEARDOWN_EVENT, handleTeardown);
      } catch {
        return;
      }
      evaluationGeneration++;
      const steps = [
        () => {
          if (onDomContentLoaded) {
            document.removeEventListener?.("DOMContentLoaded", onDomContentLoaded);
            onDomContentLoaded = null;
          }
        },
        () => {
          liveValues?.stop();
          liveValues = null;
        },
        () => stopCopyChange(),
        () => stopUrlChanges(),
        () => getIndicatorRenderer().destroy(),
        () => getTabIndicatorManager().destroy(),
      ];
      for (const step of steps) {
        try {
          step();
        } catch {
          // Never let orphaned-script teardown throw into the host page.
        }
      }
    };
    document.addEventListener(TEARDOWN_EVENT, handleTeardown);
  }

  return true;
}

initContentScript();

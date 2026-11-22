import { getConfigurations, onStorageChange } from "../services/storage";
import { getCurrentPageContext, getActiveBanners, getActiveTabActions } from "../engine/evaluator";
import { getIndicatorRenderer } from "./renderer";
import { getTabIndicatorManager } from "./tab-title";
import { watchUrlChanges } from "./url-change";

/**
 * Flag set on the content-script isolated world after the first run. The background worker
 * reads it to skip re-injection, and later runs of this bundle use it to do nothing.
 */
export const CONTENT_LOADED_FLAG = "__labelerContentLoaded";

type ContentGlobal = typeof globalThis & { [CONTENT_LOADED_FLAG]?: boolean };

/**
 * Evaluates current page and updates visual overlays.
 */
async function evaluateAndRender(): Promise<void> {
  const configs = await getConfigurations();
  const context = getCurrentPageContext();
  const activeBanners = getActiveBanners(configs, context);
  const activeTabs = getActiveTabActions(configs, context);

  getIndicatorRenderer().render(activeBanners);

  const tabIndicatorManager = getTabIndicatorManager();
  if (activeTabs.length > 0) {
    tabIndicatorManager.apply(activeTabs);
  } else {
    tabIndicatorManager.clear();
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

  // Create the singletons now so the tab manager captures the untouched page title.
  getIndicatorRenderer();
  getTabIndicatorManager();

  // Initial evaluation on script injection
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      evaluateAndRender();
    });
  } else {
    evaluateAndRender();
  }

  // Re-evaluate in real time whenever user alters rules in popup/storage
  onStorageChange(() => {
    evaluateAndRender();
  });

  // Re-evaluate on client-side routing & SPA navigation. The page's own history.pushState /
  // replaceState calls happen in the main world and cannot be wrapped from this isolated world,
  // so watchUrlChanges listens to the Navigation API, popstate/hashchange and the background's
  // url-changed message, and runs once per real URL change.
  watchUrlChanges(() => {
    evaluateAndRender();
  });

  return true;
}

initContentScript();

import { getConfigurations, onStorageChange } from "../services/storage";
import {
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

/**
 * Flag set on the content-script isolated world after the first run. The background worker
 * reads it to skip re-injection, and later runs of this bundle use it to do nothing.
 */
export const CONTENT_LOADED_FLAG = "__labelerContentLoaded";

type ContentGlobal = typeof globalThis & { [CONTENT_LOADED_FLAG]?: boolean };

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
  const configs = await getConfigurations();
  // A later evaluation (navigation, configuration or live change) started while this one
  // waited for the configurations: it has newer data, so this one stops here.
  if (generation !== evaluationGeneration) return;
  const context = getCurrentPageContext();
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

  // Live values: check the watched cookie and storage keys while the tab is visible
  // (specs/02-extract/live-values/spec.md). No page function is patched.
  liveValues = createLiveValueWatcher({
    createReader: () => createPageDataReader(),
    onChange: () => evaluateAndRender("live"),
  });

  // Initial evaluation on script injection
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      evaluateAndRender("load");
    });
  } else {
    evaluateAndRender("load");
  }

  // Re-evaluate in real time whenever user alters rules in popup/storage
  onStorageChange(() => {
    evaluateAndRender("configuration");
  });

  // Re-evaluate on client-side routing & SPA navigation. The page's own history.pushState /
  // replaceState calls happen in the main world and cannot be wrapped from this isolated world,
  // so watchUrlChanges listens to the Navigation API, popstate/hashchange and the background's
  // url-changed message, and runs once per real URL change.
  watchUrlChanges(() => {
    evaluateAndRender("navigation");
  });

  return true;
}

initContentScript();

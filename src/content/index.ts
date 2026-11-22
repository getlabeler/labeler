import { getConfigurations, onStorageChange } from "../services/storage";
import { getCurrentPageContext, getActiveBanners, getActiveTabActions } from "../engine/evaluator";
import { indicatorRenderer } from "./renderer";
import { tabIndicatorManager } from "./tab-title";

/**
 * Evaluates current page and updates visual overlays.
 */
async function evaluateAndRender(): Promise<void> {
  const configs = await getConfigurations();
  const context = getCurrentPageContext();
  const activeBanners = getActiveBanners(configs, context);
  const activeTabs = getActiveTabActions(configs, context);

  indicatorRenderer.render(activeBanners);

  if (activeTabs.length > 0) {
    tabIndicatorManager.apply(activeTabs);
  } else {
    tabIndicatorManager.clear();
  }
}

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

// Re-evaluate on client-side routing & SPA navigation
window.addEventListener("popstate", () => {
  evaluateAndRender();
});

const originalPushState = history.pushState;
history.pushState = function (...args) {
  const result = originalPushState.apply(this, args);
  evaluateAndRender();
  return result;
};

const originalReplaceState = history.replaceState;
history.replaceState = function (...args) {
  const result = originalReplaceState.apply(this, args);
  evaluateAndRender();
  return result;
};

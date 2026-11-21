import { getLabels, onStorageChange } from "../services/storage";
import { getCurrentPageContext, getActiveBanners } from "../engine/evaluator";
import { indicatorRenderer } from "./renderer";

/**
 * Evaluates current page and updates visual overlays.
 */
async function evaluateAndRender(): Promise<void> {
  const labels = await getLabels();
  const context = getCurrentPageContext();
  const activeBanners = getActiveBanners(labels, context);
  indicatorRenderer.render(activeBanners);
}

// Initial evaluation on script injection
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    evaluateAndRender();
  });
} else {
  evaluateAndRender();
}

// Re-evaluate in real time whenever user alters rules in popup
onStorageChange(() => {
  evaluateAndRender();
});

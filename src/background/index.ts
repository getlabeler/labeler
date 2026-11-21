/**
 * Background Service Worker for Labeler
 * Configures the Chrome Extension side panel behavior.
 */

// Configure Chrome to open the side panel when the extension toolbar action icon is clicked
chrome.sidePanel
  ?.setPanelBehavior({ openPanelOnActionClick: true })
  ?.catch((error: unknown) => {
    console.error("[Labeler] Failed to set sidePanel behavior:", error);
  });

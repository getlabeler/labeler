import type { TabContextDraft, TabContextRequestMessage, TabContextResponseMessage } from "../engine/tab-context";
import { urlContextFromUrl } from "../engine/pipeline/pipeline-evaluator";
import { ensureContentScript, type ScriptingApi } from "./content-injection";
import { currentTabWindowFromSearch } from "./current-tab";

export interface TabQueryApi {
  windows?: { getCurrent(): Promise<{ id?: number }> };
  tabs?: {
    query(q: { active: boolean; windowId?: number }): Promise<Array<{ id?: number; url?: string; windowId?: number }>>;
    sendMessage?(
      tabId: number,
      message: unknown,
      callback?: (response: unknown) => void
    ): void;
  };
  scripting?: ScriptingApi;
  runtime?: {
    lastError?: { message?: string };
  };
}

export async function getActiveTabInfo(
  api: TabQueryApi = (typeof chrome !== "undefined" ? chrome : {}) as TabQueryApi
): Promise<{ id: number; url: string } | null> {
  if (!api.tabs?.query) return null;
  let windowId: number | undefined;
  if (typeof window !== "undefined") {
    windowId = currentTabWindowFromSearch(window.location.search);
  }
  if (windowId === undefined && api.windows?.getCurrent) {
    try {
      windowId = (await api.windows.getCurrent()).id;
    } catch {
      windowId = undefined;
    }
  }

  try {
    const tabs = await api.tabs.query({ active: true, ...(windowId !== undefined ? { windowId } : {}) });
    const tab = tabs[0];
    if (!tab || typeof tab.id !== "number") return null;
    return { id: tab.id, url: tab.url || "" };
  } catch {
    return null;
  }
}

export async function requestTabContext(
  tabId: number,
  requestId: number,
  draft: TabContextDraft,
  tabUrl: string,
  api: TabQueryApi = (typeof chrome !== "undefined" ? chrome : {}) as TabQueryApi
): Promise<TabContextResponseMessage> {
  // Skip non-evaluable URLs (chrome://, edge://, about:, view-source:, devtools://, extension pages, empty).
  if (!urlContextFromUrl(tabUrl)) {
    return {
      type: "labeler/tab-context-response",
      requestId,
      state: "unavailable",
      reason: "Labeler cannot read this tab.",
    };
  }

  if (!api.tabs?.sendMessage) {
    return {
      type: "labeler/tab-context-response",
      requestId,
      state: "unavailable",
      reason: "No tabs sendMessage API available.",
    };
  }

  const request: TabContextRequestMessage = {
    type: "labeler/tab-context-request",
    requestId,
    draft,
  };

  const sendOnce = (): Promise<{ response?: TabContextResponseMessage; errorMessage?: string }> =>
    new Promise((resolve) => {
      let settled = false;
      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve({ errorMessage: "No response from tab in 1000 ms." });
        }
      }, 1000);

      try {
        api.tabs!.sendMessage!(tabId, request, (response) => {
          // Always read runtime.lastError before returning so Chrome never logs an unchecked error
          // if the callback arrives after the 1000 ms timeout.
          const lastErr = api.runtime?.lastError;
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          if (lastErr || !response) {
            resolve({ errorMessage: lastErr?.message || "Labeler cannot read this tab." });
          } else {
            resolve({ response: response as TabContextResponseMessage });
          }
        });
      } catch (err) {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          resolve({ errorMessage: String(err) });
        }
      }
    });

  const first = await sendOnce();
  if (first.response) return first.response;

  // On an already-open tab with no matching saved config yet, content.js may not be injected.
  // Inject on demand and retry once so the editor's Tab Context works without reloading the tab.
  const missingReceiver =
    typeof first.errorMessage === "string" &&
    (first.errorMessage.includes("Receiving end does not exist") ||
      first.errorMessage.includes("Could not establish connection"));

  if (missingReceiver && api.scripting) {
    const injected = await ensureContentScript(tabId, api.scripting);
    if (injected) {
      const retry = await sendOnce();
      if (retry.response) return retry.response;
      return {
        type: "labeler/tab-context-response",
        requestId,
        state: "unavailable",
        reason: retry.errorMessage || "Labeler cannot read this tab.",
      };
    }
  }

  return {
    type: "labeler/tab-context-response",
    requestId,
    state: "unavailable",
    reason: first.errorMessage || "Labeler cannot read this tab.",
  };
}

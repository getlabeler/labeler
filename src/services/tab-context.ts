import type { TabContextDraft, TabContextRequestMessage, TabContextResponseMessage } from "../engine/tab-context";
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
  // Check if browser internal URL
  if (
    tabUrl.startsWith("chrome://") ||
    tabUrl.startsWith("edge://") ||
    tabUrl.startsWith("about:") ||
    tabUrl.startsWith("chrome-extension://")
  ) {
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

  return new Promise((resolve) => {
    let resolved = false;
    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        resolve({
          type: "labeler/tab-context-response",
          requestId,
          state: "unavailable",
          reason: "No response from tab in 1000 ms.",
        });
      }
    }, 1000);

    try {
      api.tabs!.sendMessage!(tabId, request, (response) => {
        if (resolved) return;
        resolved = true;
        clearTimeout(timeout);
        const lastErr = api.runtime?.lastError;
        if (lastErr || !response) {
          resolve({
            type: "labeler/tab-context-response",
            requestId,
            state: "unavailable",
            reason: lastErr?.message || "Labeler cannot read this tab.",
          });
        } else {
          resolve(response as TabContextResponseMessage);
        }
      });
    } catch (err) {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeout);
        resolve({
          type: "labeler/tab-context-response",
          requestId,
          state: "unavailable",
          reason: String(err),
        });
      }
    }
  });
}

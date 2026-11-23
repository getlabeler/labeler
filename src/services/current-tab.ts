/**
 * Follows the URL of the "current page": the active tab in the window that hosts
 * the side panel (specs/06-user-interface/current-tab-view/spec.md §1.2, §1.4).
 */

type TabLike = { id?: number; windowId?: number; active?: boolean; url?: string };
type ChromeEvent<F> = { addListener(fn: F): void; removeListener(fn: F): void };
type ActivatedListener = (info: { tabId: number; windowId: number }) => void;
type UpdatedListener = (tabId: number, change: { url?: string }, tab: TabLike) => void;

/** The part of chrome.tabs / chrome.windows this module uses. */
export interface CurrentTabApi {
  windows: { getCurrent(): Promise<{ id?: number }> };
  tabs: {
    query(q: { active: boolean; windowId: number }): Promise<TabLike[]>;
    onActivated: ChromeEvent<ActivatedListener>;
    onUpdated: ChromeEvent<UpdatedListener>;
  };
}

export interface WatchCurrentTabOptions {
  /** Follow this window instead of the window that hosts the side panel. */
  windowId?: number;
}

/**
 * Calls `onUrl` with the current page URL (null when there is none), then again on
 * every active-tab change and URL change (including history.pushState navigation).
 * Never throws; API failures report null. Returns an unsubscribe function.
 */
export function watchCurrentTabUrl(
  api: CurrentTabApi,
  options: WatchCurrentTabOptions,
  onUrl: (url: string | null) => void
): () => void {
  let stopped = false;
  let windowId: number | undefined = options.windowId;
  let readSeq = 0;

  const emit = (url: string | null) => {
    if (!stopped) onUrl(url);
  };

  const read = async () => {
    const seq = ++readSeq;
    try {
      if (windowId === undefined) windowId = (await api.windows.getCurrent()).id;
      if (windowId === undefined) return emit(null);
      const [tab] = await api.tabs.query({ active: true, windowId });
      if (seq === readSeq) emit(tab?.url || null);
    } catch (err) {
      console.warn("[Labeler] Could not read the current tab:", err);
      if (seq === readSeq) emit(null);
    }
  };

  const onActivated: ActivatedListener = (info) => {
    if (windowId === undefined || info.windowId === windowId) void read();
  };
  const onUpdated: UpdatedListener = (_tabId, change, tab) => {
    if (change.url === undefined || !tab.active || tab.windowId !== windowId) return;
    readSeq++; // a newer value supersedes any read still in flight
    emit(tab.url || null);
  };

  api.tabs.onActivated.addListener(onActivated);
  api.tabs.onUpdated.addListener(onUpdated);
  void read();

  return () => {
    stopped = true;
    api.tabs.onActivated.removeListener(onActivated);
    api.tabs.onUpdated.removeListener(onUpdated);
  };
}

/**
 * TEST-ONLY override. E2E tests open the side panel as a normal tab, where the active
 * tab of its own window is the panel itself. `index.html?currentTabWindow=<windowId>`
 * makes the view follow the active tab of another window instead.
 * See tests/e2e/fixtures/extension.ts (`openSidePanel`).
 */
export function currentTabWindowFromSearch(search: string): number | undefined {
  const raw = new URLSearchParams(search).get("currentTabWindow");
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  return Number(raw);
}

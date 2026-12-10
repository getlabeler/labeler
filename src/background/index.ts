import { getConfigurations } from "../services/storage";
import {
  findWinningConfiguration,
  resolveTabActions,
  urlContextFromUrl,
} from "../engine/pipeline/pipeline-evaluator";
import { URL_CHANGED_MESSAGE } from "../content/url-change";
import { ensureContentScript } from "../services/content-injection";
import { startValidatedCopyPublisher } from "./validated-copy-publisher";
import { mapToChromeTabGroupColor, type ChromeTabGroupColor } from "./tab-group-color";

export { mapToChromeTabGroupColor, type ChromeTabGroupColor };

/**
 * Background Service Worker for Labeler
 * Configures the Chrome Extension side panel behavior, native Chrome Tab Groups,
 * and coordinates tab styling across browser tabs.
 */

// Configure Chrome to open the side panel when the extension toolbar action icon is clicked
if (typeof chrome !== "undefined" && chrome.sidePanel) {
  chrome.sidePanel
    ?.setPanelBehavior({ openPanelOnActionClick: true })
    ?.catch((error: unknown) => {
      console.error("[Labeler] Failed to set sidePanel behavior:", error);
    });
}

/**
 * Firefox has no side panel. It shows the same page in a sidebar (`sidebar_action` in the
 * Firefox manifest). Firefox opens the sidebar only from a user gesture, so the toggle
 * runs directly in the toolbar click handler.
 */
type SidebarActionApi = { toggle: () => Promise<void> };

export function firefoxSidebarAction(scope: unknown = globalThis): SidebarActionApi | undefined {
  const g = scope as { browser?: { sidebarAction?: SidebarActionApi }; chrome?: { sidebarAction?: SidebarActionApi } };
  return g.browser?.sidebarAction ?? g.chrome?.sidebarAction;
}

const sidebarAction = firefoxSidebarAction();
if (sidebarAction && typeof chrome !== "undefined") {
  chrome.action?.onClicked?.addListener(() => {
    sidebarAction.toggle().catch((error: unknown) => {
      console.error("[Labeler] Failed to toggle the sidebar:", error);
    });
  });
}

/**
 * Tracks the native tab groups that Labeler created with `chrome.tabs.group`.
 * Labeler only restyles or ungroups these groups and never touches groups the user made.
 * The IDs persist in `chrome.storage.session` because the MV3 service worker can be
 * suspended at any time and lose its in-memory state. Tab group IDs are valid only for
 * the browser session, which matches the lifetime of session storage.
 */
const OWNED_GROUPS_KEY = "labeler_owned_tab_groups";
const SESSION_SYNCED_KEY = "labeler_tabs_synced_session";
const memoryOwnedGroups = new Set<number>();
let ownedGroupsWrite: Promise<void> = Promise.resolve();

function sessionStore(): chrome.storage.StorageArea | undefined {
  return typeof chrome !== "undefined" ? chrome.storage?.session : undefined;
}

async function readOwnedGroups(): Promise<Set<number>> {
  const store = sessionStore();
  if (!store) return new Set(memoryOwnedGroups);
  try {
    const data = (await store.get(OWNED_GROUPS_KEY)) as Record<string, unknown>;
    const list = data[OWNED_GROUPS_KEY];
    return new Set(Array.isArray(list) ? list.filter((id): id is number => typeof id === "number") : []);
  } catch {
    return new Set(memoryOwnedGroups);
  }
}

/** Serializes read-modify-write updates so concurrent syncs do not lose group IDs. */
function updateOwnedGroups(mutate: (ids: Set<number>) => void): Promise<void> {
  ownedGroupsWrite = ownedGroupsWrite.then(async () => {
    const ids = await readOwnedGroups();
    mutate(ids);
    memoryOwnedGroups.clear();
    ids.forEach((id) => memoryOwnedGroups.add(id));
    const store = sessionStore();
    if (!store) return;
    try {
      await store.set({ [OWNED_GROUPS_KEY]: [...ids] });
    } catch (err) {
      console.warn("[Labeler] Persist owned tab groups:", err);
    }
  });
  return ownedGroupsWrite;
}

async function isOwnedGroup(groupId: number): Promise<boolean> {
  await ownedGroupsWrite;
  return (await readOwnedGroups()).has(groupId);
}

function isInGroup(groupId: number | undefined): groupId is number {
  return (
    typeof groupId === "number" &&
    groupId !== -1 &&
    groupId !== (chrome.tabGroups?.TAB_GROUP_ID_NONE ?? -1)
  );
}

/**
 * Runs group changes one at a time. Two matching tabs that load together must not both see
 * "no group for this label yet" and create one group each (tab-title spec §1.6).
 */
let groupQueue: Promise<unknown> = Promise.resolve();
function withGroupLock<T>(task: () => Promise<T>): Promise<T> {
  const run = groupQueue.then(task, task);
  groupQueue = run.catch(() => undefined);
  return run;
}

/** A Labeler-owned group in `windowId` with this title and color, other than `excludeId`. */
async function findLabelerGroup(
  windowId: number | undefined,
  title: string,
  color: ChromeTabGroupColor,
  excludeId?: number
): Promise<number | undefined> {
  if (windowId === undefined) return undefined;
  const groups = await chrome.tabGroups.query({ windowId });
  const owned = await readOwnedGroups();
  const match = groups
    .filter((g) => g.id !== excludeId && g.title === title && g.color === color && owned.has(g.id))
    .sort((a, b) => a.id - b.id)[0];
  return match?.id;
}

/**
 * Puts the tab into the Labeler group for its label (tab-title spec §1.6): tabs in one window
 * with the same title and color share one group. A tab in a user-made group is left alone.
 */
async function placeInLabelerGroup(
  tabId: number,
  syncedUrl: string,
  title: string,
  color: ChromeTabGroupColor
): Promise<void> {
  // Read the tab again: an earlier queued change can have moved it since the sync started.
  const tab = await chrome.tabs.get(tabId);
  // The tab navigated after this sync read its URL. The sync for the new URL decides.
  if (tab.url !== syncedUrl) return;
  const currentId = isInGroup(tab.groupId) ? tab.groupId : undefined;
  if (currentId !== undefined) {
    if (!(await isOwnedGroup(currentId))) return;
    const current = await chrome.tabGroups.get(currentId);
    if (current.title === title && current.color === color) return;
  }

  const shared = await findLabelerGroup(tab.windowId, title, color, currentId);
  if (shared !== undefined) {
    await chrome.tabs.group({ groupId: shared, tabIds: [tabId] });
    return;
  }

  if (currentId !== undefined) {
    // The tab is alone in its group: relabel that group instead of making a new one.
    const members = await chrome.tabs.query({ groupId: currentId });
    if (members.length <= 1) {
      await chrome.tabGroups.update(currentId, { title, color });
      return;
    }
  }

  // A new group in the tab's own window (the default is the last focused window).
  const createdId = await chrome.tabs.group({
    tabIds: [tabId],
    ...(tab.windowId !== undefined ? { createProperties: { windowId: tab.windowId } } : {}),
  });
  await updateOwnedGroups((ids) => ids.add(createdId));
  await chrome.tabGroups.update(createdId, { title, color });
}

/** Removes the tab from its group, but only when Labeler created that group. */
async function ungroupIfOwned(tab: chrome.tabs.Tab): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.tabs || !tab.id) return;
  const tabId = tab.id;
  const syncedUrl = tab.url;
  await withGroupLock(async () => {
    try {
      // Read the tab again: a queued group change can have moved it since the sync started.
      const current = await chrome.tabs.get(tabId);
      // The tab navigated after this sync read its URL. The sync for the new URL decides.
      if (current.url !== syncedUrl) return;
      if (isInGroup(current.groupId) && (await isOwnedGroup(current.groupId))) {
        await chrome.tabs.ungroup(tabId);
      }
    } catch {
      // Ignore ungroup failure (for example, the tab was closed).
    }
  });
}

/**
 * Evaluates tab URL and synchronizes native Chrome Tab Groups and content scripts.
 */
async function syncTab(
  tab: chrome.tabs.Tab,
  preloadedConfigs?: Awaited<ReturnType<typeof getConfigurations>>
): Promise<void> {
  if (!tab || !tab.id || !tab.url) return;
  const url = tab.url;

  // Same First-Match-Wins winner as the content script and the side panel status
  // (src/engine). The background has only the tab URL, so cookies and web storage
  // are empty. urlContextFromUrl returns null for browser-internal and extension
  // pages (chrome://, chrome-extension://, edge://, about:, view-source:).
  const ctx = urlContextFromUrl(url);
  if (!ctx) {
    // No configuration can match a browser page, so the tab leaves its Labeler group.
    await ungroupIfOwned(tab);
    return;
  }

  const configs = preloadedConfigs ?? (await getConfigurations());
  const winner = findWinningConfiguration(configs, ctx);
  // The tab action comes only from the winning configuration. When the winner has no
  // tab action, a lower configuration must not group or label the tab.
  const winningTabAction = winner ? resolveTabActions(winner, ctx)[0] : undefined;
  const matchingTabAction = winningTabAction
    ? {
        text: winningTabAction.text || "Tab",
        color: winningTabAction.color || "cyan",
        groupTab: Boolean(winningTabAction.groupTab),
      }
    : null;

  if (matchingTabAction) {
    // 1. Native Chrome Tab Grouping & Coloring (ONLY if user enabled groupTab)
    if (matchingTabAction.groupTab && typeof chrome !== "undefined" && chrome.tabGroups && chrome.tabs) {
      try {
        const tabId = tab.id;
        const groupColor = mapToChromeTabGroupColor(matchingTabAction.color);
        await withGroupLock(() => placeInLabelerGroup(tabId, url, matchingTabAction.text, groupColor));
      } catch (err) {
        console.warn("[Labeler] Tab group update:", err);
      }
    } else if (!matchingTabAction.groupTab) {
      // If groupTab is disabled, take the tab out of Labeler's own group
      await ungroupIfOwned(tab);
    }
  } else {
    // If no tab action is active, take the tab out of Labeler's own group
    await ungroupIfOwned(tab);
  }

  // 2. Ensure content script is running in already-open tabs for any matching configuration
  // (banner, border, corner badge, diagonal banner, or tab title), skipping discarded tabs.
  if (winner && !tab.discarded && typeof chrome !== "undefined" && chrome.scripting && tab.id) {
    await ensureContentScript(tab.id, chrome.scripting);
  }
}

// Synchronize all open tabs (reads configurations once and runs per-tab syncs concurrently;
// shared state is serialized by `withGroupLock` and `ensureContentScript`'s per-tab map).
async function syncAllTabs(): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.tabs) return;
  try {
    const [tabs, configs] = await Promise.all([chrome.tabs.query({}), getConfigurations()]);
    await Promise.allSettled(tabs.map((t) => syncTab(t, configs)));
  } catch (err) {
    console.warn("[Labeler] Sync all tabs:", err);
  }
}

/**
 * Runs `syncAllTabs()` once per extension session. `chrome.storage.session` survives MV3
 * service-worker idle suspensions, but resets on install, update, reload, disable/re-enable
 * (which does NOT fire `runtime.onInstalled`), and browser restart.
 */
async function syncOpenTabsOncePerSession(): Promise<void> {
  const store = sessionStore();
  if (!store) return;
  try {
    const data = (await store.get(SESSION_SYNCED_KEY)) as Record<string, unknown>;
    if (data[SESSION_SYNCED_KEY] === true) return;
    await store.set({ [SESSION_SYNCED_KEY]: true });
    await syncAllTabs();
  } catch (err) {
    console.warn("[Labeler] Session startup tab sync:", err);
  }
}

if (typeof chrome !== "undefined") {
  // Content scripts read the validated copy, not the stored configurations
  // (specs/05-configuration/spec.md, requirement 8).
  startValidatedCopyPublisher();

  // Listen for tab navigation and URL updates
  chrome.tabs?.onUpdated?.addListener((tabId, changeInfo, tab) => {
    // SPA routing (main-world history.pushState) is invisible to the isolated content script.
    // Tell it the URL changed; it re-evaluates only if location.href really differs.
    if (changeInfo.url) {
      chrome.tabs.sendMessage?.(tabId, { type: URL_CHANGED_MESSAGE })?.catch(() => {
        // No content script in this tab (restricted page or not loaded yet)
      });
    }
    if (changeInfo.status === "complete" || changeInfo.url) {
      void syncTab(tab);
    }
  });

  // Listen for tab focus/activation
  chrome.tabs?.onActivated?.addListener(async ({ tabId }) => {
    try {
      const tab = await chrome.tabs.get(tabId);
      void syncTab(tab);
    } catch {
      // Ignore
    }
  });

  // Forget groups that no longer exist (closed by the user or emptied)
  chrome.tabGroups?.onRemoved?.addListener((group) => {
    void updateOwnedGroups((ids) => {
      ids.delete(group.id);
    });
  });

  // Re-evaluate tabs when rules are updated in storage
  chrome.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName === "local" && (changes.configurations || changes.labeler_rules)) {
      void syncAllTabs();
    }
  });

  // Inject into already-open matching tabs immediately on install, update, or reload
  chrome.runtime?.onInstalled?.addListener(() => {
    void syncAllTabs();
  });

  // Inject into already-open matching tabs on browser startup (e.g. restored sessions)
  chrome.runtime?.onStartup?.addListener(() => {
    void syncAllTabs();
  });

  // Inject into already-open matching tabs when host access is granted (e.g. Firefox Grant access)
  chrome.permissions?.onAdded?.addListener(() => {
    void syncAllTabs();
  });

  // Also cover disable -> re-enable, where Chrome/Edge does not fire runtime.onInstalled.
  void syncOpenTabsOncePerSession();
}

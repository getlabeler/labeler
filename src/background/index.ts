import { getConfigurations } from "../services/storage";
import {
  findWinningConfiguration,
  resolveTabActions,
  urlContextFromUrl,
} from "../engine/pipeline/pipeline-evaluator";
import { URL_CHANGED_MESSAGE } from "../content/url-change";
import { startValidatedCopyPublisher } from "./validated-copy-publisher";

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

export type ChromeTabGroupColor =
  | "grey"
  | "blue"
  | "red"
  | "yellow"
  | "green"
  | "pink"
  | "purple"
  | "cyan"
  | "orange";

/**
 * Maps any CSS/Hex/RGB color string to one of the 9 native Chrome Tab Group colors.
 */
export function mapToChromeTabGroupColor(colorStr: string): ChromeTabGroupColor {
  const c = (colorStr || "").toLowerCase().trim();
  if (c === "grey" || c === "gray") return "grey";
  if (c === "blue") return "blue";
  if (c === "red") return "red";
  if (c === "yellow") return "yellow";
  if (c === "green") return "green";
  if (c === "pink") return "pink";
  if (c === "purple") return "purple";
  if (c === "cyan") return "cyan";
  if (c === "orange") return "orange";

  if (c.includes("239, 68, 68") || c.startsWith("#ef4") || c.startsWith("#dc2") || c.includes("red")) return "red";
  if (c.includes("16, 185, 129") || c.startsWith("#10b") || c.includes("green") || c.startsWith("#059")) return "green";
  if (c.includes("6, 182, 212") || c.startsWith("#06b") || c.startsWith("#089") || c.includes("cyan")) return "cyan";
  if (c.includes("59, 130, 246") || c.startsWith("#3b8") || c.startsWith("#256") || c.includes("blue")) return "blue";
  if (c.includes("234, 179, 8") || c.startsWith("#eab") || c.includes("yellow")) return "yellow";
  if (c.includes("249, 115, 22") || c.startsWith("#f97") || c.includes("orange")) return "orange";
  if (c.includes("168, 85, 247") || c.startsWith("#a85") || c.includes("purple")) return "purple";
  if (c.includes("236, 72, 153") || c.startsWith("#ec4") || c.includes("pink")) return "pink";
  if (c.includes("107, 114, 128") || c.startsWith("#6b7") || c.includes("grey") || c.includes("gray")) return "grey";

  return "cyan";
}

/**
 * Tracks the native tab groups that Labeler created with `chrome.tabs.group`.
 * Labeler only restyles or ungroups these groups and never touches groups the user made.
 * The IDs persist in `chrome.storage.session` because the MV3 service worker can be
 * suspended at any time and lose its in-memory state. Tab group IDs are valid only for
 * the browser session, which matches the lifetime of session storage.
 */
const OWNED_GROUPS_KEY = "labeler_owned_tab_groups";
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
async function syncTab(tab: chrome.tabs.Tab): Promise<void> {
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

  const configs = await getConfigurations();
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

    // 2. Ensure content script is running in tabs that were opened before extension load
    if (typeof chrome !== "undefined" && chrome.scripting && tab.id) {
      try {
        // Skip when the manifest (or an earlier sync) already loaded content.js in this tab.
        const [probe] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => (globalThis as { __labelerContentLoaded?: boolean }).__labelerContentLoaded === true,
        });
        if (probe?.result !== true) {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ["content.js"],
          });
        }
      } catch {
        // Tab may already have content script or restricted
      }
    }
  } else {
    // If no tab action is active, take the tab out of Labeler's own group
    await ungroupIfOwned(tab);
  }
}

// Synchronize all open tabs
async function syncAllTabs(): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.tabs) return;
  try {
    const tabs = await chrome.tabs.query({});
    for (const t of tabs) {
      await syncTab(t);
    }
  } catch (err) {
    console.warn("[Labeler] Sync all tabs:", err);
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
}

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

interface RawConfig {
  id?: string;
  name?: string;
  isActive?: boolean;
  enabled?: boolean;
  triggers?: Array<{ type?: string; pattern?: string; match?: string; matchType?: string }>;
  actions?: Array<{
    type?: string;
    text?: string;
    content?: string;
    color?: string;
    mode?: string;
    groupTab?: boolean;
  }>;
}

async function getStoredConfigs(): Promise<RawConfig[]> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) return [];
  try {
    const data = (await chrome.storage.local.get(["configurations", "labeler_rules"])) as Record<
      string,
      unknown
    >;
    const raw = data.configurations || data.labeler_rules;
    if (Array.isArray(raw)) return raw as RawConfig[];
    if (raw && typeof raw === "object") {
      const obj = raw as Record<string, unknown>;
      const list = obj.configurations || obj.labels;
      if (Array.isArray(list)) return list as RawConfig[];
    }
  } catch {
    // Ignore
  }
  return [];
}

function matchHost(pattern: string, host: string): boolean {
  let target = (pattern || "").toLowerCase().trim();
  target = target.replace(/^https?:\/\//i, "").replace(/\/.*$/, "").replace(/:\d+$/, "");
  const current = (host || "").toLowerCase().trim().replace(/:\d+$/, "");

  if (target === "*" || target === "") return true;
  if (target.includes("*")) {
    const escaped = target.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    return new RegExp(`^${escaped}$`, "i").test(current);
  }
  return (
    current === target ||
    current === `www.${target}` ||
    target === `www.${current}` ||
    current.endsWith("." + target)
  );
}

/**
 * Evaluates tab URL and synchronizes native Chrome Tab Groups and content scripts.
 */
async function syncTab(tab: chrome.tabs.Tab): Promise<void> {
  if (!tab || !tab.id || !tab.url) return;
  const url = tab.url;

  // Skip browser internal and extension pages
  if (
    url.startsWith("chrome://") ||
    url.startsWith("chrome-extension://") ||
    url.startsWith("edge://") ||
    url.startsWith("about:") ||
    url.startsWith("view-source:")
  ) {
    return;
  }

  let hostname = "";
  try {
    hostname = new URL(url).hostname;
  } catch {
    return;
  }

  const configs = await getStoredConfigs();
  let matchingTabAction: { text: string; color: string; groupTab: boolean } | null = null;

  for (const conf of configs) {
    if (conf.isActive === false || conf.enabled === false) continue;
    const triggers = conf.triggers || [];
    const isMatch =
      triggers.length === 0 ||
      triggers.some((t) => matchHost(t.pattern || t.match || "", hostname));

    if (isMatch && conf.actions) {
      for (const act of conf.actions) {
        if (act.type === "tab" || act.type === "tab_title") {
          matchingTabAction = {
            text: act.text || act.content || conf.name || "Tab",
            color: act.color || "cyan",
            groupTab: Boolean(act.groupTab),
          };
          break;
        }
      }
      if (matchingTabAction) break;
    }
  }

  if (matchingTabAction) {
    // 1. Native Chrome Tab Grouping & Coloring (ONLY if user enabled groupTab)
    if (matchingTabAction.groupTab && typeof chrome !== "undefined" && chrome.tabGroups && chrome.tabs) {
      try {
        const tabId = tab.id;
        const groupColor = mapToChromeTabGroupColor(matchingTabAction.color);
        let groupId = tab.groupId;
        if (
          !groupId ||
          groupId === -1 ||
          groupId === chrome.tabGroups.TAB_GROUP_ID_NONE
        ) {
          groupId = await chrome.tabs.group({ tabIds: [tabId] });
        }
        await chrome.tabGroups.update(groupId, {
          title: matchingTabAction.text,
          color: groupColor,
        });
      } catch (err) {
        console.warn("[Labeler] Tab group update:", err);
      }
    } else if (!matchingTabAction.groupTab && typeof chrome !== "undefined" && chrome.tabs && tab.id) {
      // If groupTab is disabled, ensure tab is not in a group
      try {
        if (
          tab.groupId &&
          tab.groupId !== -1 &&
          tab.groupId !== (chrome.tabGroups?.TAB_GROUP_ID_NONE ?? -1)
        ) {
          await chrome.tabs.ungroup(tab.id);
        }
      } catch {
        // Ignore
      }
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
    // If no tab action is active, ungroup tab if it's currently grouped
    if (typeof chrome !== "undefined" && chrome.tabs && tab.id) {
      try {
        if (
          tab.groupId &&
          tab.groupId !== -1 &&
          tab.groupId !== (chrome.tabGroups?.TAB_GROUP_ID_NONE ?? -1)
        ) {
          await chrome.tabs.ungroup(tab.id);
        }
      } catch {
        // Ignore ungroup failure
      }
    }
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
  // Listen for tab navigation and URL updates
  chrome.tabs?.onUpdated?.addListener((_tabId, changeInfo, tab) => {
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

  // Re-evaluate tabs when rules are updated in storage
  chrome.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName === "local" && (changes.configurations || changes.labeler_rules)) {
      void syncAllTabs();
    }
  });
}

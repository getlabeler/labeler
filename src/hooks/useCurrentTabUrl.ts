import { useEffect, useState } from "react";
import { currentTabWindowFromSearch, watchCurrentTabUrl, type CurrentTabApi } from "../services/current-tab";

/**
 * URL of the current page (active tab of the side panel's window), kept live across
 * tab switches and URL changes. Returns null outside the extension (dev, Storybook).
 */
export function useCurrentTabUrl(): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.tabs?.query || !chrome.windows?.getCurrent) return;
    const windowId = currentTabWindowFromSearch(window.location.search);
    return watchCurrentTabUrl(chrome as unknown as CurrentTabApi, { windowId }, setUrl);
  }, []);

  return url;
}

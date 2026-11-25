import { useEffect, useState } from "react";
import { requestHostAccess, watchHostAccess, type HostAccessApi } from "../services/host-access";

function permissionsApi(): HostAccessApi | null {
  const permissions = typeof chrome === "undefined" ? undefined : chrome.permissions;
  if (
    !permissions?.contains ||
    !permissions.request ||
    !permissions.onAdded?.addListener ||
    !permissions.onRemoved?.addListener
  ) {
    return null;
  }
  return chrome as unknown as HostAccessApi;
}

/**
 * Whether Labeler may run on all websites. `missing` is false until the check finishes
 * and outside the extension (dev, Storybook). `grant` must run in a click handler.
 */
export function useHostAccess(): { missing: boolean; grant: () => void } {
  const [granted, setGranted] = useState(true);

  useEffect(() => {
    const api = permissionsApi();
    if (!api) return;
    return watchHostAccess(api, setGranted);
  }, []);

  const grant = () => {
    const api = permissionsApi();
    if (api) void requestHostAccess(api);
  };

  return { missing: !granted, grant };
}

/**
 * Host access: whether Labeler may run on every site (`<all_urls>`).
 *
 * Firefox 127+ lets the user decline or revoke host access. Without it the content
 * script never runs and no indicator shows. The side panel watches this state and asks
 * for access again. Chrome grants access at install, so it normally reports `true`.
 */

type PermissionsEvent = { addListener(fn: () => void): void; removeListener(fn: () => void): void };

/** The `chrome.permissions` subset this module uses. */
export interface HostAccessApi {
  permissions: {
    contains(p: chrome.permissions.Permissions): Promise<boolean>;
    request(p: chrome.permissions.Permissions): Promise<boolean>;
    onAdded: PermissionsEvent;
    onRemoved: PermissionsEvent;
  };
}

export const ALL_SITES: chrome.permissions.Permissions = { origins: ['<all_urls>'] };

/**
 * Calls `onChange` with the current host access, then again whenever a permission is
 * added or removed. Failures report `true`, so a broken API never shows a false alarm.
 * Returns an unsubscribe function.
 */
export function watchHostAccess(api: HostAccessApi, onChange: (granted: boolean) => void): () => void {
  let stopped = false;
  let seq = 0;
  const check = () => {
    const mine = ++seq;
    api.permissions
      .contains(ALL_SITES)
      .catch(() => true)
      .then((granted) => {
        if (!stopped && mine === seq) onChange(granted);
      });
  };
  api.permissions.onAdded.addListener(check);
  api.permissions.onRemoved.addListener(check);
  check();
  return () => {
    stopped = true;
    api.permissions.onAdded.removeListener(check);
    api.permissions.onRemoved.removeListener(check);
  };
}

/**
 * Asks the user for access to all sites. Call it directly from a click handler:
 * Firefox accepts the request only during a user gesture.
 */
export async function requestHostAccess(api: HostAccessApi): Promise<boolean> {
  try {
    return await api.permissions.request(ALL_SITES);
  } catch (error) {
    console.warn('[Labeler] Host access request failed:', error);
    return false;
  }
}

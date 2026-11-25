import { describe, expect, test } from 'bun:test';
import { requestHostAccess, watchHostAccess, type HostAccessApi } from './host-access';

type Listener = () => void;

function fakeApi(initial: boolean, grantOnRequest = true) {
  let granted = initial;
  const added: Listener[] = [];
  const removed: Listener[] = [];
  const requests: unknown[] = [];
  const api: HostAccessApi = {
    permissions: {
      contains: async () => granted,
      request: async (p) => {
        requests.push(p);
        if (grantOnRequest) {
          granted = true;
          added.forEach((l) => l());
        }
        return grantOnRequest;
      },
      onAdded: { addListener: (l) => added.push(l), removeListener: (l) => added.splice(added.indexOf(l), 1) },
      onRemoved: { addListener: (l) => removed.push(l), removeListener: (l) => removed.splice(removed.indexOf(l), 1) },
    },
  };
  const revoke = () => {
    granted = false;
    removed.forEach((l) => l());
  };
  return { api, requests, revoke, added, removed };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('watchHostAccess', () => {
  test('reports access when <all_urls> is granted', async () => {
    const { api } = fakeApi(true);
    const seen: boolean[] = [];
    watchHostAccess(api, (v) => seen.push(v));
    await flush();
    expect(seen).toEqual([true]);
  });

  test('reports missing access, then reports the change when the user revokes or grants it', async () => {
    const { api, revoke } = fakeApi(true);
    const seen: boolean[] = [];
    watchHostAccess(api, (v) => seen.push(v));
    await flush();
    revoke();
    await flush();
    await requestHostAccess(api);
    await flush();
    expect(seen).toEqual([true, false, true]);
  });

  test('stops listening after cleanup', async () => {
    const { api, added, removed } = fakeApi(false);
    const stop = watchHostAccess(api, () => {});
    stop();
    expect(added.length).toBe(0);
    expect(removed.length).toBe(0);
  });
});

describe('requestHostAccess', () => {
  test('requests the <all_urls> origin and returns the result', async () => {
    const { api, requests } = fakeApi(false, false);
    expect(await requestHostAccess(api)).toBe(false);
    expect(requests).toEqual([{ origins: ['<all_urls>'] }]);
  });

  test('returns false when the request throws', async () => {
    const { api } = fakeApi(false);
    api.permissions.request = async () => {
      throw new Error('not a user gesture');
    };
    expect(await requestHostAccess(api)).toBe(false);
  });
});

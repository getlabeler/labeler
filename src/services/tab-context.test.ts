import { describe, it, expect } from "bun:test";
import { requestTabContext, type TabQueryApi } from "./tab-context";
import type { TabContextDraft } from "../engine/tab-context";

const DRAFT: TabContextDraft = {
  triggers: [{ type: "domain", pattern: "app.labeler.test", matchType: "exact" }],
  extractions: [],
  transformations: [],
};

describe("requestTabContext", () => {
  it("returns unavailable for browser-internal URLs without messaging or injecting", async () => {
    let messaged = false;
    let injected = false;
    const api: TabQueryApi = {
      tabs: {
        query: async () => [],
        sendMessage: () => {
          messaged = true;
        },
      },
      scripting: {
        executeScript: async () => {
          injected = true;
          return [{ result: false }];
        },
      },
    };

    const res = await requestTabContext(1, 1, DRAFT, "chrome://extensions", api);
    expect(res.state).toBe("unavailable");
    expect(messaged).toBe(false);
    expect(injected).toBe(false);
  });

  it("injects content.js on demand and retries once when an open tab has no receiver yet", async () => {
    let loaded = false;
    const fileInjections: string[][] = [];
    let attempts = 0;

    const api: TabQueryApi = {
      runtime: { lastError: undefined },
      tabs: {
        query: async () => [],
        sendMessage: (_tabId, _message, callback) => {
          attempts++;
          if (!loaded) {
            api.runtime!.lastError = {
              message: "Could not establish connection. Receiving end does not exist.",
            };
            callback?.(undefined);
            return;
          }
          api.runtime!.lastError = undefined;
          callback?.({
            type: "labeler/tab-context-response",
            requestId: 42,
            state: "ready",
            variables: [],
          });
        },
      },
      scripting: {
        executeScript: async (details) => {
          if (details.files) {
            fileInjections.push(details.files);
            loaded = true;
            return [{ result: undefined }];
          }
          return [{ result: loaded }];
        },
      },
    };

    const res = await requestTabContext(7, 42, DRAFT, "http://app.labeler.test/", api);
    expect(res.state).toBe("ready");
    expect(attempts).toBe(2);
    expect(fileInjections).toEqual([["content.js"]]);
  });

  it("returns unavailable when on-demand injection fails (e.g. restricted page)", async () => {
    let attempts = 0;
    const api: TabQueryApi = {
      runtime: { lastError: undefined },
      tabs: {
        query: async () => [],
        sendMessage: (_tabId, _message, callback) => {
          attempts++;
          api.runtime!.lastError = {
            message: "Could not establish connection. Receiving end does not exist.",
          };
          callback?.(undefined);
        },
      },
      scripting: {
        executeScript: async () => {
          throw new Error("Cannot access a chrome:// URL");
        },
      },
    };

    const res = await requestTabContext(7, 43, DRAFT, "https://chromewebstore.google.com/", api);
    expect(res.state).toBe("unavailable");
    expect(attempts).toBe(1);
  });

  it("skips non-evaluable schemes such as view-source: and empty URLs without messaging or injecting", async () => {
    let called = false;
    const api: TabQueryApi = {
      tabs: {
        query: async () => [],
        sendMessage: () => {
          called = true;
        },
      },
      scripting: {
        executeScript: async () => {
          called = true;
          return [{ result: false }];
        },
      },
    };

    expect((await requestTabContext(1, 1, DRAFT, "view-source:https://example.test", api)).state).toBe("unavailable");
    expect((await requestTabContext(1, 2, DRAFT, "", api)).state).toBe("unavailable");
    expect(called).toBe(false);
  });

  it("does not inject content.js when sendMessage fails for a reason other than a missing receiver", async () => {
    let injected = false;
    const api: TabQueryApi = {
      runtime: { lastError: undefined },
      tabs: {
        query: async () => [],
        sendMessage: (_tabId, _message, callback) => {
          api.runtime!.lastError = { message: "The message port closed before a response was received." };
          callback?.(undefined);
        },
      },
      scripting: {
        executeScript: async () => {
          injected = true;
          return [{ result: false }];
        },
      },
    };

    const res = await requestTabContext(7, 44, DRAFT, "http://app.labeler.test/", api);
    expect(res.state).toBe("unavailable");
    expect(injected).toBe(false);
  });
});

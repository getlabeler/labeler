import { describe, it, expect } from "bun:test";
import { ensureContentScript, type ScriptingApi } from "./content-injection";

describe("ensureContentScript", () => {
  it("returns false when scripting API is unavailable", async () => {
    expect(await ensureContentScript(1, undefined)).toBe(false);
  });

  it("coalesces concurrent calls for the same tab into a single probe and injection", async () => {
    let probes = 0;
    let injections = 0;
    let resolveProbe!: (v: Array<{ result?: unknown }>) => void;

    const scripting: ScriptingApi = {
      executeScript: (details) => {
        if (details.files) {
          injections++;
          return Promise.resolve([{ result: undefined }]);
        }
        probes++;
        return new Promise((resolve) => {
          resolveProbe = resolve;
        });
      },
    };

    const p1 = ensureContentScript(42, scripting);
    const p2 = ensureContentScript(42, scripting);
    const p3 = ensureContentScript(42, scripting);

    resolveProbe([{ result: false }]);
    const results = await Promise.all([p1, p2, p3]);

    expect(results).toEqual([true, true, true]);
    expect(probes).toBe(1);
    expect(injections).toBe(1);
  });

  it("recovers cleanly after a synchronous throw from executeScript (does not poison inFlight)", async () => {
    let callCount = 0;
    const scripting: ScriptingApi = {
      executeScript: (details) => {
        callCount++;
        if (callCount === 1) {
          throw new Error("sync failure");
        }
        if (details.files) {
          return Promise.resolve([{ result: undefined }]);
        }
        return Promise.resolve([{ result: false }]);
      },
    };

    expect(await ensureContentScript(99, scripting)).toBe(false);
    // Subsequent call for the same tab must NOT receive the cached false promise.
    expect(await ensureContentScript(99, scripting)).toBe(true);
    expect(callCount).toBe(3); // 1 sync throw + 1 probe + 1 file injection
  });

  it("recovers cleanly after an async rejection from executeScript", async () => {
    let shouldFail = true;
    const scripting: ScriptingApi = {
      executeScript: async (details) => {
        if (shouldFail) throw new Error("Cannot access page");
        return details.files ? [{ result: undefined }] : [{ result: false }];
      },
    };

    expect(await ensureContentScript(100, scripting)).toBe(false);
    shouldFail = false;
    expect(await ensureContentScript(100, scripting)).toBe(true);
  });
});

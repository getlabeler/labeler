import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import {
  PUBLISH_CONFIGURATIONS_MESSAGE,
  VALIDATED_COPY_KEY,
  VALIDATED_COPY_VERSION,
  hasConfigurationShape,
  onValidatedCopyChange,
  readCopyValue,
  readValidatedCopy,
  requestValidatedCopy,
} from "./validated-copy";
import type { Configuration } from "../schema/configuration";
import { LIBRARY_KEY } from "../schema/values";

type ChangeListener = (changes: Record<string, { newValue?: unknown }>, area: string) => void;

const g = globalThis as unknown as { chrome?: unknown };
const savedChrome = g.chrome;

let stored: Record<string, unknown> = {};
let getError: unknown = null;
let listeners: ChangeListener[] = [];
let sent: unknown[] = [];
let sendResult: () => Promise<unknown> = async () => ({ ok: true });
let warn: ReturnType<typeof spyOn>;

beforeEach(() => {
  stored = {};
  getError = null;
  listeners = [];
  sent = [];
  sendResult = async () => ({ ok: true });
  warn = spyOn(console, "warn").mockImplementation(() => {});
  g.chrome = {
    runtime: {
      id: "test-extension",
      sendMessage: (msg: unknown) => {
        sent.push(msg);
        return sendResult();
      },
    },
    storage: {
      local: {
        get: async (key: string) => {
          if (getError) throw getError;
          return { [key]: stored[key] };
        },
      },
      onChanged: {
        addListener: (fn: ChangeListener) => listeners.push(fn),
        removeListener: (fn: ChangeListener) => (listeners = listeners.filter((l) => l !== fn)),
      },
    },
  };
});

afterEach(() => {
  warn.mockRestore();
  if (savedChrome === undefined) delete g.chrome;
  else g.chrome = savedChrome;
});

const valid: Configuration = {
  id: "a",
  name: "A",
  enabled: true,
  triggers: [{ type: "host", pattern: "a.test" }],
  extractions: [],
  transformations: [],
  actions: [],
};

describe("hasConfigurationShape", () => {
  it("accepts an object with a string id and array fields", () => {
    expect(hasConfigurationShape(valid)).toBe(true);
    expect(hasConfigurationShape({ id: "minimal" })).toBe(true);
  });

  it.each([
    ["null", null],
    ["a number", 42],
    ["an array", [valid]],
    ["no id", { name: "x" }],
    ["a number id", { id: 1 }],
    ["triggers not an array", { id: "x", triggers: "a" }],
    ["actions not an array", { id: "x", actions: {} }],
  ])("rejects %s", (_label, value) => {
    expect(hasConfigurationShape(value)).toBe(false);
  });
});

describe("readCopyValue", () => {
  it("uses VALIDATED_COPY_VERSION = 2", () => {
    expect(VALIDATED_COPY_VERSION).toBe(2);
  });

  it("returns the configurations of a current copy", () => {
    expect(readCopyValue({ version: VALIDATED_COPY_VERSION, configurations: [valid] })).toEqual([valid]);
  });

  it.each([
    ["missing", undefined],
    ["older v1 copy", { version: 1, configurations: [valid] }],
    ["a newer version", { version: 3, configurations: [valid] }],
    ["no configurations array", { version: VALIDATED_COPY_VERSION, configurations: "x" }],
    ["a string", "copy"],
  ])("returns null for %s", (_label, value) => {
    expect(readCopyValue(value)).toBeNull();
  });

  it("skips and logs malformed items, keeps the rest in order", () => {
    const second: Configuration = { ...valid, id: "b" };
    expect(
      readCopyValue({ version: VALIDATED_COPY_VERSION, configurations: [valid, 42, { id: "bad", triggers: 1 }, second] })
    ).toEqual([valid, second]);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(String(warn.mock.calls[0][0])).toContain("index 1");
  });
});

describe("readValidatedCopy", () => {
  it("reads the copy from chrome.storage.local", async () => {
    stored[VALIDATED_COPY_KEY] = { version: VALIDATED_COPY_VERSION, configurations: [valid] };
    expect(await readValidatedCopy()).toEqual([valid]);
  });

  it("returns null when there is no copy", async () => {
    expect(await readValidatedCopy()).toBeNull();
  });

  it("returns [] and does not throw when storage fails", async () => {
    getError = new Error("disk full");
    expect(await readValidatedCopy()).toEqual([]);
  });

  it("returns [] when the extension context is invalidated", async () => {
    getError = new Error("Extension context invalidated.");
    expect(await readValidatedCopy()).toEqual([]);
  });
});

describe("requestValidatedCopy", () => {
  it("sends the publish message", () => {
    requestValidatedCopy();
    expect(sent).toEqual([{ type: PUBLISH_CONFIGURATIONS_MESSAGE }]);
  });

  it("does not throw when the background cannot answer", async () => {
    sendResult = () => Promise.reject(new Error("Could not establish connection"));
    expect(() => requestValidatedCopy([])).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
  });

  it("does not throw when sendMessage itself throws", () => {
    (g.chrome as { runtime: { sendMessage: () => never } }).runtime.sendMessage = () => {
      throw new Error("Extension context invalidated.");
    };
    expect(() => requestValidatedCopy()).not.toThrow();
  });
});

describe("onValidatedCopyChange", () => {
  it("calls back with the new configurations of a current copy", () => {
    const calls: unknown[] = [];
    onValidatedCopyChange((c) => calls.push(c));
    listeners[0](
      { [VALIDATED_COPY_KEY]: { newValue: { version: VALIDATED_COPY_VERSION, configurations: [valid] } } },
      "local"
    );
    expect(calls).toEqual([[valid]]);
  });

  it("ignores other keys and other storage areas", () => {
    const calls: unknown[] = [];
    onValidatedCopyChange((c) => calls.push(c));
    listeners[0]({ [LIBRARY_KEY]: { newValue: { schemaVersion: 1, configurations: [valid] } } }, "local");
    listeners[0](
      { [VALIDATED_COPY_KEY]: { newValue: { version: VALIDATED_COPY_VERSION, configurations: [valid] } } },
      "sync"
    );
    expect(calls).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("renders nothing and asks for a new copy when the copy is removed or has another version", () => {
    const calls: unknown[] = [];
    onValidatedCopyChange((c) => calls.push(c));
    listeners[0]({ [VALIDATED_COPY_KEY]: { newValue: undefined } }, "local");
    listeners[0]({ [VALIDATED_COPY_KEY]: { newValue: { version: 1, configurations: [] } } }, "local");
    expect(calls).toEqual([[], []]);
    expect(sent).toHaveLength(2);
  });

  it("returns an unsubscribe function", () => {
    const off = onValidatedCopyChange(() => {});
    expect(listeners).toHaveLength(1);
    off();
    expect(listeners).toHaveLength(0);
  });
});

describe("review finding 7: array entries", () => {
  it("rejects an item whose trigger, extraction, transformation or action entries are not objects", () => {
    for (const field of ["triggers", "extractions", "transformations", "actions"]) {
      expect(hasConfigurationShape({ id: "x", [field]: [null] })).toBe(false);
      expect(hasConfigurationShape({ id: "x", [field]: ["text"] })).toBe(false);
      expect(hasConfigurationShape({ id: "x", [field]: [{}] })).toBe(true);
    }
  });
});

describe("review finding: a lost publish request", () => {
  it("tries again when the background cannot answer, then stops", async () => {
    let attempts = 0;
    sendResult = () => {
      attempts++;
      return Promise.reject(new Error("Could not establish connection. Receiving end does not exist."));
    };
    requestValidatedCopy([1, 1]);
    await new Promise((r) => setTimeout(r, 30));
    expect(attempts).toBe(3);
  });

  it("does not try again after an answer", async () => {
    let attempts = 0;
    sendResult = async () => {
      attempts++;
      return { ok: true };
    };
    requestValidatedCopy([1, 1]);
    await new Promise((r) => setTimeout(r, 30));
    expect(attempts).toBe(1);
  });
});

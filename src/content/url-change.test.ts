import { describe, it, expect, beforeEach } from "bun:test";
import { watchUrlChanges, URL_CHANGED_MESSAGE, type UrlChangeEnvironment } from "./url-change";

type MessageListener = (message: unknown) => void;

interface FakeEnv {
  env: UrlChangeEnvironment;
  win: EventTarget;
  navigation: EventTarget;
  messageListeners: Set<MessageListener>;
  setHref(href: string): void;
  sendMessage(message: unknown): void;
}

function makeEnv(options: { withNavigation?: boolean; withRuntime?: boolean } = {}): FakeEnv {
  const { withNavigation = true, withRuntime = true } = options;
  let href = "http://spa.labeler.test/dashboard";
  const win = new EventTarget();
  const navigation = new EventTarget();
  const messageListeners = new Set<MessageListener>();

  const env: UrlChangeEnvironment = {
    window: win,
    navigation: withNavigation ? navigation : undefined,
    onMessage: withRuntime
      ? {
          addListener: (fn: MessageListener) => {
            messageListeners.add(fn);
          },
          removeListener: (fn: MessageListener) => {
            messageListeners.delete(fn);
          },
        }
      : undefined,
    getHref: () => href,
  };

  return {
    env,
    win,
    navigation,
    messageListeners,
    setHref: (next) => {
      href = next;
    },
    sendMessage: (message) => {
      for (const fn of messageListeners) fn(message);
    },
  };
}

describe("watchUrlChanges", () => {
  let calls: string[];
  const onChange = (href: string) => {
    calls.push(href);
  };

  beforeEach(() => {
    calls = [];
  });

  it("calls onChange once per real URL change from the Navigation API (currententrychange)", () => {
    const f = makeEnv();
    watchUrlChanges(onChange, f.env);

    f.setHref("http://spa.labeler.test/org/alpha/env/prod");
    f.navigation.dispatchEvent(new Event("currententrychange"));
    // navigatesuccess follows currententrychange for the same navigation: no second call.
    f.navigation.dispatchEvent(new Event("navigatesuccess"));

    expect(calls).toEqual(["http://spa.labeler.test/org/alpha/env/prod"]);
  });

  it("does not call onChange for events where the URL did not change", () => {
    const f = makeEnv();
    watchUrlChanges(onChange, f.env);

    f.navigation.dispatchEvent(new Event("currententrychange"));
    f.navigation.dispatchEvent(new Event("navigatesuccess"));
    f.win.dispatchEvent(new Event("popstate"));
    f.win.dispatchEvent(new Event("hashchange"));
    f.sendMessage({ type: URL_CHANGED_MESSAGE });

    expect(calls).toEqual([]);
  });

  it("dedupes the same URL change reported by several sources", () => {
    const f = makeEnv();
    watchUrlChanges(onChange, f.env);

    f.setHref("http://spa.labeler.test/org/beta/env/staging");
    f.navigation.dispatchEvent(new Event("currententrychange"));
    f.sendMessage({ type: URL_CHANGED_MESSAGE });
    f.win.dispatchEvent(new Event("popstate"));

    expect(calls).toEqual(["http://spa.labeler.test/org/beta/env/staging"]);
  });

  it("detects popstate and hashchange URL changes", () => {
    const f = makeEnv({ withNavigation: false, withRuntime: false });
    watchUrlChanges(onChange, f.env);

    f.setHref("http://spa.labeler.test/org/alpha/env/prod");
    f.win.dispatchEvent(new Event("popstate"));
    f.setHref("http://spa.labeler.test/org/alpha/env/prod#details");
    f.win.dispatchEvent(new Event("hashchange"));

    expect(calls).toEqual([
      "http://spa.labeler.test/org/alpha/env/prod",
      "http://spa.labeler.test/org/alpha/env/prod#details",
    ]);
  });

  it("falls back to the background url-changed message when the Navigation API is missing", () => {
    const f = makeEnv({ withNavigation: false });
    watchUrlChanges(onChange, f.env);

    f.setHref("http://spa.labeler.test/org/gamma/env/dev");
    f.sendMessage({ type: URL_CHANGED_MESSAGE });

    expect(calls).toEqual(["http://spa.labeler.test/org/gamma/env/dev"]);
  });

  it("ignores unrelated runtime messages", () => {
    const f = makeEnv({ withNavigation: false });
    watchUrlChanges(onChange, f.env);

    f.setHref("http://spa.labeler.test/org/gamma/env/dev");
    f.sendMessage({ type: "something-else" });
    f.sendMessage(null);
    f.sendMessage("labeler:url-changed-ish");

    expect(calls).toEqual([]);
  });

  it("reports each change in a sequence A -> B -> A", () => {
    const f = makeEnv();
    watchUrlChanges(onChange, f.env);

    f.setHref("http://spa.labeler.test/org/alpha/env/prod");
    f.navigation.dispatchEvent(new Event("currententrychange"));
    f.setHref("http://spa.labeler.test/dashboard");
    f.navigation.dispatchEvent(new Event("currententrychange"));

    expect(calls).toEqual(["http://spa.labeler.test/org/alpha/env/prod", "http://spa.labeler.test/dashboard"]);
  });

  it("dispose removes every listener", () => {
    const f = makeEnv();
    const stop = watchUrlChanges(onChange, f.env);
    expect(f.messageListeners.size).toBe(1);

    stop();
    expect(f.messageListeners.size).toBe(0);

    f.setHref("http://spa.labeler.test/org/alpha/env/prod");
    f.navigation.dispatchEvent(new Event("currententrychange"));
    f.navigation.dispatchEvent(new Event("navigatesuccess"));
    f.win.dispatchEvent(new Event("popstate"));
    f.win.dispatchEvent(new Event("hashchange"));
    f.sendMessage({ type: URL_CHANGED_MESSAGE });

    expect(calls).toEqual([]);
  });

  it("does not let an onChange error escape into the page event dispatch", () => {
    const f = makeEnv();
    let attempts = 0;
    watchUrlChanges(() => {
      attempts++;
      throw new Error("boom");
    }, f.env);

    f.setHref("http://spa.labeler.test/org/alpha/env/prod");
    expect(() => f.navigation.dispatchEvent(new Event("currententrychange"))).not.toThrow();
    expect(attempts).toBe(1);
  });
});

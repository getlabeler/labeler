import type { PageDataKind, PageDataReader } from "../engine/context/page-context";
import type { ReferencedKeys } from "../engine/pipeline/watched-keys";
import { isExtensionContextInvalidated } from "../services/context-invalidation";

/**
 * Live values (specs/02-extract/live-values/spec.md): checks the watched cookie, web
 * storage and meta keys while the tab is visible, and the page title when it changes, and asks
 * for a new evaluation when one changes.
 * It never patches page functions: it only polls with the key-scoped reader and listens
 * to `visibilitychange` and `storage` events.
 */

export const LIVE_CHECK_INTERVAL_MS = 1000;

const KINDS: readonly PageDataKind[] = ["cookie", "localStorage", "sessionStorage", "metaName", "metaProperty", "title"];

/** The page title is checked on a title change, never by the timer alone (title spec rule 6). */
const isTimedKind = (kind: PageDataKind) => kind !== "title";

/** The kinds that a `storage` event can report. */
const isStorageKind = (kind: PageDataKind) => kind === "localStorage" || kind === "sessionStorage";

export interface LiveValueWatcherDeps {
  /** A fresh reader for one check (no cache between checks). */
  createReader: () => PageDataReader;
  /** Runs a full evaluation. The watcher calls `update` again from that evaluation. */
  onChange: () => void | Promise<void>;
  doc?: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;
  win?: Pick<Window, "addEventListener" | "removeEventListener">;
  timers?: {
    setInterval: (fn: () => void, ms: number) => unknown;
    clearInterval: (handle: unknown) => void;
  };
  intervalMs?: number;
}

export interface LiveValueWatcher {
  /**
   * Sets the watched keys after an evaluation. `baseline` gives the value that the evaluation
   * used for a key (undefined when it did not read it; the watcher then reads it now).
   */
  update(keys: ReferencedKeys, baseline?: (kind: PageDataKind, key: string) => string | null | undefined): void;
  /** Reads each watched key once and runs `onChange` when a value differs. */
  check(): void;
  /**
   * The page's own title changed. Runs one check at once when the title is watched, also while
   * the tab is hidden (the tab strip shows the title). Does nothing when it is not watched.
   */
  titleChanged(): void;
  /** Removes the timer and the listeners. */
  stop(): void;
  /** For tests: true while the interval timer runs. */
  isTimerRunning(): boolean;
}

function safeRead(reader: PageDataReader, kind: PageDataKind, key: string): string | null {
  try {
    return reader[kind](key);
  } catch {
    return null;
  }
}

export function createLiveValueWatcher(deps: LiveValueWatcherDeps): LiveValueWatcher {
  const doc = deps.doc ?? document;
  const win = deps.win ?? window;
  const timers = deps.timers ?? {
    setInterval: (fn: () => void, ms: number) => setInterval(fn, ms),
    clearInterval: (h: unknown) => clearInterval(h as ReturnType<typeof setInterval>),
  };
  const intervalMs = deps.intervalMs ?? LIVE_CHECK_INTERVAL_MS;

  let watched: Array<{ kind: PageDataKind; key: string; value: string | null }> = [];
  let timer: unknown = null;
  let evaluating = false;
  let stopped = false;

  const visible = () => doc.visibilityState === "visible";

  const syncTimer = () => {
    const shouldRun = !stopped && watched.some((w) => isTimedKind(w.kind)) && visible();
    if (shouldRun && timer === null) timer = timers.setInterval(check, intervalMs);
    if (!shouldRun && timer !== null) {
      timers.clearInterval(timer);
      timer = null;
    }
  };

  function check(): void {
    if (stopped || evaluating || watched.length === 0) return;
    let changed = false;
    try {
      const reader = deps.createReader();
      changed = watched.some((w) => safeRead(reader, w.kind, w.key) !== w.value);
    } catch (err) {
      if (!isExtensionContextInvalidated(err)) {
        console.warn("[Labeler] live values: check failed", err);
      }
      return;
    }
    if (!changed) return;
    evaluating = true;
    Promise.resolve()
      .then(() => deps.onChange())
      .catch((err) => {
        if (!isExtensionContextInvalidated(err)) {
          console.warn("[Labeler] live values: evaluation failed", err);
        }
      })
      .finally(() => {
        evaluating = false;
      });
  }

  const onVisibility = () => {
    if (visible()) check();
    syncTimer();
  };

  const onStorage = (event: Event) => {
    const key = (event as StorageEvent).key;
    // Only web storage can change through a storage event; `key === null` is a clear().
    if (watched.some((w) => isStorageKind(w.kind) && (key === null || w.key === key))) check();
  };

  doc.addEventListener("visibilitychange", onVisibility);
  win.addEventListener("storage", onStorage);

  return {
    update(keys, baseline) {
      let reader: PageDataReader | null = null;
      const next: typeof watched = [];
      for (const kind of KINDS) {
        for (const key of keys[kind]) {
          let value = baseline?.(kind, key);
          if (value === undefined) {
            reader ??= deps.createReader();
            value = safeRead(reader, kind, key);
          }
          next.push({ kind, key, value });
        }
      }
      watched = next;
      syncTimer();
    },
    check,
    titleChanged() {
      if (watched.some((w) => w.kind === "title")) check();
    },
    stop() {
      stopped = true;
      syncTimer();
      doc.removeEventListener?.("visibilitychange", onVisibility);
      win.removeEventListener?.("storage", onStorage);
    },
    isTimerRunning: () => timer !== null,
  };
}

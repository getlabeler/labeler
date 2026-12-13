import type { Configuration } from "../../schema/configuration";
import { PAGE_TITLE_KEY, type PageDataKind, type PageEvaluationContext } from "../context/page-context";
import { metaAttributeOf } from "../extractions/extraction-evaluator";
import { findWinningConfiguration } from "./pipeline-evaluator";

/** Cookie, localStorage, sessionStorage and meta keys, and the page title (specs/02-extract/spec.md rule 6). */
export type ReferencedKeys = Record<PageDataKind, Set<string>>;

export const emptyReferencedKeys = (): ReferencedKeys => ({
  cookie: new Set(),
  localStorage: new Set(),
  sessionStorage: new Set(),
  metaName: new Set(),
  metaProperty: new Set(),
  title: new Set(),
});

/** True when no key of any kind is referenced. */
export function hasNoKeys(keys: ReferencedKeys): boolean {
  return Object.values(keys).every((set) => set.size === 0);
}

/**
 * The cookie, storage, and meta keys that one v1 configuration reads when it runs.
 */
export function referencedKeys(
  config: Configuration,
  into: ReferencedKeys = emptyReferencedKeys()
): ReferencedKeys {
  for (const ext of config.extractions ?? []) {
    switch (ext.type) {
      case "cookie":
        if (ext.key) into.cookie.add(ext.key);
        break;
      case "local-storage":
        if (ext.key) into.localStorage.add(ext.key);
        break;
      case "session-storage":
        if (ext.key) into.sessionStorage.add(ext.key);
        break;
      case "meta":
        if (ext.key) {
          const kind: PageDataKind = metaAttributeOf(ext) === "property" ? "metaProperty" : "metaName";
          into[kind].add(ext.key);
        }
        break;
      case "title":
        into.title.add(PAGE_TITLE_KEY);
        break;
    }
  }
  return into;
}

/**
 * The watched keys for live values (specs/02-extract/live-values/spec.md §1.2):
 * the keys that the applied (winning) configuration references in its extractions.
 */
export function watchedKeys(
  configs: readonly Configuration[],
  ctx: PageEvaluationContext
): ReferencedKeys {
  const keys = emptyReferencedKeys();
  const winner = findWinningConfiguration(configs, ctx);
  if (winner) referencedKeys(winner, keys);
  return keys;
}

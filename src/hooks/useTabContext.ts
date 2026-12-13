import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  TabContextDraft,
  TabContextState,
  TabContextVariable,
  StepInputsSnapshot,
} from "../engine/tab-context";
import { useCurrentTabUrl } from "./useCurrentTabUrl";
import { getActiveTabInfo, requestTabContext } from "../services/tab-context";

export interface TabContextHookResult {
  state: TabContextState;
  variables: TabContextVariable[];
  variablesMap: Record<string, string | undefined>;
  /**
   * The latest response with the draft and tab URL of its request. It stays while a
   * refresh loads; use `currentStepInputs` to read only the step inputs that still apply.
   */
  snapshot?: StepInputsSnapshot;
  /** The URL of the active tab now, from the tab watcher. Compare it with `snapshot.url`. */
  tabUrl?: string | null;
  url?: string;
  reason?: string;
  refresh: () => void;
}

/**
 * Live Tab Context hook for configuration and action editors.
 * (specs/06-user-interface/tab-context/spec.md rules 1-6).
 * Debounces draft trigger/extraction/transformation changes by 300ms.
 * Memory only; discarded when form closes.
 */
export function useTabContext(draft: TabContextDraft, isFormOpen = true): TabContextHookResult {
  const currentTabUrl = useCurrentTabUrl();
  const [state, setState] = useState<TabContextState>("loading");
  const [variables, setVariables] = useState<TabContextVariable[]>([]);
  const [snapshot, setSnapshot] = useState<StepInputsSnapshot | undefined>(undefined);
  // The request reads the draft from a ref, so a new draft object with the same content
  // (an unrelated re-render) does not restart the debounce (spec rule 5).
  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  });
  const [reason, setReason] = useState<string | undefined>(undefined);
  const [responseUrl, setResponseUrl] = useState<string | undefined>(undefined);

  const requestSeq = useRef(0);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const performFetch = useCallback(async () => {
    if (!isFormOpen) return;
    const requestDraft = draftRef.current;
    const seq = ++requestSeq.current;
    setState("loading");

    const tab = await getActiveTabInfo();
    if (seq !== requestSeq.current) return;

    if (!tab) {
      setState("unavailable");
      setReason("Labeler cannot read this tab.");
      setVariables([]);
      setSnapshot(undefined);
      return;
    }

    const response = await requestTabContext(tab.id, seq, requestDraft, tab.url);
    if (seq !== requestSeq.current) return;

    setState(response.state);
    setResponseUrl(response.url || tab.url);
    setVariables(response.variables || []);
    setSnapshot({ state: response.state, steps: response.steps, draft: requestDraft, url: tab.url });
    setReason(response.reason);
  }, [isFormOpen]);

  const triggersKey = JSON.stringify(draft.triggers);
  const extractionsKey = JSON.stringify(draft.extractions);
  const transformationsKey = JSON.stringify(draft.transformations);

  // Debounced fetch on draft triggers, extractions, transformations, or tab navigation
  useEffect(() => {
    if (!isFormOpen) {
      return;
    }

    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    debounceTimer.current = setTimeout(() => {
      void performFetch();
    }, 300);

    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, [
    isFormOpen,
    currentTabUrl,
    triggersKey,
    extractionsKey,
    transformationsKey,
    performFetch,
  ]);

  const refresh = useCallback(() => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }
    void performFetch();
  }, [performFetch]);

  const variablesMap = useMemo(() => {
    const map: Record<string, string | undefined> = {};
    for (const v of variables) {
      if (v.state === "value") {
        map[v.name] = v.value;
      } else if (v.state === "empty") {
        map[v.name] = "";
      } else {
        map[v.name] = undefined;
      }
    }
    return map;
  }, [variables]);

  return {
    state: isFormOpen ? state : "loading",
    variables: isFormOpen ? variables : [],
    variablesMap: isFormOpen ? variablesMap : {},
    snapshot: isFormOpen ? snapshot : undefined,
    tabUrl: isFormOpen ? currentTabUrl : undefined,
    url: isFormOpen ? responseUrl || currentTabUrl || undefined : undefined,
    reason: isFormOpen ? reason : undefined,
    refresh,
  };
}

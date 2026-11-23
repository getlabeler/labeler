import type { Configuration } from "../../schema/configuration";
import type { Label } from "../../schema/labeler-rules";
import { classifyConfiguration, urlContextFromUrl } from "./pipeline-evaluator";

/** Status of one configuration for a page (specs/06-user-interface/current-tab-view/spec.md §1.3). */
export type ConfigurationStatus = "applied" | "shadowed" | "no-match" | "disabled";

export interface ConfigurationStatusEntry {
  id: string;
  /** 1-based evaluation position (`#N`). */
  position: number;
  status: ConfigurationStatus;
  /** Only on `shadowed`: the applied configuration that hides this one. */
  shadowedBy?: { id: string; position: number };
}

/**
 * Returns one status per configuration, in evaluation order, for the page at `url`.
 * Pure: no chrome.*, DOM or window access. Uses the same matching decision as
 * findWinningConfiguration, so the Applied configuration is always the winner the
 * content script and the background worker pick. Never throws.
 */
export function getConfigurationStatuses(
  configs: readonly (Configuration | Label)[],
  url: string | null | undefined
): ConfigurationStatusEntry[] {
  const ctx = url ? urlContextFromUrl(url) : null;
  let applied: { id: string; position: number } | undefined;

  return configs.map((config, index) => {
    const id = config.id;
    const position = index + 1;
    const match = ctx ? classifyConfiguration(config, ctx) : isDisabled(config) ? "disabled" : "no-match";
    if (match === "disabled") return { id, position, status: "disabled" };
    if (match === "no-match") return { id, position, status: "no-match" };
    if (!applied) {
      applied = { id, position };
      return { id, position, status: "applied" };
    }
    return { id, position, status: "shadowed", shadowedBy: { ...applied } };
  });
}

function isDisabled(config: Configuration | Label): boolean {
  const c = config as Partial<Configuration>;
  return c.isActive === false || c.enabled === false;
}


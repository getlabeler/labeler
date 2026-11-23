import type { Configuration } from "../../schema";

/** Pattern text of one trigger (`pattern`, or the legacy `match`), or "" when it has none. */
export function triggerPattern(trigger: unknown): string {
  const t = trigger as { pattern?: string; match?: string } | undefined;
  return t?.pattern || t?.match || "";
}

/** Pattern of the first trigger, shown on configuration cards and rows. */
export function firstTriggerPattern(config: Pick<Configuration, "triggers">): string {
  return triggerPattern(config.triggers?.[0]);
}

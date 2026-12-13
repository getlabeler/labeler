import type { Configuration, Trigger } from "../../schema";

/** Pattern text of one canonical v1 trigger, or "" when missing. */
export function triggerPattern(trigger: Pick<Trigger, "pattern"> | undefined): string {
  return trigger?.pattern ?? "";
}

/** Pattern of the first trigger, shown on configuration cards and rows. */
export function firstTriggerPattern(config: Pick<Configuration, "triggers">): string {
  return triggerPattern(config.triggers?.[0]);
}

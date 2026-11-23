import type { Configuration } from '../../schema';

/** Configuration ids in the shown (uncommitted) order while a card is lifted. */
export interface ManagementPreview {
  ids: string[];
  /** Identifies the stored list (order and content) the preview was made from. */
  basis: string;
}

/**
 * Order-independent summary of the stored configurations. Any change from another
 * source (rename, toggle, edit) cancels a lift (reordering spec §1.4); order changes
 * are detected by the list from the keys, so a drop in this panel does not cancel the next lift.
 */
export function contentToken(configurations: Configuration[]): string {
  return JSON.stringify([...configurations].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
}

function previewBasis(configurations: Configuration[]): string {
  return JSON.stringify([configurations.map((config) => config.id), contentToken(configurations)]);
}

export function makePreview(ids: string[], configurations: Configuration[]): ManagementPreview {
  return { ids, basis: previewBasis(configurations) };
}

/**
 * The previewed order, or the stored order when there is no preview, the preview was
 * made from another stored list (an external change cancels the lift, so the preview
 * is invalid in the same render), or it does not cover every configuration.
 */
export function shownOrder(configurations: Configuration[], preview: ManagementPreview | null): Configuration[] {
  if (!preview || preview.basis !== previewBasis(configurations)) return configurations;
  if (preview.ids.length !== configurations.length) return configurations;
  const byId = new Map(configurations.map((config) => [config.id, config]));
  const shown = preview.ids.map((id) => byId.get(id));
  return shown.every((config): config is Configuration => config !== undefined) ? shown : configurations;
}

import React, { useEffect, useRef, useState } from 'react';
import type { Configuration } from '../../schema';
import { getConfigurationStatuses } from '../../engine/pipeline/configuration-status';
import { SearchInput } from '../molecules/SearchInput';
import { ConfigurationCard } from './ConfigurationCard';
import { ReorderableList } from './ReorderableList';
import { moveItem, previewOrder, type ReorderState } from './reorderable-list-machine';
import { toActionSummaries } from './action-summary';
import { firstTriggerPattern, triggerPattern } from './trigger-pattern';

export interface ManagementViewProps {
  /** All stored configurations, in evaluation order. */
  configurations: Configuration[];
  /** URL of the current page; null when unknown (status is then No match or Disabled). */
  url: string | null;
  searchQuery: string;
  onSearchChange?: (query: string) => void;
  /** Card to scroll to and highlight (arrival from a shadowed item's "Manage order"). */
  highlightId?: string | null;
  onAddConfiguration?: () => void;
  onOpenConfiguration?: (id: string) => void;
  onClone?: (id: string) => void;
  onDelete?: (id: string) => void;
  onToggleActive?: (id: string) => void;
  /**
   * Called once per drop that changes the order, with every configuration id in the
   * new evaluation order. The consumer saves it in one storage write.
   * Never called while a card is lifted, on cancel, or for a drop at the original position.
   */
  onReorder?: (orderedIds: string[]) => void;
  /** Seeds the reorder interaction state. For stories and static tests only. */
  initialReorderState?: ReorderState;
}

/**
 * Management View (specs/06-user-interface/configuration-management/spec.md). Pure:
 * statuses come from getConfigurationStatuses over the FULL list, so search never
 * changes a card's position or status.
 */
export const ManagementView: React.FC<ManagementViewProps> = ({
  configurations,
  url,
  searchQuery,
  onSearchChange,
  highlightId,
  onAddConfiguration,
  onOpenConfiguration,
  onClone,
  onDelete,
  onToggleActive,
  onReorder,
  initialReorderState,
}) => {
  const rootRef = useRef<HTMLElement>(null);
  // Configuration ids in the shown (uncommitted) order while a card is lifted.
  const [preview, setPreview] = useState<string[] | null>(() =>
    initialReorderState?.lift ? previewOrder(initialReorderState, configurations.map((c) => c.id)) : null,
  );

  // Positions and statuses follow the previewed order while a card is lifted (reordering spec §1.2).
  const shown = applyPreview(configurations, preview);
  const statuses = getConfigurationStatuses(shown, url);
  const positionById = new Map(shown.map((config, index) => [config.id, index]));

  const query = searchQuery.trim().toLowerCase();
  const visible = configurations.filter((config) => !query || matchesSearch(config, query));
  // Reordering is disabled while the search text is not empty (spaces count).
  const isSearching = searchQuery !== '';

  useEffect(() => {
    if (!highlightId) return;
    const card = rootRef.current?.querySelector<HTMLElement>(`[data-testid="config-card-${CSS.escape(highlightId)}"]`);
    card?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [highlightId]);

  return (
    <section className="view-manage" data-testid="view-manage" ref={rootRef}>
      <div className="search-bar-wrap">
        <SearchInput
          value={searchQuery}
          onChange={(q) => onSearchChange?.(q)}
          onClear={() => onSearchChange?.('')}
          placeholder="Search configurations or domains..."
        />
      </div>

      <div className="section-header-row">
        <span className="section-title">Configurations</span>
        <span className="section-count" data-testid="config-count">
          {visible.length} Total
        </span>
      </div>

      {isSearching && (
        <p className="hint-reorder-disabled" data-testid="hint-reorder-disabled">
          Clear search to reorder
        </p>
      )}

      {configurations.length === 0 ? (
        <div className="empty-state-box" data-testid="empty-state">
          <span className="empty-state-icon">🏷️</span>
          <p className="empty-state-text">No configurations found. Click '+ Add' to create your first rule.</p>
          <button
            type="button"
            className="btn-primary-orange"
            onClick={() => onAddConfiguration?.()}
            data-testid="btn-empty-add"
          >
            + Add Configuration
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="empty-state-box" data-testid="search-no-results">
          <p className="empty-state-text">No configurations match your search.</p>
        </div>
      ) : (
        <div className="config-list-wrap" data-testid="config-list">
          <ReorderableList<Configuration>
            items={visible}
            entity="config"
            getKey={(config) => config.id}
            getLabel={(config) => config.name}
            ariaLabel="Configurations in evaluation order"
            disabled={isSearching}
            changeToken={contentToken(configurations)}
            initialState={initialReorderState}
            onPreviewChange={(order) => setPreview(order && order.map((index) => visible[index].id))}
            onReorder={(from, to) => onReorder?.(moveItem(visible, from, to).map((config) => config.id))}
            renderRow={(config) => {
              const index = positionById.get(config.id) ?? 0;
              const { status, shadowedBy } = statuses[index];
              return (
                <ConfigurationCard
                  id={config.id}
                  name={config.name}
                  pattern={firstTriggerPattern(config)}
                  order={index + 1}
                  isActive={config.isActive !== false}
                  status={status}
                  hiddenBy={shadowedBy}
                  isHighlighted={highlightId === config.id}
                  actions={toActionSummaries(config.actions)}
                  onClick={onOpenConfiguration}
                  onEdit={onOpenConfiguration}
                  onClone={onClone}
                  onDelete={onDelete}
                  onToggleActive={onToggleActive}
                />
              );
            }}
          />
        </div>
      )}
    </section>
  );
};

/**
 * Order-independent summary of the stored configurations. Any change from another
 * source (rename, toggle, edit) cancels a lift (reordering spec §1.4); order changes
 * are detected by the list from the keys, so a drop in this panel does not cancel the next lift.
 */
function contentToken(configurations: Configuration[]): string {
  return JSON.stringify([...configurations].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
}

/** The previewed order, or the stored order when the preview does not cover every configuration. */
function applyPreview(configurations: Configuration[], preview: string[] | null): Configuration[] {
  if (!preview || preview.length !== configurations.length) return configurations;
  const byId = new Map(configurations.map((config) => [config.id, config]));
  const shown = preview.map((id) => byId.get(id));
  return shown.every((config): config is Configuration => config !== undefined) ? shown : configurations;
}

function matchesSearch(config: Configuration, query: string): boolean {
  if (config.name.toLowerCase().includes(query)) return true;
  return (config.triggers ?? []).some((t) => triggerPattern(t).toLowerCase().includes(query));
}

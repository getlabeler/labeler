import React, { useEffect, useRef } from 'react';
import type { Configuration } from '../../schema';
import { getConfigurationStatuses } from '../../engine/pipeline/configuration-status';
import { SearchInput } from '../molecules/SearchInput';
import { ConfigurationCard } from './ConfigurationCard';
import { toActionSummaries } from './action-summary';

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
}) => {
  const rootRef = useRef<HTMLElement>(null);
  const statuses = getConfigurationStatuses(configurations, url);
  const appliedIndex = statuses.findIndex((s) => s.status === 'applied');
  const hiddenBy =
    appliedIndex >= 0 ? `Hidden by #${appliedIndex + 1} ${configurations[appliedIndex].name}` : undefined;

  const query = searchQuery.trim().toLowerCase();
  const visible = configurations
    .map((config, index) => ({ config, index }))
    .filter(({ config }) => !query || matchesSearch(config, query));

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

      {query && (
        <p className="hint-reorder-disabled" data-testid="hint-reorder-disabled">
          Clear search to reorder
        </p>
      )}

      {visible.length === 0 ? (
        <div className="empty-state-box" data-testid="empty-state">
          <span className="empty-state-icon">🏷️</span>
          <p className="empty-state-text">
            {configurations.length === 0
              ? "No configurations found. Click '+ Add' to create your first rule."
              : 'No configurations match your search.'}
          </p>
          {configurations.length === 0 && (
            <button
              type="button"
              className="btn-primary-orange"
              onClick={() => onAddConfiguration?.()}
              data-testid="btn-empty-add"
            >
              + Add Configuration
            </button>
          )}
        </div>
      ) : (
        <div className="config-list-wrap" data-testid="config-list">
          {visible.map(({ config, index }) => {
            const status = statuses[index].status;
            return (
              <ConfigurationCard
                key={config.id}
                id={config.id}
                name={config.name}
                pattern={firstPattern(config)}
                order={index + 1}
                isActive={config.isActive !== false}
                status={status}
                hiddenBy={status === 'shadowed' ? hiddenBy : undefined}
                isHighlighted={highlightId === config.id}
                actions={toActionSummaries(config.actions)}
                onClick={onOpenConfiguration}
                onEdit={onOpenConfiguration}
                onClone={onClone}
                onDelete={onDelete}
                onToggleActive={onToggleActive}
              />
            );
          })}
        </div>
      )}
    </section>
  );
};

function firstPattern(config: Configuration): string {
  const t = config.triggers?.[0] as { pattern?: string; match?: string } | undefined;
  return t?.pattern || t?.match || '';
}

function matchesSearch(config: Configuration, query: string): boolean {
  if (config.name.toLowerCase().includes(query)) return true;
  return (config.triggers ?? []).some((t) => {
    const trigger = t as { pattern?: string; match?: string };
    return (trigger.pattern || trigger.match || '').toLowerCase().includes(query);
  });
}

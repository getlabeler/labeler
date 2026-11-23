import React from 'react';
import type { Configuration } from '../../schema';
import { getConfigurationStatuses } from '../../engine/pipeline/configuration-status';
import { AppliedConfigCard } from '../molecules/AppliedConfigCard';
import { toActionSummaries } from './action-summary';

export interface CurrentTabViewProps {
  /** Stored configurations in evaluation order. */
  configurations: readonly Configuration[];
  /** URL of the current page; null when the tab has no URL. */
  url: string | null | undefined;
  /** Opens the Edit Configuration View for a configuration. */
  onOpenConfiguration?: (id: string) => void;
}

/**
 * Current Tab View (specs/06-user-interface/current-tab-view/spec.md).
 * Pure: the caller supplies the configurations and the current page URL.
 * Sections, in order: Applied, Shadowed (ticket 03), All Configurations (ticket 03).
 */
export const CurrentTabView: React.FC<CurrentTabViewProps> = ({
  configurations,
  url,
  onOpenConfiguration,
}) => {
  const statuses = getConfigurationStatuses(configurations, url);
  const appliedIndex = statuses.findIndex((s) => s.status === 'applied');
  const applied = appliedIndex >= 0 ? configurations[appliedIndex] : undefined;

  return (
    <section className="view-current-tab" data-testid="view-current-tab">
      <div className="current-tab-section" data-testid="section-applied">
        <div className="section-header-row">
          <span className="section-title">Applied Configuration</span>
        </div>
        {applied ? (
          <AppliedConfigCard
            id={applied.id}
            position={appliedIndex + 1}
            name={applied.name}
            pattern={firstPattern(applied)}
            moreTriggers={Math.max(0, (applied.triggers?.length ?? 0) - 1)}
            actions={toActionSummaries(applied.actions)}
            onClick={onOpenConfiguration}
          />
        ) : (
          <div className="empty-state-box" data-testid="applied-empty">
            <p className="empty-state-text">No configuration applies to this page</p>
          </div>
        )}
      </div>
    </section>
  );
};

function firstPattern(config: Configuration): string {
  const t = config.triggers?.[0] as { pattern?: string; match?: string } | undefined;
  return t?.pattern || t?.match || '';
}

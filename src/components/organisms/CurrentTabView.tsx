import React from 'react';
import type { Configuration } from '../../schema';
import { getConfigurationStatuses } from '../../engine/pipeline/configuration-status';
import { AppliedConfigCard } from '../molecules/AppliedConfigCard';
import { ShadowedConfigItem } from '../molecules/ShadowedConfigItem';
import { AllConfigRow } from '../molecules/AllConfigRow';
import { toActionSummaries } from './action-summary';
import { firstTriggerPattern } from './trigger-pattern';

export interface CurrentTabViewProps {
  /** Stored configurations in evaluation order. */
  configurations: readonly Configuration[];
  /** URL of the current page; null when the tab has no URL. */
  url: string | null;
  /** Opens the Edit Configuration View for a configuration. */
  onOpenConfiguration?: (id: string) => void;
  /** "Manage order" on a shadowed item: opens the Management View on that configuration. */
  onManageOrder?: (id: string) => void;
  /** "+ Add Configuration" in the empty state. */
  onAddConfiguration?: () => void;
  /** `Share` on the applied card: opens the Share dialog. */
  onShare?: (id: string) => void;
}

/**
 * Current Tab View (specs/06-user-interface/current-tab-view/spec.md).
 * Pure: the caller supplies the configurations and the current page URL.
 * Sections, in order: Applied, Shadowed (only when it has items), All Configurations.
 */
export const CurrentTabView: React.FC<CurrentTabViewProps> = ({
  configurations,
  url,
  onOpenConfiguration,
  onManageOrder,
  onAddConfiguration,
  onShare,
}) => {
  const statuses = getConfigurationStatuses(configurations, url);
  const appliedIndex = statuses.findIndex((s) => s.status === 'applied');
  const applied = appliedIndex >= 0 ? configurations[appliedIndex] : undefined;
  const shadowed = statuses.filter((s) => s.status === 'shadowed');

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
            pattern={firstTriggerPattern(applied)}
            moreTriggers={Math.max(0, (applied.triggers?.length ?? 0) - 1)}
            actions={toActionSummaries(applied.actions)}
            onClick={onOpenConfiguration}
            onShare={onShare}
          />
        ) : (
          <div className="empty-state-box" data-testid="applied-empty">
            <p className="empty-state-text">No configuration applies to this page</p>
          </div>
        )}
      </div>

      {shadowed.length > 0 && (
        <div className="current-tab-section current-tab-shadowed" data-testid="section-shadowed">
          <div className="section-header-row">
            <span className="section-title shadowed-warning-title">
              {shadowed.length === 1
                ? '⚠ 1 configuration matches this page but is hidden'
                : `⚠ ${shadowed.length} configurations match this page but are hidden`}
            </span>
          </div>
          <ul className="shadowed-list">
            {shadowed.map((s) => (
              <ShadowedConfigItem
                key={s.id}
                id={s.id}
                position={s.position}
                name={configurations[s.position - 1].name}
                hiddenBy={s.shadowedBy!}
                onManageOrder={onManageOrder}
              />
            ))}
          </ul>
        </div>
      )}

      <div className="current-tab-section" data-testid="section-all-configurations">
        <div className="section-header-row">
          <span className="section-title">All Configurations</span>
          <span className="section-count">{configurations.length} Total</span>
        </div>
        {configurations.length === 0 ? (
          <div className="empty-state-box" data-testid="empty-state">
            <span className="empty-state-icon">🏷️</span>
            <p className="empty-state-text">No configurations yet.</p>
            <button
              type="button"
              className="btn-primary-orange"
              onClick={() => onAddConfiguration?.()}
              data-testid="btn-empty-add"
            >
              + Add Configuration
            </button>
          </div>
        ) : (
          <div className="all-config-list">
            {configurations.map((config, index) => {
              const { status, shadowedBy } = statuses[index];
              return (
                <AllConfigRow
                  key={config.id}
                  id={config.id}
                  position={index + 1}
                  name={config.name}
                  pattern={firstTriggerPattern(config)}
                  status={status}
                  hiddenBy={shadowedBy}
                  onClick={onOpenConfiguration}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

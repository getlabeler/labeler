import React from 'react';
import type { ConfigurationStatus } from '../../engine/pipeline/configuration-status';

export interface ConfigStatusPillProps {
  /** Configuration id; the pill's test id is `config-status-${id}`. */
  id: string;
  status: ConfigurationStatus;
  /** Shadowed only: the full text, e.g. "Hidden by #1 Prod Console Guard". Shown as the tooltip. */
  hiddenBy?: string;
}

const LABELS: Record<ConfigurationStatus, string> = {
  applied: 'Applied',
  shadowed: '⚠ Shadowed',
  'no-match': 'No match',
  disabled: 'Disabled',
};

/**
 * Status of one configuration for the current page
 * (specs/06-user-interface/current-tab-view/spec.md §1.3, §1.8). Pure.
 */
export const ConfigStatusPill: React.FC<ConfigStatusPillProps> = ({ id, status, hiddenBy }) => (
  <span
    className={`config-status-pill config-status-pill--${status}`}
    data-testid={`config-status-${id}`}
    data-status={status}
    title={status === 'shadowed' ? hiddenBy : undefined}
  >
    {LABELS[status]}
  </span>
);

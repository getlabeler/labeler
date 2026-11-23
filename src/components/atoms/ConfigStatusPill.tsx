import React from 'react';
import type { ConfigurationStatus } from '../../engine/pipeline/configuration-status';
import { hiddenByText, type HiddenBy } from './hidden-by';

export interface ConfigStatusPillProps {
  /** Configuration id; the pill's test id is `config-status-${id}`. */
  id: string;
  status: ConfigurationStatus;
  /** Shadowed only: the Applied configuration. Shown as the tooltip "Hidden by #N <name>". */
  hiddenBy?: HiddenBy;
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
    title={status === 'shadowed' && hiddenBy ? hiddenByText(hiddenBy) : undefined}
  >
    {LABELS[status]}
  </span>
);

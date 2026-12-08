import React from 'react';
import { ActionChip, type ActionSummary } from '../atoms/ActionChip';

export interface AppliedConfigCardProps {
  id: string;
  /** 1-based evaluation position (`#N`). */
  position: number;
  name: string;
  /** First trigger pattern. */
  pattern: string;
  /** Number of triggers after the first one (`+N more`). */
  moreTriggers?: number;
  actions?: ActionSummary[];
  onClick?: (id: string) => void;
  /** Opens the Share dialog. Without it, there is no Share button. */
  onShare?: (id: string) => void;
}

/**
 * The Applied Configuration card on the Current Tab View. The card body is a button that
 * opens the configuration; `Share` is a separate button, because a button cannot hold
 * another button.
 */
export const AppliedConfigCard: React.FC<AppliedConfigCardProps> = ({
  id,
  position,
  name,
  pattern,
  moreTriggers = 0,
  actions = [],
  onClick,
  onShare,
}) => (
  <div
    className="config-rule-card is-active-match applied-config-card"
    data-testid="applied-config-card"
    data-config-id={id}
  >
    <button
      type="button"
      className="applied-config-open"
      onClick={() => onClick?.(id)}
      aria-label={`Open configuration ${name}`}
      data-testid="btn-open-applied"
    >
      <span className="card-top-row">
        <span className="applied-config-position">#{position}</span>
        <span className="card-name">{name}</span>
      </span>
      <span className="card-meta-row">
        <span className="pattern-pill">{pattern}</span>
        {moreTriggers > 0 && <span className="applied-config-more">+{moreTriggers} more</span>}
      </span>
      <span className="card-actions-summary-strip">
        <span className="applied-config-action-count">
          {actions.length} {actions.length === 1 ? 'action' : 'actions'}
        </span>
        {actions.map((act, index) => (
          <ActionChip key={`${act.type}-${index}`} type={act.type} isConditional={act.isConditional} />
        ))}
      </span>
    </button>
    {onShare && (
      <button
        type="button"
        className="btn-tool applied-config-share"
        onClick={() => onShare(id)}
        aria-label={`Share configuration ${name}`}
        data-testid="btn-share-applied"
      >
        Share
      </button>
    )}
  </div>
);

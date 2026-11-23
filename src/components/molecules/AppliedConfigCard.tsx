import React from 'react';
import { ActionChip, type ActionChipType } from '../atoms/ActionChip';

export interface AppliedConfigCardProps {
  id: string;
  /** 1-based evaluation position (`#N`). */
  position: number;
  name: string;
  /** First trigger pattern. */
  pattern: string;
  /** Number of triggers after the first one (`+N more`). */
  moreTriggers?: number;
  actions?: { type: ActionChipType; isConditional?: boolean; label?: string }[];
  onClick?: (id: string) => void;
}

/** The Applied Configuration card on the Current Tab View. */
export const AppliedConfigCard: React.FC<AppliedConfigCardProps> = ({
  id,
  position,
  name,
  pattern,
  moreTriggers = 0,
  actions = [],
  onClick,
}) => (
  <button
    type="button"
    className="config-rule-card is-active-match applied-config-card"
    onClick={() => onClick?.(id)}
    data-testid="applied-config-card"
    data-config-id={id}
  >
    <div className="card-top-row">
      <span className="applied-config-position">#{position}</span>
      <span className="card-name">{name}</span>
    </div>
    <div className="card-meta-row">
      <span className="pattern-pill">{pattern}</span>
      {moreTriggers > 0 && <span className="applied-config-more">+{moreTriggers} more</span>}
    </div>
    <div className="card-actions-summary-strip">
      <span className="applied-config-action-count">
        {actions.length} {actions.length === 1 ? 'action' : 'actions'}
      </span>
      {actions.map((act, index) => (
        <ActionChip key={`${act.type}-${index}`} type={act.type} isConditional={act.isConditional} />
      ))}
    </div>
  </button>
);

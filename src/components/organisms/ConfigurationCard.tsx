import React from 'react';
import { StatusBadge } from '../atoms/StatusBadge';
import { ActionChip } from '../atoms/ActionChip';

export interface ActionSummary {
  type: 'banner' | 'border' | 'ribbon' | 'tab-title';
  isConditional?: boolean;
  result?: boolean;
  label?: string;
}

export interface ConfigurationCardProps {
  id: string;
  name: string;
  pattern: string;
  order?: number;
  isMatch?: boolean;
  isWinning?: boolean;
  isShadowed?: boolean;
  shadowedBy?: number;
  actions?: ActionSummary[];
  onClick?: (id: string) => void;
}

export const ConfigurationCard: React.FC<ConfigurationCardProps> = ({
  id,
  name,
  pattern,
  order = 1,
  isMatch = false,
  isWinning = false,
  isShadowed = false,
  shadowedBy = 1,
  actions = [],
  onClick,
}) => {
  const cardClassName = [
    'config-rule-card',
    isMatch ? 'is-active-match' : '',
    isShadowed ? 'is-shadowed' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={cardClassName}
      onClick={() => onClick?.(id)}
      data-testid={`config-card-${id}`}
    >
      <div className="card-top-row">
        <div className="card-name">{name}</div>
        <div>
          {isWinning ? (
            <StatusBadge variant="winning" label="#1 WINNING ACTIVE" />
          ) : isShadowed ? (
            <StatusBadge variant="shadowed" label={`⚠️ SHADOWED (BY #${shadowedBy})`} />
          ) : isMatch ? (
            <StatusBadge variant="matched" label={`#${order} MATCHED`} />
          ) : (
            <StatusBadge variant="inactive" order={order} />
          )}
        </div>
      </div>

      <div className="card-meta-row">
        <span>Pattern:</span>
        <span className="pattern-pill">{pattern}</span>
      </div>

      <div className="card-actions-summary-strip">
        {actions.length > 0 ? (
          actions.map((act, index) => (
            <ActionChip
              key={`${act.type}-${index}`}
              type={act.type}
              isConditional={act.isConditional}
              result={act.result}
            />
          ))
        ) : (
          <span className="action-chip-badge">0 Actions</span>
        )}
      </div>

      {isShadowed && (
        <div className="card-shadowed-banner">
          ⚠️ Precedence order #{order}: URL matches, but higher rule #{shadowedBy} runs first.
        </div>
      )}
    </div>
  );
};

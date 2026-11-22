import React from 'react';
import { StatusBadge } from '../atoms/StatusBadge';
import { ActionChip } from '../atoms/ActionChip';
import { GearWrenchIcon, TrashIcon } from '../atoms/Icons';
import { EllipsisMenu } from '../EllipsisMenu';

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
  isActive?: boolean;
  isMatch?: boolean;
  isWinning?: boolean;
  isShadowed?: boolean;
  shadowedBy?: number;
  actions?: ActionSummary[];
  onClick?: (id: string) => void;
  onEdit?: (id: string) => void;
  onClone?: (id: string) => void;
  onDelete?: (id: string) => void;
  onToggleActive?: (id: string) => void;
}

export const ConfigurationCard: React.FC<ConfigurationCardProps> = ({
  id,
  name,
  pattern,
  order = 1,
  isActive = true,
  isMatch = false,
  isWinning = false,
  isShadowed = false,
  shadowedBy = 1,
  actions = [],
  onClick,
  onEdit,
  onClone,
  onDelete,
  onToggleActive,
}) => {
  const cardClassName = [
    'config-rule-card',
    !isActive ? 'is-disabled' : '',
    isMatch ? 'is-active-match' : '',
    isShadowed ? 'is-shadowed' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const hasMenu = Boolean(onEdit || onClone || onDelete || onToggleActive);

  return (
    <div
      className={cardClassName}
      onClick={() => onClick?.(id)}
      data-testid={`config-card-${id}`}
    >
      <div className="card-top-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {onToggleActive && (
            <button
              type="button"
              className={`btn-active-toggle ${isActive ? 'is-active' : 'is-inactive'}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleActive(id);
              }}
              data-testid={`toggle-active-${id}`}
              title={isActive ? 'Active (click to disable)' : 'Disabled (click to activate)'}
              aria-label={isActive ? `Disable configuration ${name}` : `Enable configuration ${name}`}
            >
              {isActive ? '●' : '○'}
            </button>
          )}
          <span className="card-name" data-testid={`config-name-${id}`}>
            {name}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {!isActive ? (
            <StatusBadge variant="inactive" label="DISABLED" />
          ) : isWinning ? (
            <StatusBadge variant="winning" label="#1 WINNING ACTIVE" />
          ) : isShadowed ? (
            <StatusBadge variant="shadowed" label={`⚠️ SHADOWED (BY #${shadowedBy})`} />
          ) : isMatch ? (
            <StatusBadge variant="matched" label={`#${order} MATCHED`} />
          ) : (
            <StatusBadge variant="inactive" order={order} />
          )}

          {hasMenu && (
            <div
              onClick={(e) => e.stopPropagation()}
              data-testid={`menu-wrapper-${id}`}
            >
              <EllipsisMenu
                testId={`menu-trigger-${id}`}
                options={[
                  ...(onEdit ? [{ label: 'Edit', icon: <GearWrenchIcon size={14} />, onClick: () => onEdit(id) }] : []),
                  ...(onClone ? [{ label: 'Clone', onClick: () => onClone(id) }] : []),
                  ...(onToggleActive
                    ? [
                        {
                          label: isActive ? 'Disable' : 'Enable',
                          onClick: () => onToggleActive(id),
                        },
                      ]
                    : []),
                  ...(onDelete
                    ? [
                        {
                          label: 'Delete',
                          icon: <TrashIcon size={14} />,
                          onClick: () => onDelete(id),
                          variant: 'danger' as const,
                        },
                      ]
                    : []),
                ]}
              />
            </div>
          )}
        </div>
      </div>

      <div className="card-meta-row">
        <span>Pattern:</span>
        <span className="pattern-pill" data-testid={`config-pattern-${id}`}>
          {pattern}
        </span>
      </div>

      <div className="card-actions-summary-strip" data-testid={`config-actions-${id}`}>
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

import React from 'react';
import { ConfigStatusPill } from '../atoms/ConfigStatusPill';
import { hiddenByText, type HiddenBy } from '../atoms/hidden-by';
import type { ConfigurationStatus } from '../../engine/pipeline/configuration-status';
import { ActionChip, type ActionSummary } from '../atoms/ActionChip';
import { EditIcon, TrashIcon } from '../atoms/Icons';
import { EllipsisMenu } from '../EllipsisMenu';

export type { ActionSummary };

export interface ConfigurationCardProps {
  id: string;
  name: string;
  pattern: string;
  /** 1-based evaluation position (`#N`). */
  order?: number;
  isActive?: boolean;
  /**
   * Status for the current page (specs/06-user-interface/configuration-management/spec.md §1.3).
   * Defaults to Disabled when `isActive` is false, otherwise No match.
   */
  status?: ConfigurationStatus;
  /** Shadowed only: the Applied configuration. Shown on the pattern line and as the pill tooltip. */
  hiddenBy?: HiddenBy;
  /** Set briefly after arriving from a shadowed item's "Manage order" button. */
  isHighlighted?: boolean;
  actions?: ActionSummary[];
  onClick?: (id: string) => void;
  onEdit?: (id: string) => void;
  onClone?: (id: string) => void;
  onDelete?: (id: string) => void;
  onToggleActive?: (id: string) => void;
  /** Opens the Share dialog (share-configuration spec rule 1). */
  onShare?: (id: string) => void;
}

export const ConfigurationCard: React.FC<ConfigurationCardProps> = ({
  id,
  name,
  pattern,
  order = 1,
  isActive = true,
  status = isActive ? 'no-match' : 'disabled',
  hiddenBy,
  isHighlighted = false,
  actions = [],
  onClick,
  onEdit,
  onClone,
  onDelete,
  onToggleActive,
  onShare,
}) => {
  const cardClassName = [
    'config-rule-card',
    !isActive ? 'is-disabled' : '',
    status === 'applied' ? 'is-active-match' : '',
    status === 'shadowed' ? 'is-shadowed' : '',
    isHighlighted ? 'is-highlighted' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const hasMenu = Boolean(onEdit || onClone || onDelete || onToggleActive || onShare);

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
          <span className="card-position" data-testid={`config-position-${id}`}>
            #{order}
          </span>
          <span className="card-name" data-testid={`config-name-${id}`}>
            {name}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <ConfigStatusPill id={id} status={status} hiddenBy={hiddenBy} />

          {hasMenu && (
            <div
              onClick={(e) => e.stopPropagation()}
              data-testid={`menu-wrapper-${id}`}
            >
              <EllipsisMenu
                testId={`menu-trigger-${id}`}
                ariaLabel={`Configuration ${name} menu`}
                trigger={<EditIcon size={14} />}
                openOnHover
                options={[
                  ...(onEdit ? [{ label: 'Edit', icon: <EditIcon size={14} />, onClick: () => onEdit(id) }] : []),
                  ...(onClone ? [{ label: 'Clone', onClick: () => onClone(id) }] : []),
                  ...(onToggleActive
                    ? [
                        {
                          label: isActive ? 'Disable' : 'Enable',
                          onClick: () => onToggleActive(id),
                        },
                      ]
                    : []),
                  ...(onShare
                    ? [{ label: 'Share…', onClick: () => onShare(id), testId: `menu-item-share-${id}` }]
                    : []),
                  ...(onDelete
                    ? [
                        {
                          label: 'Delete',
                          icon: <TrashIcon size={14} />,
                          onClick: () => onDelete(id),
                          variant: 'danger' as const,
                          testId: `btn-delete-${id}`,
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
        {status === 'shadowed' && hiddenBy && (
          <span className="card-hidden-by" data-testid={`config-hidden-by-${id}`}>
            {hiddenByText(hiddenBy)}
          </span>
        )}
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

    </div>
  );
};

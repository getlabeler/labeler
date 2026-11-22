import React from 'react';

export interface SidepanelHeaderProps {
  title?: string;
  onManageClick?: () => void;
  onAddClick?: () => void;
  badge?: string;
  activeView?: 'manage' | 'add';
}

export const SidepanelHeader: React.FC<SidepanelHeaderProps> = ({
  title = 'Labeler',
  onManageClick,
  onAddClick,
  badge,
  activeView,
}) => {
  return (
    <div className="panel-header" data-testid="sidepanel-header">
      <div className="panel-header-title">
        <span>🏷️</span>
        <span>{title}</span>
        {badge && (
          <span
            style={{
              fontSize: '10px',
              fontWeight: 700,
              padding: '2px 6px',
              borderRadius: '4px',
              background: 'var(--green-light)',
              color: 'var(--green-text)',
              border: '1px solid var(--green-border)',
              marginLeft: '4px',
            }}
          >
            {badge}
          </span>
        )}
      </div>
      <div className="panel-header-tools">
        <button
          type="button"
          className={`btn-tool ${activeView === 'manage' ? 'active' : ''}`}
          onClick={onManageClick}
          data-testid="btn-header-manage"
        >
          ⚙ Manage
        </button>
        <button
          type="button"
          className="btn-primary-orange"
          id="btnHeaderAdd"
          onClick={onAddClick}
          data-testid="btn-header-add"
        >
          + Add
        </button>
      </div>
    </div>
  );
};

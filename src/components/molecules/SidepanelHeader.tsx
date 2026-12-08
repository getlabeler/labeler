import React from 'react';
import { EllipsisMenu, type EllipsisMenuOption } from '../EllipsisMenu';

export type SidepanelView = 'current-tab' | 'manage' | 'add' | 'import-export' | 'paste-config';

export interface SidepanelHeaderProps {
  title?: string;
  /** The brand title is a button that opens the Current Tab View. */
  onHomeClick?: () => void;
  onManageClick?: () => void;
  onAddClick?: () => void;
  /** Opens the Import / Export View. When set, the header shows the `⋮` menu. */
  onImportExportClick?: () => void;
  /** Opens the Paste Configuration View. Shown in the `⋮` menu below Import / Export. */
  onPasteConfigClick?: () => void;
  badge?: string;
  activeView?: SidepanelView;
}

export const SidepanelHeader: React.FC<SidepanelHeaderProps> = ({
  title = 'Labeler',
  onHomeClick,
  onManageClick,
  onAddClick,
  onImportExportClick,
  onPasteConfigClick,
  badge,
  activeView,
}) => {
  const menuOptions: EllipsisMenuOption[] = [
    ...(onImportExportClick
      ? [{ label: 'Import / Export…', icon: '⇅', onClick: onImportExportClick, testId: 'menu-item-import-export' }]
      : []),
    ...(onPasteConfigClick
      ? [{ label: 'Paste shared configuration…', icon: '⎘', onClick: onPasteConfigClick, testId: 'menu-item-paste-config' }]
      : []),
  ];
  return (
    <div className="panel-header" data-testid="sidepanel-header">
      <div className="panel-header-title">
        <button
          type="button"
          className={`btn-header-home ${activeView === 'current-tab' ? 'active' : ''}`}
          onClick={onHomeClick}
          data-testid="btn-header-home"
          aria-label="Show the Current Tab View"
        >
          <span>🏷️</span>
          <span>{title}</span>
        </button>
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
        {menuOptions.length > 0 && (
          <EllipsisMenu
            options={menuOptions}
            ariaLabel="More actions"
            testId="btn-header-menu"
            className={`header-more-menu${activeView === 'import-export' || activeView === 'paste-config' ? ' active' : ''}`}
          />
        )}
      </div>
    </div>
  );
};

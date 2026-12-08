import React from 'react';
import { SidepanelHeader, type SidepanelView } from './molecules/SidepanelHeader';

export interface HeaderProps {
  onHomeClick?: () => void;
  onManageClick?: () => void;
  onAddClick?: () => void;
  onImportExportClick?: () => void;
  onPasteConfigClick?: () => void;
  activeView?: SidepanelView;
}

export const Header: React.FC<HeaderProps> = ({
  onHomeClick,
  onManageClick,
  onAddClick,
  onImportExportClick,
  onPasteConfigClick,
  activeView,
}) => {
  return (
    <SidepanelHeader
      onHomeClick={onHomeClick}
      onManageClick={onManageClick}
      onAddClick={onAddClick}
      onImportExportClick={onImportExportClick}
      onPasteConfigClick={onPasteConfigClick}
      activeView={activeView}
    />
  );
};

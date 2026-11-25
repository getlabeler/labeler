import React from 'react';
import { SidepanelHeader, type SidepanelView } from './molecules/SidepanelHeader';

export interface HeaderProps {
  onHomeClick?: () => void;
  onManageClick?: () => void;
  onAddClick?: () => void;
  onImportExportClick?: () => void;
  activeView?: SidepanelView;
}

export const Header: React.FC<HeaderProps> = ({
  onHomeClick,
  onManageClick,
  onAddClick,
  onImportExportClick,
  activeView,
}) => {
  return (
    <SidepanelHeader
      onHomeClick={onHomeClick}
      onManageClick={onManageClick}
      onAddClick={onAddClick}
      onImportExportClick={onImportExportClick}
      activeView={activeView}
    />
  );
};

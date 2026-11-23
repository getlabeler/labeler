import React from 'react';
import { SidepanelHeader } from './molecules/SidepanelHeader';

export interface HeaderProps {
  onHomeClick?: () => void;
  onManageClick?: () => void;
  onAddClick?: () => void;
  activeView?: 'current-tab' | 'manage' | 'add';
}

export const Header: React.FC<HeaderProps> = ({ onHomeClick, onManageClick, onAddClick, activeView }) => {
  return (
    <SidepanelHeader
      onHomeClick={onHomeClick}
      onManageClick={onManageClick}
      onAddClick={onAddClick}
      activeView={activeView}
    />
  );
};

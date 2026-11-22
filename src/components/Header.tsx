import React from 'react';
import { SidepanelHeader } from './molecules/SidepanelHeader';

export interface HeaderProps {
  onManageClick?: () => void;
  onAddClick?: () => void;
  activeView?: 'manage' | 'add';
}

export const Header: React.FC<HeaderProps> = ({ onManageClick, onAddClick, activeView }) => {
  return (
    <SidepanelHeader
      onManageClick={onManageClick}
      onAddClick={onAddClick}
      activeView={activeView}
    />
  );
};

import React from 'react';
import { SidepanelHeader } from './molecules/SidepanelHeader';

export interface HeaderProps {
  onManageClick?: () => void;
  onAddClick?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onManageClick, onAddClick }) => {
  return <SidepanelHeader onManageClick={onManageClick} onAddClick={onAddClick} />;
};

import React from 'react';
import { Button } from './Button';

export const Header: React.FC = () => {
  const handleNewClick = () => {
    // TODO: Implement new rule creation logic
  };

  return (
    <header className="header" data-testid="header">
       <div className="header-top">
            <div className="header-left">
              <img src="/stamp.png" alt="Labeler Logo" className="header-logo" />
              <h1 className="header-title" data-testid="header-title">Labeler</h1>
            </div>
            <Button text="+ New" onClick={handleNewClick} testId="btn-new-configuration" />
        </div>
    </header>
  );
};

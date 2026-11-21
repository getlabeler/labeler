import React from 'react';

interface ButtonProps {
  text: string;
  onClick: () => void;
  testId?: string;
}

export const Button: React.FC<ButtonProps> = ({ text, onClick, testId }) => {
  return (
    <button className="btn" onClick={onClick} data-testid={testId}>
      {text}
    </button>
  );
};

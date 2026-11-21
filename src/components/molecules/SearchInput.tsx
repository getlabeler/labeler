import React from 'react';

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  showIcon?: boolean;
  onClear?: () => void;
  disabled?: boolean;
  className?: string;
  testId?: string;
  ariaLabel?: string;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder = 'Search rules or domain...',
  showIcon = true,
  onClear,
  disabled = false,
  className = '',
  testId = 'search-input',
  ariaLabel = 'Search input',
}) => {
  const handleClear = () => {
    if (onClear) {
      onClear();
    } else {
      onChange('');
    }
  };

  const hasClear = Boolean(value && !disabled);

  return (
    <div className={`search-box-wrap ${className}`.trim()} data-testid={`${testId}-wrap`}>
      {showIcon && (
        <span className="search-icon" aria-hidden="true" data-testid={`${testId}-icon`}>
          🔍
        </span>
      )}
      <input
        type="text"
        className={`search-input ${showIcon ? 'with-icon' : ''} ${hasClear ? 'has-clear' : ''}`.trim()}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        data-testid={testId}
        aria-label={ariaLabel}
      />
      {hasClear && (
        <button
          type="button"
          className="search-clear-btn"
          onClick={handleClear}
          aria-label="Clear search input"
          data-testid={`${testId}-clear`}
        >
          ✕
        </button>
      )}
    </div>
  );
};

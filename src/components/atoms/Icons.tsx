import React from 'react';

export interface IconProps {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}

/**
 * Edit icon: A precision gear with an overlapping wrench.
 * Represents settings, rule customization, and inline editing in the design system.
 */
export const GearWrenchIcon: React.FC<IconProps> = ({
  size = 14,
  className = '',
  style,
  title,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`icon-gear-wrench ${className}`.trim()}
    style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0, ...style }}
    aria-hidden={!title}
    role={title ? 'img' : 'presentation'}
  >
    {title && <title>{title}</title>}
    {/* Gear cogwheel */}
    <circle cx="10" cy="10" r="3" />
    <path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.34 4.34l1.42 1.42M14.24 14.24l1.42 1.42M4.34 15.66l1.42-1.42M14.24 5.76l1.42-1.42" />
    {/* Overlapping wrench */}
    <path d="M14.5 9.5l4-4a2.12 2.12 0 0 1 3 3l-4 4" />
    <path d="M17.5 12.5l-6 6a1.5 1.5 0 0 1-2.12 0l-.88-.88a1.5 1.5 0 0 1 0-2.12l6-6" />
    <line x1="8.5" y1="15.5" x2="6.5" y2="17.5" />
  </svg>
);

/**
 * Delete icon: A trash can with lid, bin body, and vertical ribs.
 * Represents destructive removal actions across the design system.
 */
export const TrashIcon: React.FC<IconProps> = ({
  size = 14,
  className = '',
  style,
  title,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`icon-trash ${className}`.trim()}
    style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0, ...style }}
    aria-hidden={!title}
    role={title ? 'img' : 'presentation'}
  >
    {title && <title>{title}</title>}
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <line x1="10" y1="11" x2="10" y2="17" />
    <line x1="14" y1="11" x2="14" y2="17" />
  </svg>
);

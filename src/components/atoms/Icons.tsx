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
    <path d="M8 4.5v1.2a3.8 3.8 0 0 1 1.4.6l.9-.9 1.4 1.4-.9.9a3.8 3.8 0 0 1 .6 1.4h1.2v2h-1.2a3.8 3.8 0 0 1-.6 1.4l.9.9-1.4 1.4-.9-.9a3.8 3.8 0 0 1-1.4.6v1.2H6v-1.2a3.8 3.8 0 0 1-1.4-.6l-.9.9-1.4-1.4.9-.9a3.8 3.8 0 0 1-.6-1.4H1.4v-2h1.2a3.8 3.8 0 0 1 .6-1.4l-.9-.9 1.4-1.4.9.9a3.8 3.8 0 0 1 1.4-.6V4.5h2z" />
    <circle cx="7" cy="9.5" r="2" />
    {/* Wrench with open jaw head and handle */}
    <path d="M16.7 5.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l2.3-2.3c.3-.3.8-.2.9.2a5 5 0 0 1-6.8 5.8l-5.6 5.6a1 1 0 0 1-2.5-2.5l5.6-5.6a5 5 0 0 1 5.8-6.8c.4.1.5.6.2.9z" />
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

/**
 * Add icon: a plus sign.
 * Represents "add an item" on every stage of the Add/Edit Configuration form.
 */
export const PlusIcon: React.FC<IconProps> = ({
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
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`icon-plus ${className}`.trim()}
    style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0, ...style }}
    aria-hidden={!title}
    role={title ? 'img' : 'presentation'}
  >
    {title && <title>{title}</title>}
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

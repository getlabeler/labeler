import React from 'react';
import { computeDiagonalLayout } from '../../engine/actions/diagonal-geometry';

export type ThumbnailKind = 'page-border' | 'banner' | 'browser-tab' | 'corner-badge' | 'diagonal-banner';
export type ThumbnailCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface ActionThumbnailProps {
  kind: ThumbnailKind;
  /** The indicator color (any CSS color). */
  color: string;
  /** Banner only. */
  position?: 'top' | 'bottom';
  /** Corner badge and diagonal banner only. */
  corner?: ThumbnailCorner;
  /** Diagonal banner only: degrees, 0–90. Default 45. */
  angle?: number;
  testId?: string;
}

// The page is 48 × 36. The page outline and text lines use theme tokens (see .action-thumbnail in index.css).
const W = 48;
const H = 36;
const BADGE_W = 16;
const BADGE_H = 8;

const badgeOrigin = (corner: ThumbnailCorner): [number, number] => [
  corner.endsWith('left') ? 4 : W - 4 - BADGE_W,
  corner.startsWith('top') ? 4 : H - 4 - BADGE_H,
];

/**
 * A small drawing of a web page with one Labeler indicator on it, in the indicator's color.
 * Decorative: the action card names the type in text, so the drawing is hidden from screen readers.
 */
export const ActionThumbnail: React.FC<ActionThumbnailProps> = ({
  kind,
  color,
  position = 'top',
  corner = 'top-right',
  angle = 45,
  testId,
}) => {
  const bannerAtBottom = kind === 'banner' && position === 'bottom';
  // Move the text lines down when a top bar covers the top of the page.
  const linesTop = kind === 'banner' && !bannerAtBottom ? 14 : kind === 'browser-tab' ? 14 : 9;

  let indicator: React.ReactNode = null;
  if (kind === 'page-border') {
    indicator = <rect x="2.5" y="2.5" width={W - 5} height={H - 5} rx="2" fill="none" stroke={color} strokeWidth="3" />;
  } else if (kind === 'banner') {
    indicator = bannerAtBottom ? (
      <>
        <path d={`M1 ${H - 10}h${W - 2}v6a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3z`} fill={color} />
        <rect className="action-thumbnail-on-color" x="14" y={H - 6.5} width="20" height="2" rx="1" />
      </>
    ) : (
      <>
        <path d={`M1 4a3 3 0 0 1 3-3h${W - 8}a3 3 0 0 1 3 3v6H1z`} fill={color} />
        <rect className="action-thumbnail-on-color" x="14" y="4.5" width="20" height="2" rx="1" />
      </>
    );
  } else if (kind === 'browser-tab') {
    indicator = (
      <>
        <path className="action-thumbnail-tab" d="M1 10V4a3 3 0 0 1 3-3h20l3 9z" />
        <rect x="5" y="4.5" width="8" height="2.5" rx="1" fill={color} />
        <rect className="action-thumbnail-line-dark" x="14" y="4.5" width="8" height="2.5" rx="1" />
      </>
    );
  } else if (kind === 'diagonal-banner') {
    // A fixed small strip in the drawing; only the corner and the angle follow the action.
    const { polygon } = computeDiagonalLayout({ corner, angle, distance: 5, thickness: 7, width: W, height: H });
    indicator = <polygon points={polygon.map(([px, py]) => `${px.toFixed(2)},${py.toFixed(2)}`).join(' ')} fill={color} />;
  } else {
    const [x, y] = badgeOrigin(corner);
    indicator = (
      <>
        <rect x={x} y={y} width={BADGE_W} height={BADGE_H} rx="2" fill={color} />
        <rect className="action-thumbnail-on-color" x={x + 3} y={y + 3} width={BADGE_W - 6} height="2" rx="1" />
      </>
    );
  }

  return (
    <svg
      className={`action-thumbnail action-thumbnail-${kind}`}
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      aria-hidden="true"
      focusable="false"
      data-testid={testId}
    >
      <rect className="action-thumbnail-page" x="1" y="1" width={W - 2} height={H - 2} rx="3" />
      <rect className="action-thumbnail-line" x="7" y={linesTop} width="22" height="3" rx="1" />
      <rect className="action-thumbnail-line" x="7" y={linesTop + 6} width="30" height="3" rx="1" />
      <rect className="action-thumbnail-line" x="7" y={linesTop + 12} width="16" height="3" rx="1" />
      {indicator}
    </svg>
  );
};

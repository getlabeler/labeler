import React, { useId } from 'react';
import { computeDiagonalLayout } from '../../engine/actions/diagonal-geometry';
import { ACTION_DEFAULTS, type BadgeCorner } from '../../schema/values';

export interface DiagonalBannerPreviewProps {
  corner: BadgeCorner;
  /** Degrees; values outside 0–90 are limited, as on the page. */
  angle: number;
  /** px from the corner to the near edge; negative values are drawn as 0. */
  distance: number;
  /** px thickness of the strip. */
  height: number;
  color: string;
  textColor: string;
  opacity: number;
  font: string;
  /** px. */
  textSize: number;
  /** Drawn as given. The editor passes its own placeholder when no text is typed. */
  text: string;
  /** Size of the drawn page in px. The drawing scales to the width of its container. */
  pageWidth?: number;
  pageHeight?: number;
  testId?: string;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * A small page with the diagonal banner drawn at real size (diagonal-banner spec §1.10).
 * It uses the same geometry as the content script, so the preview matches the page.
 */
export const DiagonalBannerPreview: React.FC<DiagonalBannerPreviewProps> = ({
  corner,
  angle,
  distance,
  height,
  color,
  textColor,
  opacity,
  font,
  textSize,
  text,
  pageWidth = 320,
  pageHeight = 180,
  testId = 'preview-diagonal-banner',
}) => {
  const clipId = `diagonal-clip-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const safe = (n: number, fallback: number) => (Number.isFinite(n) ? n : fallback);
  const defaults = ACTION_DEFAULTS['diagonal-banner'];
  const thickness = safe(height, defaults.height) > 0 ? safe(height, defaults.height) : defaults.height;
  const layout = computeDiagonalLayout({
    corner,
    angle: clamp(safe(angle, defaults.angle), 0, 90),
    distance: Math.max(0, safe(distance, defaults.distanceFromCorner)),
    thickness,
    width: pageWidth,
    height: pageHeight,
  });
  const points = layout.polygon.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');

  return (
    <svg
      className="diagonal-banner-preview"
      viewBox={`0 0 ${pageWidth} ${pageHeight}`}
      width="100%"
      role="img"
      aria-label={`Diagonal banner preview, ${corner}`}
      data-testid={testId}
      data-corner={corner}
      style={{ display: 'block', margin: '8px 0', borderRadius: 4, border: '1px solid var(--border-color, #cbd5e1)' }}
    >
      <rect x="0" y="0" width={pageWidth} height={pageHeight} fill="#f8fafc" />
      <rect x="16" y="20" width="120" height="8" rx="2" fill="#cbd5e1" />
      <rect x="16" y="36" width="180" height="8" rx="2" fill="#e2e8f0" />
      <rect x="16" y="52" width="90" height="8" rx="2" fill="#e2e8f0" />
      {layout.polygon.length > 0 && (
        <g opacity={clamp(safe(opacity, 1), 0, 1)}>
          <clipPath id={clipId}>
            <polygon points={points} />
          </clipPath>
          <polygon points={points} fill={color || defaults.color} data-testid={`${testId}-strip`} />
          {layout.text && (
            // The clip sits on a wrapper without a transform. On the <text> itself, the clip
            // would be rotated with the text and cut off both ends of the word.
            <g clipPath={`url(#${clipId})`} data-testid={`${testId}-text-clip`}>
              <text
                x={layout.text.x}
                y={layout.text.y}
                fill={textColor || defaults.textColor}
                fontFamily={font || defaults.textFont}
                fontSize={safe(textSize, defaults.textSize)}
                fontWeight={700}
                textAnchor="middle"
                dominantBaseline="central"
                transform={`rotate(${layout.text.rotation} ${layout.text.x} ${layout.text.y})`}
              >
                {text}
              </text>
            </g>
          )}
        </g>
      )}
    </svg>
  );
};

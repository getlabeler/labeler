/**
 * Internal resolved render model for DOM indicators.
 *
 * Lives in `src/engine/actions/` instead of `src/schema/` so internal renderer types never leak
 * into the portable v1 configuration JSON Schema. Must remain 100% Zod-free (content script imports it).
 */
import type { BadgeCorner, BannerPositionMode, BorderStyle } from "../../schema/values";

export type { BadgeCorner, BannerPositionMode, BorderStyle };

export type BannerType =
  | "corner_banner"
  | "top_banner"
  | "bottom_banner"
  | "browser_tab"
  | "page_border"
  | "diagonal_banner";

export interface BannerContent {
  type: "static";
  text: string;
}

export interface Banner {
  type: BannerType;
  color: string;
  opacity: number;
  content: BannerContent;
  bannerSize: string;
  textSize: string;
  textFont: string;
  borderStyle?: BorderStyle;
  pulse?: boolean;
  pulseDuration?: number;
  flash?: boolean;
  textColor?: string;
  height?: string;
  /** Used by `corner_banner` and `diagonal_banner`. Defaults to "top-right" when absent. */
  corner?: BadgeCorner;
  /** Used by `top_banner`. Missing means "push-content". */
  positionMode?: BannerPositionMode;
  /** Used by `diagonal_banner`: resolved angle in degrees (0–90). */
  angle?: number;
  /** Used by `diagonal_banner`: resolved px distance from the corner (>= 0). */
  distanceFromCorner?: number;
}

export interface ResolvedBanner {
  banner: Banner;
  text: string;
  labelName: string;
}

export type RenderedIndicator = ResolvedBanner;

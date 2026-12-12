import { describe, expect, it } from 'bun:test';
import { getActionChipType, getActionColor, getActionSummary, getActionThumbnail } from './action-display';
import { getActionTypeLabel } from './action-type-label';

describe('action-display', () => {
  it('maps canonical v1 action types to chip types', () => {
    expect(getActionChipType('page-border')).toBe('border');
    expect(getActionChipType('banner')).toBe('banner');
    expect(getActionChipType('browser-tab')).toBe('tab-title');
    expect(getActionChipType('corner-badge')).toBe('corner-badge');
    expect(getActionChipType('diagonal-banner')).toBe('diagonal-banner');
  });

  it('uses the stored color, else ACTION_DEFAULTS per type', () => {
    expect(getActionColor({ type: 'banner', text: 'X', color: '#123456' })).toBe('#123456');
    expect(getActionColor({ type: 'banner', text: 'X' })).toBe('#dc2626');
    expect(getActionColor({ type: 'page-border' })).toBe('#dc2626');
    expect(getActionColor({ type: 'corner-badge', text: 'X' })).toBe('#2e7d32');
    expect(getActionColor({ type: 'diagonal-banner', text: 'X' })).toBe('#dc2626');
    expect(getActionColor({ type: 'browser-tab', text: 'X' })).toBe('#06b6d4');
  });

  it('summarises each action type', () => {
    expect(getActionSummary({ type: 'page-border', pulse: true })).toBe('4px solid, pulse: 3s');
    expect(getActionSummary({ type: 'page-border', width: 6, style: 'dashed', flash: true })).toBe('6px dashed, flash');
    expect(getActionSummary({ type: 'banner', position: 'bottom', text: 'PROD' })).toBe("Bottom banner: 'PROD'");
    expect(getActionSummary({ type: 'browser-tab', mode: 'prefix', text: '[P] ' })).toBe("Prefix: '[P] '");
    expect(getActionSummary({ type: 'browser-tab', text: '[P] ' })).toBe("Prefix: '[P] '");
    expect(getActionSummary({ type: 'corner-badge', text: 'EU' })).toBe("Corner badge (top-right): 'EU'");
    expect(getActionSummary({ type: 'diagonal-banner', corner: 'top-right', angle: 45, text: 'PROD' })).toBe(
      "Diagonal banner (top-right, 45°): 'PROD'",
    );
    expect(getActionSummary({ type: 'diagonal-banner', text: 'X' })).toBe("Diagonal banner (top-right, 45°): 'X'");
  });

  it('maps each action to what its thumbnail draws', () => {
    expect(getActionThumbnail({ type: 'page-border' })).toEqual({ kind: 'page-border', color: '#dc2626' });
    expect(getActionThumbnail({ type: 'banner', position: 'bottom', text: 'B', color: '#00f' })).toEqual({
      kind: 'banner',
      color: '#00f',
      position: 'bottom',
    });
    expect(getActionThumbnail({ type: 'browser-tab', text: 'T', color: '#0f0' })).toEqual({
      kind: 'browser-tab',
      color: '#0f0',
    });
    expect(getActionThumbnail({ type: 'corner-badge', text: 'C', corner: 'bottom-left' })).toEqual({
      kind: 'corner-badge',
      color: '#2e7d32',
      corner: 'bottom-left',
    });
    expect(getActionThumbnail({ type: 'corner-badge', text: 'C', corner: 'middle' as never }).corner).toBe('top-right');
    expect(
      getActionThumbnail({ type: 'diagonal-banner', text: 'D', corner: 'bottom-left', angle: 30, color: '#1565c0' }),
    ).toEqual({
      kind: 'diagonal-banner',
      color: '#1565c0',
      corner: 'bottom-left',
      angle: 30,
    });
    expect(getActionThumbnail({ type: 'diagonal-banner', text: 'D', corner: 'middle' as never }).corner).toBe('top-right');
  });
});

describe('getActionTypeLabel', () => {
  it('names each canonical action type', () => {
    expect(getActionTypeLabel({ type: 'page-border' })).toBe('Page Border');
    expect(getActionTypeLabel({ type: 'banner', text: 'X' })).toBe('Top Banner');
    expect(getActionTypeLabel({ type: 'banner', position: 'bottom', text: 'X' })).toBe('Bottom Banner');
    expect(getActionTypeLabel({ type: 'browser-tab', text: 'X' })).toBe('Tab Title');
    expect(getActionTypeLabel({ type: 'corner-badge', text: 'X' })).toBe('Corner Badge');
    expect(getActionTypeLabel({ type: 'diagonal-banner', text: 'X' })).toBe('Diagonal Banner');
  });
});

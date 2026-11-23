import { describe, expect, it } from 'bun:test';
import { getActionChipType, getActionColor, getActionSummary, getActionThumbnail } from './action-display';

describe('action-display', () => {
  it('maps action types to chip types, legacy aliases included', () => {
    expect(getActionChipType('page_border')).toBe('border');
    expect(getActionChipType('border')).toBe('border');
    expect(getActionChipType('banner')).toBe('banner');
    expect(getActionChipType('tab_title')).toBe('tab-title');
    expect(getActionChipType('corner_badge')).toBe('ribbon');
  });

  it('uses the stored color, else a default per type', () => {
    expect(getActionColor({ type: 'banner', color: '#123456' })).toBe('#123456');
    expect(getActionColor({ type: 'banner' })).toBe('#dc2626');
    expect(getActionColor({ type: 'page_border' })).toBe('#ff0000');
  });

  it('summarises each action type', () => {
    expect(getActionSummary({ type: 'page_border', pulse: true })).toBe('4px solid, pulse: 3s');
    expect(getActionSummary({ type: 'banner', position: 'bottom', content: 'PROD' })).toBe("Bottom banner: 'PROD'");
    expect(getActionSummary({ type: 'tab_title', mode: 'prefix', text: '[P] ' })).toBe("Prefix: '[P] '");
    expect(getActionSummary({ type: 'corner_badge', text: 'EU' })).toBe("Corner badge (top-right): 'EU'");
  });

  it('maps each action to what its thumbnail draws', () => {
    expect(getActionThumbnail({ type: 'border' })).toEqual({ kind: 'page_border', color: '#ff0000' });
    expect(getActionThumbnail({ type: 'banner', position: 'bottom', color: '#00f' })).toEqual({
      kind: 'banner', color: '#00f', position: 'bottom',
    });
    expect(getActionThumbnail({ type: 'tab', color: '#0f0' })).toEqual({ kind: 'tab_title', color: '#0f0' });
    expect(getActionThumbnail({ type: 'badge', corner: 'bottom-left' })).toEqual({
      kind: 'corner_badge', color: '#b71c1c', corner: 'bottom-left',
    });
    // An unknown corner (for example from an imported file) falls back to the default.
    expect(getActionThumbnail({ type: 'corner_badge', corner: 'middle' as never }).corner).toBe('top-right');
  });
});

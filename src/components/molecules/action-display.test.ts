import { describe, expect, it } from 'bun:test';
import { getActionChipType, getActionColor, getActionSummary } from './action-display';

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
});

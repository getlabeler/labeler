import { describe, expect, it } from 'bun:test';
import { displayColor } from './color';

describe('displayColor', () => {
  it('shortens rgb() and rgba() to hex', () => {
    expect(displayColor('rgb(255, 0, 0)')).toBe('#ff0000');
    expect(displayColor('rgba(16, 185, 129, 0.5)')).toBe('#10b981');
  });
  it('keeps other values as stored, so an unknown value never shows as red', () => {
    expect(displayColor('#D32F2F')).toBe('#D32F2F');
    expect(displayColor('navy')).toBe('navy');
    expect(displayColor('hsl(10 80% 50%)')).toBe('hsl(10 80% 50%)');
  });
});

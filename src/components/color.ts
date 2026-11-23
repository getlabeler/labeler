/** Color helpers shared by components. Pure functions: no React, no DOM. */

export function hexToRgb(hex: string): string {
  const cleanHex = hex.replace('#', '').trim();
  if (cleanHex.length === 3) {
    const r = parseInt(cleanHex[0] + cleanHex[0], 16);
    const g = parseInt(cleanHex[1] + cleanHex[1], 16);
    const b = parseInt(cleanHex[2] + cleanHex[2], 16);
    return `rgb(${r}, ${g}, ${b})`;
  }
  if (cleanHex.length === 6) {
    const r = parseInt(cleanHex.substring(0, 2), 16);
    const g = parseInt(cleanHex.substring(2, 4), 16);
    const b = parseInt(cleanHex.substring(4, 6), 16);
    return `rgb(${r}, ${g}, ${b})`;
  }
  return hex;
}

export function colorToHex(color: string): string {
  const trimmed = color.trim().toLowerCase();
  const rgbMatch = trimmed.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (rgbMatch) {
    const r = Math.min(255, Math.max(0, parseInt(rgbMatch[1], 10))).toString(16).padStart(2, '0');
    const g = Math.min(255, Math.max(0, parseInt(rgbMatch[2], 10))).toString(16).padStart(2, '0');
    const b = Math.min(255, Math.max(0, parseInt(rgbMatch[3], 10))).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
  }
  if (trimmed.startsWith('#')) {
    if (trimmed.length === 4) {
      return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
    }
    if (trimmed.length === 7) {
      return trimmed;
    }
  }
  if (trimmed === 'red') return '#ff0000';
  if (trimmed === 'blue') return '#0000ff';
  if (trimmed === 'green') return '#008000';
  return '#ff0000';
}

/**
 * A short form of a stored color for display: `rgb()` and `rgba()` become `#rrggbb`.
 * Other values (hex, names, hsl) are shown as stored, because colorToHex
 * would turn an unknown value into red.
 */
export function displayColor(color: string): string {
  return /^rgba?\(/i.test(color.trim()) ? colorToHex(color) : color.trim();
}

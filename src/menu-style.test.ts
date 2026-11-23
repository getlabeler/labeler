import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * One dropdown style for the side panel: the action menu (EllipsisMenu) and the open
 * list of every native <select> must read the same --menu-* tokens from src/index.css.
 */
const css = readFileSync(join(import.meta.dir, 'index.css'), 'utf8');

/**
 * The declarations of the first rule (at or after `from`) whose full selector is `selector`.
 * The selector must start a line that does not follow a comma, so `::picker(select)` does not
 * match the `select,\n::picker(select)` group. The body ends at the first closing brace.
 */
const ruleBody = (selector: string, from = 0): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|(?<!,)\\n)${escaped} \\{`, 'g');
  match.lastIndex = from;
  const hit = match.exec(css);
  if (!hit) throw new Error(`No rule for ${selector}`);
  const open = hit.index + hit[0].length;
  return css.slice(open, css.indexOf('}', open));
};

const SHARED_TOKENS = ['--menu-bg', '--menu-border', '--menu-radius', '--menu-shadow', '--menu-padding'];
const ITEM_TOKENS = ['--menu-item-padding', '--menu-item-radius', '--menu-item-font-size', '--menu-item-font-weight'];

describe('Dropdown menu style', () => {
  const supportsBlock = css.indexOf('@supports (appearance: base-select)');

  it('declares the menu tokens on every theme root, so nested themes resolve them', () => {
    const tokens = ruleBody(':root,\n[data-theme]');
    for (const token of [...SHARED_TOKENS, ...ITEM_TOKENS, '--menu-item-hover-bg', '--menu-item-selected-bg']) {
      expect(tokens).toContain(`${token}:`);
    }
    expect(ruleBody('[data-theme="dark"]', css.indexOf(':root,\n[data-theme]'))).toContain('--menu-shadow:');
  });

  it('styles the action menu with the tokens', () => {
    const dropdown = ruleBody('.ellipsis-menu-dropdown');
    const option = ruleBody('.ellipsis-menu-option');
    for (const token of SHARED_TOKENS) expect(dropdown).toContain(`var(${token})`);
    for (const token of ITEM_TOKENS) expect(option).toContain(`var(${token})`);
  });

  it('styles the open list of native selects with the same tokens (customizable select)', () => {
    expect(supportsBlock).toBeGreaterThan(-1);
    expect(ruleBody('  select,\n  ::picker(select)', supportsBlock)).toContain('appearance: base-select');
    const picker = ruleBody('  ::picker(select)', supportsBlock);
    const option = ruleBody('  select option', supportsBlock);
    // Guard: these are the list rules, not the appearance group above them.
    expect(picker).toContain('max-height');
    expect(option).toContain('cursor: pointer');
    for (const token of SHARED_TOKENS) expect(picker).toContain(`var(${token})`);
    for (const token of ITEM_TOKENS) expect(option).toContain(`var(${token})`);
    expect(ruleBody('  select option:checked', supportsBlock)).toContain('var(--menu-item-selected-bg)');
  });

  it('has no hard-coded menu colors left in the action menu', () => {
    expect(css).not.toContain('[data-theme="dark"] .ellipsis-menu-dropdown');
  });
});

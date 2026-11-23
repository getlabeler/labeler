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
 * Whitespace and indentation in the selector are not significant. The selector must start a
 * line that does not follow a comma, so `::picker(select)` does not match the
 * `select, ::picker(select)` group. The body ends at the matching closing brace.
 */
const ruleBody = (selector: string, from = 0): string => {
  const pattern = selector
    .trim()
    .split(/\s+/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');
  const match = new RegExp(`(?:^|(?<!,)\\n)[ \\t]*${pattern}\\s*\\{`, 'g');
  match.lastIndex = from;
  const hit = match.exec(css);
  if (!hit) throw new Error(`No rule for ${selector}`);
  const open = hit.index + hit[0].length;
  let depth = 1;
  let i = open;
  for (; i < css.length && depth > 0; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') depth--;
  }
  return css.slice(open, i - 1);
};

const SHARED_TOKENS = ['--menu-bg', '--menu-border', '--menu-radius', '--menu-shadow', '--menu-padding'];
const ITEM_TOKENS = ['--menu-item-padding', '--menu-item-radius', '--menu-item-font-size', '--menu-item-font-weight'];

describe('Dropdown menu style', () => {
  const supportsBlock = css.indexOf('@supports (appearance: base-select)');

  it('declares the menu tokens on every theme root, so nested themes resolve them', () => {
    const tokens = ruleBody(':root, [data-theme]');
    for (const token of [...SHARED_TOKENS, ...ITEM_TOKENS, '--menu-gap', '--menu-item-hover-bg', '--menu-item-selected-bg', '--menu-item-selected-text']) {
      expect(tokens).toContain(`${token}:`);
    }
    expect(ruleBody('[data-theme="dark"]', css.indexOf(':root,\n[data-theme]'))).toContain('--menu-shadow:');
  });

  it('styles the action menu with the tokens', () => {
    const dropdown = ruleBody('.ellipsis-menu-dropdown');
    const option = ruleBody('.ellipsis-menu-option');
    for (const token of SHARED_TOKENS) expect(dropdown).toContain(`var(${token})`);
    expect(dropdown).toContain('gap: var(--menu-gap)');
    for (const token of ITEM_TOKENS) expect(option).toContain(`var(${token})`);
  });

  it('styles the open list of native selects with the same tokens (customizable select)', () => {
    expect(supportsBlock).toBeGreaterThan(-1);
    expect(ruleBody('select, ::picker(select)', supportsBlock)).toContain('appearance: base-select');
    const picker = ruleBody('::picker(select)', supportsBlock);
    const option = ruleBody('select option', supportsBlock);
    // Guard: these are the list rules, not the appearance group above them.
    expect(picker).toContain('max-height');
    expect(option).toContain('cursor: pointer');
    for (const token of SHARED_TOKENS) expect(picker).toContain(`var(${token})`);
    for (const token of ITEM_TOKENS) expect(option).toContain(`var(${token})`);
    // The list has no flex gap; options use the same space as a bottom margin.
    expect(option).toContain('margin-block-end: var(--menu-gap)');
    const checked = ruleBody('select option:checked', supportsBlock);
    expect(checked).toContain('var(--menu-item-selected-bg)');
    expect(checked).toContain('var(--menu-item-selected-text)');
    // Keyboard focus is visible on every option, the selected one included.
    expect(ruleBody('select option:focus-visible', css.indexOf('select option:checked', supportsBlock))).toContain(
      'outline: 2px solid var(--orange-accent)'
    );
    expect(ruleBody('select option:hover, select option:focus-visible', supportsBlock)).not.toContain('outline: none');
  });

  it('has no hard-coded menu colors left in the action menu', () => {
    expect(css).not.toContain('[data-theme="dark"] .ellipsis-menu-dropdown');
  });
});

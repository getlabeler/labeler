import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { InfoTooltip } from './InfoTooltip';
import {
  INFO_TOOLTIP_HOVER_CLOSE_DELAY_MS,
  initialInfoTooltipState,
  reduceInfoTooltip,
} from './info-tooltip-state';

describe('InfoTooltip state machine', () => {
  it('starts closed and unpinned by default', () => {
    expect(initialInfoTooltipState()).toEqual({ isOpen: false, isPinned: false });
  });

  it('starts open and pinned when defaultOpen is true', () => {
    expect(initialInfoTooltipState(true)).toEqual({ isOpen: true, isPinned: true });
  });

  it('uses a hover grace delay of at most 200ms', () => {
    expect(INFO_TOOLTIP_HOVER_CLOSE_DELAY_MS).toBeGreaterThan(0);
    expect(INFO_TOOLTIP_HOVER_CLOSE_DELAY_MS).toBeLessThanOrEqual(200);
  });

  it('opens on hover and closes after hover leave when unpinned and unfocused', () => {
    const opened = reduceInfoTooltip(initialInfoTooltipState(), { type: 'pointer_enter' });
    expect(opened).toEqual({ isOpen: true, isPinned: false });

    const closed = reduceInfoTooltip(opened, {
      type: 'pointer_leave_elapsed',
      focusInside: false,
    });
    expect(closed).toEqual({ isOpen: false, isPinned: false });
  });

  it('stays open on hover leave when focus is inside the trigger', () => {
    const opened = reduceInfoTooltip(initialInfoTooltipState(), { type: 'focus_enter' });
    const afterLeave = reduceInfoTooltip(opened, {
      type: 'pointer_leave_elapsed',
      focusInside: true,
    });
    expect(afterLeave).toEqual({ isOpen: true, isPinned: false });
  });

  it('pins open when trigger is clicked after hover instead of closing immediately', () => {
    const hovered = reduceInfoTooltip(initialInfoTooltipState(), { type: 'pointer_enter' });
    const pinned = reduceInfoTooltip(hovered, { type: 'trigger_activate' });
    expect(pinned).toEqual({ isOpen: true, isPinned: true });

    const afterHoverLeave = reduceInfoTooltip(pinned, {
      type: 'pointer_leave_elapsed',
      focusInside: false,
    });
    expect(afterHoverLeave).toEqual({ isOpen: true, isPinned: true });

    const afterFocusLeave = reduceInfoTooltip(pinned, {
      type: 'focus_leave',
      pointerInside: false,
    });
    expect(afterFocusLeave).toEqual({ isOpen: true, isPinned: true });
  });

  it('closes when trigger is clicked again while pinned', () => {
    const pinned = { isOpen: true, isPinned: true };
    expect(reduceInfoTooltip(pinned, { type: 'trigger_activate' })).toEqual({
      isOpen: false,
      isPinned: false,
    });
  });

  it('opens on keyboard focus and closes on blur when unpinned and pointer is outside', () => {
    const focused = reduceInfoTooltip(initialInfoTooltipState(), { type: 'focus_enter' });
    expect(focused).toEqual({ isOpen: true, isPinned: false });

    const blurredWhileHovered = reduceInfoTooltip(focused, {
      type: 'focus_leave',
      pointerInside: true,
    });
    expect(blurredWhileHovered).toEqual({ isOpen: true, isPinned: false });

    const blurredOutside = reduceInfoTooltip(focused, {
      type: 'focus_leave',
      pointerInside: false,
    });
    expect(blurredOutside).toEqual({ isOpen: false, isPinned: false });
  });

  it('closes and unpins on Escape, outside click, and external close', () => {
    const pinned = { isOpen: true, isPinned: true };
    expect(reduceInfoTooltip(pinned, { type: 'escape' })).toEqual({
      isOpen: false,
      isPinned: false,
    });
    expect(reduceInfoTooltip(pinned, { type: 'outside_click' })).toEqual({
      isOpen: false,
      isPinned: false,
    });
    expect(reduceInfoTooltip(pinned, { type: 'external_close' })).toEqual({
      isOpen: false,
      isPinned: false,
    });
  });
});

describe('InfoTooltip markup', () => {
  it('renders a closed trigger button without tooltip popover or aria-describedby', () => {
    const html = renderToStaticMarkup(
      <InfoTooltip
        ariaLabel="Variable syntax help"
        triggerTestId="btn-variable-syntax-help"
        tooltipTestId="tooltip-variable-syntax"
        fullWidth
      >
        Tooltip body
      </InfoTooltip>,
    );
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-label="Variable syntax help"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('aria-describedby=');
    expect(html).toContain('data-testid="btn-variable-syntax-help"');
    expect(html).not.toContain('data-testid="tooltip-variable-syntax"');
    expect(html).not.toContain('role="tooltip"');
    expect(html).toContain('info-tooltip--full-width');
  });

  it('renders an open tooltip linked by aria-describedby when defaultOpen is true', () => {
    const html = renderToStaticMarkup(
      <InfoTooltip
        ariaLabel="Variable syntax help"
        triggerTestId="btn-variable-syntax-help"
        tooltipTestId="tooltip-variable-syntax"
        defaultOpen
      >
        Tooltip body
      </InfoTooltip>,
    );
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('role="tooltip"');
    expect(html).toContain('data-testid="tooltip-variable-syntax"');
    expect(html).toContain('Tooltip body');

    const describedByMatch = html.match(/aria-describedby="([^"]+)"/);
    expect(describedByMatch).not.toBeNull();
    expect(html).toContain(`id="${describedByMatch![1]}"`);
  });
});

describe('InfoTooltip CSS tokens', () => {
  const css = readFileSync(join(import.meta.dir, '../../index.css'), 'utf8');
  const section = css.slice(css.indexOf('INFO TOOLTIP & ACTION VARIABLE QUICK-INSERT CHIPS'));

  it('uses shared design-system tokens without hard-coded hex colors', () => {
    for (const token of [
      '--menu-bg',
      '--menu-border',
      '--menu-shadow',
      '--text-main',
      '--text-muted',
      '--text-dim',
      '--green-light',
      '--green-border',
      '--green-text',
      '--font-mono',
      '--orange-accent',
    ]) {
      expect(section).toContain(`var(${token})`);
    }
    expect(section).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('turns off font ligatures for monospace syntax badges, code, and chips', () => {
    expect(section).toContain('font-variant-ligatures: none;');
  });

  it('provides visible orange focus rings for trigger and chips', () => {
    expect(section).toContain('.info-tooltip-trigger:focus-visible');
    expect(section).toContain('.action-var-chip:focus-visible');
    expect(section).toContain('outline: 2px solid var(--orange-accent);');
  });
});

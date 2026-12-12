import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { EllipsisMenu } from '../../components/EllipsisMenu';
import { EditIcon, TrashIcon } from '../../components/atoms/Icons';
import { OperatorSelect } from '../../components/atoms/OperatorSelect';

/**
 * Design System: dropdown menus.
 *
 * Every dropdown in the side panel uses one menu style, set by the `--menu-*` tokens in
 * `src/index.css`: panel background, 1px card border, 6px radius, soft shadow, 4px padding,
 * and 12px / 500 items with a 4px radius and a hover background.
 *
 * - The action menu (`EllipsisMenu`) is a custom component.
 * - Native `<select>` elements get the same style for their open list through Chrome's
 *   customizable select (`appearance: base-select`, Chrome 135+). The selected option has
 *   the green "selected" background. Older browsers show the native list.
 */
const MENU_OPTIONS = [
  { label: 'Edit', icon: <EditIcon size={14} />, onClick: fn() },
  { label: 'Clone', onClick: fn() },
  { label: 'Disable', onClick: fn() },
  { label: 'Delete', icon: <TrashIcon size={14} />, onClick: fn(), variant: 'danger' as const },
];

const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>{children}</div>
);

const DropdownBoard: React.FC<{ theme: 'light' | 'dark' }> = ({ theme }) => (
  <div
    data-theme={theme}
    style={{
      padding: 24,
      background: 'var(--bg-root)',
      color: 'var(--text-main)',
      fontFamily: 'var(--font-sans)',
      minHeight: 360,
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
      gap: 24,
      alignItems: 'start',
    }}
  >
    <div>
      <Label>Action menu (EllipsisMenu, open)</Label>
      <EllipsisMenu
        testId="menu-trigger-design"
        ariaLabel="Action 1 menu"
        trigger={<EditIcon size={14} />}
        align="left"
        defaultOpen
        options={MENU_OPTIONS}
      />
    </div>
    <div>
      <Label>Form select (.form-select)</Label>
      <select className="form-select" data-testid="select-design-form" defaultValue="banner">
        <option value="page-border">Page Border</option>
        <option value="banner">Banner</option>
        <option value="browser-tab">Tab Title</option>
        <option value="corner-badge">Corner Badge</option>
      </select>
    </div>
    <div>
      <Label>Inline select (.form-text-input)</Label>
      <select className="form-text-input" data-testid="select-design-inline" defaultValue="query">
        <option value="domain">Domain</option>
        <option value="path">Path segment</option>
        <option value="query">Query parameter</option>
        <option value="cookie">Cookie</option>
      </select>
    </div>
    <div>
      <Label>Rule tree operator (OperatorSelect)</Label>
      <OperatorSelect value="and" onChange={fn()} />
    </div>
  </div>
);

const meta = {
  title: 'Design System/Dropdown Menus',
  component: DropdownBoard,
  args: { theme: 'light' },
  argTypes: { theme: { control: 'inline-radio', options: ['light', 'dark'] } },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof DropdownBoard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Light: Story = {};

export const Dark: Story = { args: { theme: 'dark' } };

/** Click a select to see its open list in the shared menu style (Chrome 135+). */
export const SelectOpensWithMenuStyle: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const select = canvas.getByTestId('select-design-form');
    await userEvent.click(select);
    if (CSS.supports('appearance', 'base-select')) {
      await expect(getComputedStyle(select).appearance).toBe('base-select');
    }
  },
};

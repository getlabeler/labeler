import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { EllipsisMenu } from './EllipsisMenu';
import { StatusBadge } from './atoms/StatusBadge';
import { EditIcon, TrashIcon } from './atoms/Icons';

const meta = {
  title: 'Molecules/EllipsisMenu',
  component: EllipsisMenu,
  tags: ['autodocs'],
  args: {
    testId: 'menu-trigger-example',
    options: [
      { label: 'Edit Rule', onClick: fn() },
      { label: 'Clone Configuration', onClick: fn() },
      { label: 'Delete', onClick: fn(), variant: 'danger' },
    ],
  },
  decorators: [
    (Story) => (
      <div style={{ minHeight: '180px', padding: '20px' }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EllipsisMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Open: Story = {
  args: {
    defaultOpen: true,
  },
};

export const ManagementCardHeader: Story = {
  render: () => (
    <div
      style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--green-border)',
        borderRadius: '8px',
        padding: '12px',
        maxWidth: '420px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '6px',
        }}
      >
        <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-main)' }}>
          PROD Kubernetes Console
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <StatusBadge variant="winning" label="#1 WINNING ACTIVE" />
          <EllipsisMenu
            testId="menu-trigger-card-demo"
            defaultOpen={true}
            options={[
              { label: 'Edit', onClick: fn() },
              { label: 'Clone', onClick: fn() },
              { label: 'Disable', onClick: fn() },
              { label: 'Delete', onClick: fn(), variant: 'danger' },
            ]}
          />
        </div>
      </div>
      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
        Pattern: <code style={{ color: 'var(--green-text)' }}>app.prod.example.com</code>
      </div>
    </div>
  ),
};

export const WithDangerVariant: Story = {
  args: {
    defaultOpen: true,
    options: [
      { label: 'Edit Configuration', onClick: fn() },
      { label: 'Duplicate Rule', onClick: fn() },
      { label: 'Decommission / Delete', onClick: fn(), variant: 'danger' },
    ],
  },
};

export const LongOptions: Story = {
  args: {
    defaultOpen: true,
    options: [
      { label: 'Edit Targeting Patterns & Triggers', onClick: fn() },
      { label: 'Clone Configuration to Staging Profile', onClick: fn() },
      { label: 'Export Rule Definition as JSON', onClick: fn() },
      { label: 'Permanently Remove from Extension', onClick: fn(), variant: 'danger' },
    ],
  },
};

export const DarkMode: Story = {
  args: {
    defaultOpen: true,
  },
  decorators: [
    (Story) => (
      <div
        data-theme="dark"
        style={{
          background: 'var(--bg-root)',
          color: 'var(--text-main)',
          padding: '24px',
          borderRadius: '8px',
          minHeight: '200px',
        }}
      >
        <Story />
      </div>
    ),
  ],
};

export const OpenAndSelectOption: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByTestId('menu-trigger-example');
    await userEvent.click(trigger);

    const editOption = canvas.getByText('Edit Rule');
    await expect(editOption).toBeVisible();
    await userEvent.click(editOption);
    await expect(args.options[0].onClick).toHaveBeenCalled();
  },
};

/** Custom trigger with open-on-hover, as on action cards: the edit icon opens Edit, Clone, Disable, Delete. */
export const EditIconTriggerOnHover: Story = {
  args: {
    testId: 'menu-trigger-hover',
    ariaLabel: 'Action 1 menu',
    trigger: <EditIcon size={14} />,
    openOnHover: true,
    options: [
      { label: 'Edit', icon: <EditIcon size={14} />, onClick: fn() },
      { label: 'Clone', onClick: fn() },
      { label: 'Disable', onClick: fn() },
      { label: 'Delete', icon: <TrashIcon size={14} />, onClick: fn(), variant: 'danger' },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByTestId('menu-trigger-hover');
    await userEvent.hover(trigger);
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(canvas.getByRole('menu')).toBeVisible();
    // A click pins the hover-opened menu, so it stays open.
    await userEvent.click(trigger);
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  },
};

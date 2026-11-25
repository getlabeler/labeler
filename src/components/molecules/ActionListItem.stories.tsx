import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { ActionListItem } from './ActionListItem';

const meta = {
  title: 'Molecules/ActionListItem',
  component: ActionListItem,
  tags: ['autodocs'],
  args: {
    index: 0,
    onEdit: fn(),
    onClone: fn(),
    onToggleActive: fn(),
    onDelete: fn(),
  },
  parameters: {
    layout: 'padded',
  },
} satisfies Meta<typeof ActionListItem>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PageBorderAction: Story = {
  args: {
    action: {
      type: 'page_border',
      color: '#D32F2F',
      width: '4px',
      style: 'solid',
      pulse: true,
      pulseDuration: 3,
    },
    index: 0,
  },
};

export const BannerAction: Story = {
  args: {
    action: {
      type: 'banner',
      position: 'top',
      color: '#D32F2F',
      textColor: '#FFFFFF',
      content: 'CRITICAL: PRODUCTION DATABASE ACCESS',
    },
    index: 1,
  },
};

/** An action with a predicate shows a "⚡ if <expression>" line under its summary. */
export const ConditionalAction: Story = {
  args: {
    action: {
      type: 'banner',
      position: 'top',
      color: '#D32F2F',
      textColor: '#FFFFFF',
      content: 'CRITICAL: PRODUCTION DATABASE ACCESS FOR ADMINISTRATORS ONLY',
      predicate: "$ROLE == 'admin' and $ENV != 'dev'",
    },
    index: 1,
  },
};

export const TabTitleAction: Story = {
  args: {
    action: {
      type: 'tab_title',
      mode: 'prefix',
      text: '[PROD] ',
      color: '#06b6d4',
    },
    index: 2,
  },
};

export const CornerBadgeAction: Story = {
  args: {
    action: {
      type: 'corner_badge',
      corner: 'top-right',
      text: 'LIVE DB',
      color: '#B71C1C',
    },
    index: 3,
  },
};

export const ExpandedAction: Story = {
  args: {
    action: {
      type: 'banner',
      position: 'top',
      color: '#D32F2F',
      textColor: '#FFFFFF',
      content: 'CRITICAL: PRODUCTION DATABASE ACCESS',
    },
    index: 1,
    isExpanded: true,
    children: (
      <div style={{ padding: '8px' }}>
        <div style={{ fontWeight: 600, marginBottom: '8px' }}>Edit Action #2: Top Banner</div>
        <p style={{ margin: 0, fontSize: '13px', color: '#6b7280' }}>
          Expanded inline tile view for editing parameters and colors.
        </p>
      </div>
    ),
  },
};

/** Hovering the edit icon opens the menu: Edit, Clone, Disable, Delete. The trash can is only in the menu. */
export const MenuOpensOnHover: Story = {
  args: {
    action: { type: 'page_border', color: '#D32F2F', width: '4px', style: 'solid' },
    index: 0,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByTestId('btn-delete-action-0')).toBeNull();

    await userEvent.hover(canvas.getByTestId('btn-action-menu-0'));
    const items = await canvas.findAllByRole('menuitem');
    await expect(items.map((item) => item.textContent)).toEqual(['Edit', 'Clone', 'Disable', 'Delete']);

    await userEvent.click(canvas.getByTestId('btn-clone-action-0'));
    await expect(args.onClone).toHaveBeenCalledWith(0);
  },
};

/** A click on the edit icon also opens the menu. Delete runs onDelete. */
export const MenuOpensOnClick: Story = {
  args: {
    action: { type: 'banner', position: 'top', color: '#D32F2F', content: 'PROD' },
    index: 0,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('btn-action-menu-0'));
    await expect(canvas.getByTestId('btn-delete-action-0')).toBeVisible();
    await userEvent.click(canvas.getByTestId('btn-delete-action-0'));
    await expect(args.onDelete).toHaveBeenCalledWith(0);
  },
};

/** A switched-off action (`isActive: false`): dashed border, a "Disabled" tag, and "Enable" in the menu. */
export const DisabledAction: Story = {
  args: {
    action: { type: 'banner', position: 'top', color: '#D32F2F', content: 'PROD', isActive: false },
    index: 0,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('action-disabled-0')).toHaveTextContent('Disabled');
    await userEvent.click(canvas.getByTestId('btn-action-menu-0'));
    await expect(canvas.getByTestId('btn-toggle-action-0')).toHaveTextContent('Enable');
  },
};

/** Shown position differs from the array index while a reorder is in progress. */
export const PreviewPosition: Story = {
  args: {
    action: {
      type: 'tab_title',
      mode: 'prefix',
      text: '[PROD] ',
      color: '#06b6d4',
    },
    index: 0,
    position: 2,
  },
};

/** A bottom banner: the thumbnail draws the bar at the bottom of the page. */
export const BottomBannerAction: Story = {
  args: { action: { type: 'banner', position: 'bottom', content: 'STAGING', color: '#2563eb' } },
};

/** A color stored as rgb() shows as a short hex value; the tooltip keeps the stored value. */
export const RgbColor: Story = {
  args: { action: { type: 'page_border', color: 'rgb(16, 185, 129)', width: '6px', style: 'solid' } },
};

/** The narrowest side panel: a long summary wraps to 2 lines and the predicate is cut with an ellipsis. */
export const NarrowSidePanel: Story = {
  args: {
    action: {
      type: 'corner_badge',
      corner: 'bottom-left',
      text: '{{$TENANT}}-eu-west-1-a-very-long-cluster-name-for-production',
      predicate: "$ENV == 'prod' and $REGION != 'us-east-1' and $ROLE == 'admin'",
    },
  },
  decorators: [(Story) => <div style={{ width: 300 }}><Story /></div>],
};

export const ShowsHereStatus: Story = {
  args: {
    action: {
      type: 'banner',
      position: 'top',
      color: '#059669',
      content: 'PRODUCTION ACCESS',
      predicate: "$ENV == 'prod'",
    },
    index: 0,
    declaredVariables: new Set(['ENV']),
    tabContext: {
      state: 'ready',
      variablesMap: { ENV: 'prod' },
    },
    config: {
      extractions: [{ type: 'localStorage', key: 'env', targetVariable: 'ENV' }],
      transformations: [],
      name: 'Prod Rules',
    },
  },
};

export const HiddenHereStatus: Story = {
  args: {
    action: {
      type: 'banner',
      position: 'top',
      color: '#dc2626',
      content: 'ADMIN ONLY',
      predicate: "$ROLE == 'admin'",
    },
    index: 1,
    declaredVariables: new Set(['ROLE']),
    tabContext: {
      state: 'ready',
      variablesMap: { ROLE: 'viewer' },
    },
    config: {
      extractions: [{ type: 'localStorage', key: 'role', targetVariable: 'ROLE' }],
      transformations: [],
      name: 'Admin Rules',
    },
  },
};

export const InvalidPredicateError: Story = {
  args: {
    action: {
      type: 'banner',
      position: 'top',
      color: '#dc2626',
      content: 'BROKEN ACTION',
      predicate: "$UNDECLARED == 'x'",
    },
    index: 2,
    declaredVariables: new Set(['ENV']),
    tabContext: {
      state: 'ready',
      variablesMap: { ENV: 'prod' },
    },
    config: {
      extractions: [{ type: 'localStorage', key: 'env', targetVariable: 'ENV' }],
      transformations: [],
      name: 'Config',
    },
  },
};

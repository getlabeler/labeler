import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { ActionEditor } from './ActionEditor';
import { createActionDraft, draftFromAction } from './action-draft';

const meta = {
  title: 'Organisms/ActionEditor',
  component: ActionEditor,
  tags: ['autodocs'],
  args: {
    draft: createActionDraft(),
    editingIndex: null,
    declaredVariables: ['ENV', 'TENANT'],
    onDraftChange: fn(),
    onClearActionError: fn(),
    onClearFormError: fn(),
    onSave: fn(),
    onCancel: fn(),
  },
} satisfies Meta<typeof ActionEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NewPageBorder: Story = {};

export const PulsingBorder: Story = {
  args: { draft: { ...createActionDraft(), outlinePulse: true, outlineFlash: true, outlineThickness: '8' } },
};

export const EditBanner: Story = {
  args: {
    editingIndex: 1,
    draft: draftFromAction({
      type: 'banner', position: 'top', content: 'PRODUCTION – read only', color: '#b91c1c', predicate: "$ENV == 'prod'",
    }),
  },
};

/** With a ready Tab Context, the preview fills in `{{$ROLE}}`; the stored text keeps the token. */
export const BannerPreviewWithTabValues: Story = {
  args: {
    editingIndex: 0,
    declaredVariables: ['ROLE'],
    draft: draftFromAction({ type: 'banner', position: 'top', content: 'Signed in as {{$ROLE}} on staging', color: '#b45309' }),
    tabContext: {
      state: 'ready',
      variables: [{ name: 'ROLE', state: 'value', value: 'admin' }],
      variablesMap: { ROLE: 'admin' },
      url: 'https://staging.acme.corp/',
      refresh: fn(),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('preview-banner')).toHaveTextContent('Signed in as admin on staging');
  },
};

export const BannerTextRequired: Story = {
  args: { draft: createActionDraft('banner'), errorMessage: 'Banner text is required' },
};

export const TabTitle: Story = {
  args: { draft: draftFromAction({ type: 'tab_title', mode: 'prefix', text: '[PROD] ', groupTab: true }) },
};

export const CornerBadgeLongText: Story = {
  args: {
    draft: draftFromAction({ type: 'corner_badge', corner: 'bottom-left', text: '{{$TENANT}}-eu-west-1-very-long-name' }),
  },
};

/** Empty Badge Text: the preview shows the prompt, not a sample value (corner-badges spec §1.6). */
export const NewCornerBadge: Story = {
  args: { draft: createActionDraft('corner_badge') },
};

export const CornerBadgeTextRequired: Story = {
  args: { draft: createActionDraft('corner_badge'), errorMessage: 'Badge text is required' },
};

export const NewDiagonalBanner: Story = {
  args: { draft: createActionDraft('diagonal_banner') },
};

export const EditDiagonalTriangle: Story = {
  args: {
    editingIndex: 0,
    draft: draftFromAction({
      type: 'diagonal_banner',
      corner: 'bottom-left',
      content: 'UAT',
      color: '#1565c0',
      height: '60px',
      distanceFromCorner: '0px',
    }),
  },
};

export const DiagonalBannerTextRequired: Story = {
  args: { draft: createActionDraft('diagonal_banner'), errorMessage: 'Banner text is required' },
};

export const InvalidPredicate: Story = {
  args: {
    draft: { ...createActionDraft(), actionPredicate: '$EVN == x' },
    predicateError: 'Unknown variable $EVN',
  },
};

export const ChangeTypeAndSave: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(canvas.getByTestId('select-action-type'), 'banner');
    await expect(args.onDraftChange).toHaveBeenCalledWith({ actionType: 'banner' });
    await userEvent.click(canvas.getByTestId('btn-save-action'));
    await expect(args.onSave).toHaveBeenCalledTimes(1);
  },
};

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
      type: 'banner',
      position: 'top',
      text: 'PRODUCTION – read only',
      color: '#b91c1c',
      predicate: "$ENV == 'prod'",
    }),
  },
};

/** With a ready Tab Context, the preview fills in `{{$ROLE}}`; the stored text keeps the token. */
export const BannerPreviewWithTabValues: Story = {
  args: {
    editingIndex: 0,
    declaredVariables: ['ROLE'],
    draft: draftFromAction({
      type: 'banner',
      position: 'top',
      text: 'Signed in as {{$ROLE}} on staging',
      color: '#b45309',
    }),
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
  args: { draft: draftFromAction({ type: 'browser-tab', mode: 'prefix', text: '[PROD] ', groupTab: true }) },
};

export const CornerBadgeLongText: Story = {
  args: {
    draft: draftFromAction({
      type: 'corner-badge',
      corner: 'bottom-left',
      text: '{{$TENANT}}-eu-west-1-very-long-name',
    }),
  },
};

/** Empty Badge Text: the preview shows the prompt, not a sample value (corner-badges spec §1.6). */
export const NewCornerBadge: Story = {
  args: { draft: createActionDraft('corner-badge') },
};

export const CornerBadgeTextRequired: Story = {
  args: { draft: createActionDraft('corner-badge'), errorMessage: 'Badge text is required' },
};

export const NewDiagonalBanner: Story = {
  args: { draft: createActionDraft('diagonal-banner') },
};

export const EditDiagonalTriangle: Story = {
  args: {
    editingIndex: 0,
    draft: draftFromAction({
      type: 'diagonal-banner',
      corner: 'bottom-left',
      text: 'UAT',
      color: '#1565c0',
      height: 60,
      distanceFromCorner: 0,
    }),
  },
};

export const DiagonalBannerTextRequired: Story = {
  args: { draft: createActionDraft('diagonal-banner'), errorMessage: 'Banner text is required' },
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

/** Banner action with declared variables: shows quick-insert chips and variable syntax tooltip. */
export const BannerWithVariableHelp: Story = {
  args: {
    draft: createActionDraft('banner'),
    declaredVariables: ['ENV', 'ROLE'],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('action-variable-chips')).toBeVisible();
    await expect(canvas.getByTestId('btn-insert-action-variable-ENV')).toHaveTextContent('{{$ENV}}');
    await userEvent.click(canvas.getByTestId('btn-variable-syntax-help'));
    await expect(canvas.getByTestId('tooltip-variable-syntax')).toBeVisible();
    await expect(canvas.getByTestId('tooltip-variable-syntax')).toHaveTextContent('Missing variables show as blank.');
  },
};

/** Banner action with no declared variables: hides chips and shows empty-state tooltip guidance. */
export const BannerWithoutVariables: Story = {
  args: {
    draft: createActionDraft('banner'),
    declaredVariables: [],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByTestId('action-variable-chips')).toBeNull();
    await userEvent.click(canvas.getByTestId('btn-variable-syntax-help'));
    await expect(canvas.getByTestId('tooltip-variable-syntax')).toBeVisible();
    await expect(canvas.getByTestId('tooltip-variable-syntax')).toHaveTextContent(
      'Add an extraction in Stage 2 to declare variables first.'
    );
  },
};

import type { Meta, StoryObj } from '@storybook/react';
import { within, userEvent, expect } from '@storybook/test';
import { InfoTooltip } from './InfoTooltip';

const SampleContent = () => (
  <>
    <div className="info-tooltip-title">
      <span>Insert variable values</span>
      <span className="info-tooltip-badge">{'{{$VAR}}'}</span>
    </div>
    <p className="info-tooltip-body">
      Wrap any variable name in{' '}
      <code className="info-tooltip-code">{'{{$NAME}}'}</code> to insert its live
      value into this text.
    </p>
    <p className="info-tooltip-foot">
      Missing variables show as blank. Conditions below use{' '}
      <code className="info-tooltip-code">$NAME</code> without braces.
    </p>
  </>
);

const meta = {
  title: 'Atoms/InfoTooltip',
  component: InfoTooltip,
  tags: ['autodocs'],
  args: {
    ariaLabel: 'Variable syntax help',
    triggerTestId: 'btn-variable-syntax-help',
    tooltipTestId: 'tooltip-variable-syntax',
    fullWidth: true,
    children: <SampleContent />,
  },
  decorators: [
    (Story, context) => {
      const theme = context.parameters.theme === 'dark' ? 'dark' : 'light';
      return (
        <div
          data-theme={theme}
          style={{
            background: 'var(--bg-root)',
            color: 'var(--text-main)',
            maxWidth: '340px',
            minHeight: '160px',
            padding: '16px',
            borderRadius: '8px',
          }}
        >
          <div className="form-label-row">
            <span className="form-label">Banner Text *</span>
            <Story />
          </div>
        </div>
      );
    },
  ],
} satisfies Meta<typeof InfoTooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ClosedLight: Story = {};

export const OpenLight: Story = {
  args: {
    defaultOpen: true,
  },
};

export const ClosedDark: Story = {
  parameters: {
    theme: 'dark',
  },
};

export const OpenDark: Story = {
  args: {
    defaultOpen: true,
  },
  parameters: {
    theme: 'dark',
  },
};

export const HoverClickPinAndEscape: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByTestId('btn-variable-syntax-help');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await userEvent.hover(trigger);
    await expect(canvas.getByTestId('tooltip-variable-syntax')).toBeVisible();
    await userEvent.click(trigger);
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await userEvent.unhover(trigger);
    await expect(canvas.getByTestId('tooltip-variable-syntax')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect(canvas.queryByTestId('tooltip-variable-syntax')).toBeNull();
  },
};

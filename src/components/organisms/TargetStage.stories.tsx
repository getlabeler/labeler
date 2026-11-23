import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import { TargetStage } from './TargetStage';

const meta = {
  title: 'Organisms/TargetStage',
  component: TargetStage,
  tags: ['autodocs'],
  args: {
    domain: 'app.labeler.test',
    matchType: 'exact',
    onDomainChange: fn(),
    onMatchTypeChange: fn(),
  },
} satisfies Meta<typeof TargetStage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ExactMatch: Story = {};

export const RegexMatch: Story = { args: { matchType: 'regex', domain: '^.*\\.labeler\\.test$' } };

export const IpHostWithPort: Story = { args: { domain: '192.168.1.20:8443' } };

export const Empty: Story = { args: { domain: '' } };

export const RequiredError: Story = { args: { domain: '', showRequiredError: true } };

export const InvalidRegex: Story = {
  args: { matchType: 'regex', domain: '([a-z', regexError: 'Invalid regular expression: missing )' },
};

export const LongDomain: Story = {
  args: { domain: 'a-very-long-cluster-name-for-the-production-environment.eu-west-1.internal.example.com' },
};

export const TypeDomain: Story = {
  args: { domain: '' },
  play: async ({ canvasElement, args }) => {
    await userEvent.type(within(canvasElement).getByTestId('input-config-domain'), 'x');
    await expect(args.onDomainChange).toHaveBeenCalledWith('x');
  },
};

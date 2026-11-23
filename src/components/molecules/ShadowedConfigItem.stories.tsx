import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { ShadowedConfigItem } from './ShadowedConfigItem';

const meta = {
  title: 'Molecules/ShadowedConfigItem',
  component: ShadowedConfigItem,
  tags: ['autodocs'],
  args: {
    id: 'config-all-prod',
    position: 2,
    name: 'All Prod',
    hiddenBy: { position: 1, name: 'Prod Console Guard' },
    onManageOrder: fn(),
  },
  decorators: [(Story) => <ul style={{ listStyle: 'none', padding: 0 }}><Story /></ul>],
  parameters: { layout: 'padded' },
} satisfies Meta<typeof ShadowedConfigItem>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const LongName: Story = {
  args: { name: 'All production consoles across every region and account', position: 7 },
};

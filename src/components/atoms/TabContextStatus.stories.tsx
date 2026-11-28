import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "@storybook/test";
import { TabContextStatus } from "./TabContextStatus";

const meta = {
  title: "Atoms/TabContextStatus",
  component: TabContextStatus,
  tags: ["autodocs"],
  args: {
    state: "ready",
    onRefresh: fn(),
  },
} satisfies Meta<typeof TabContextStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {
  args: {
    state: "ready",
  },
};

export const Loading: Story = {
  args: {
    state: "loading",
  },
};

export const NoMatch: Story = {
  args: {
    state: "no-match",
    reason: "This configuration does not match this tab.",
  },
};

export const Unavailable: Story = {
  args: {
    state: "unavailable",
    reason: "Labeler cannot read this tab.",
  },
};

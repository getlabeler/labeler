import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "@storybook/test";
import { ConditionWorkbench } from "./ConditionWorkbench";
import type { TabContextHookResult } from "../../../hooks/useTabContext";

const mockTabContextReady: TabContextHookResult = {
  state: "ready",
  variables: [
    { name: "ENV", value: "prod", state: "value" },
    { name: "ROLE", value: "viewer", state: "value" },
    { name: "DEBUG", value: undefined, state: "missing" },
  ],
  variablesMap: {
    ENV: "prod",
    ROLE: "viewer",
    DEBUG: undefined,
  },
  url: "https://state.labeler.test/?local.env=prod&local.role=viewer",
  refresh: fn(),
};

const mockTabContextLoading: TabContextHookResult = {
  state: "loading",
  variables: [],
  variablesMap: {},
  url: undefined,
  refresh: fn(),
};

const meta = {
  title: "Organisms/ConditionWorkbench",
  component: ConditionWorkbench,
  tags: ["autodocs"],
  args: {
    predicate: "",
    isActive: true,
    declaredVariables: ["ENV", "ROLE", "DEBUG"],
    tabContext: mockTabContextReady,
    onChange: fn(),
    onConditionErrorChange: fn(),
  },
} satisfies Meta<typeof ConditionWorkbench>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Unconditional new action, starts on Always */
export const AlwaysUnconditional: Story = {
  args: {
    predicate: "",
  },
};

/** Visual mode with single test showing live result */
export const VisualSingleCondition: Story = {
  args: {
    predicate: "$ENV == 'prod'",
  },
};

/** Visual mode with multiple joined conditions */
export const VisualMultipleConditions: Story = {
  args: {
    predicate: "($ENV == 'prod' or $ENV == 'staging') and $ROLE != 'admin'",
  },
};

/** Visual mode with row validation error */
export const VisualRowValidationError: Story = {
  args: {
    predicate: "",
    declaredVariables: ["ENV", "ROLE"],
  },
};

/** Formula mode with syntax highlighting and suggestions */
export const FormulaModeValid: Story = {
  args: {
    predicate: "$ENV == 'prod' and not ($ROLE contains 'guest')",
  },
};

/** Formula mode with syntax error wavy underline */
export const FormulaModeSyntaxError: Story = {
  args: {
    predicate: "$ENV = 'prod'",
  },
};

/** Complex grouping that disables Visual mode */
export const ComplexGroupingFormulaOnly: Story = {
  args: {
    predicate: "($ENV == 'prod' and $ROLE == 'admin') or $DEBUG",
  },
};

/** Result line in disabled state */
export const ActionDisabled: Story = {
  args: {
    predicate: "$ENV == 'prod'",
    isActive: false,
  },
};

/** Result line in unknown state (tab context loading / mismatch) */
export const UnknownTabContext: Story = {
  args: {
    predicate: "$ENV == 'prod'",
    tabContext: mockTabContextLoading,
  },
};

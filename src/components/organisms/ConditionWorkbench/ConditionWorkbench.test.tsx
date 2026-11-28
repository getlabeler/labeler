import { describe, it, expect, mock } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ConditionWorkbench } from "./ConditionWorkbench";
import type { TabContextHookResult } from "../../../hooks/useTabContext";

describe("ConditionWorkbench Organism", () => {
  const dummyTabContext: TabContextHookResult = {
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
    url: "https://example.com",
    refresh: () => {},
  };

  it("renders unconditional action on Always mode with result line", () => {
    const onChange = mock();
    const html = renderToStaticMarkup(
      <ConditionWorkbench
        predicate=""
        isActive={true}
        declaredVariables={["ENV", "ROLE"]}
        tabContext={dummyTabContext}
        onChange={onChange}
      />
    );

    expect(html).toContain('data-testid="section-action-condition"');
    expect(html).toContain("Show this action");
    expect(html).toContain('data-testid="btn-condition-always"');
    expect(html).toContain('data-testid="btn-condition-only-when"');
    expect(html).toContain('data-testid="condition-result"');
    expect(html).toContain('data-state="always"');
    expect(html).toContain(
      "No condition. This action shows on every page where the configuration applies."
    );
  });

  it("renders conditional action in Visual mode when AST is visual-compatible", () => {
    const onChange = mock();
    const html = renderToStaticMarkup(
      <ConditionWorkbench
        predicate="$ENV == 'prod'"
        isActive={true}
        declaredVariables={["ENV", "ROLE"]}
        tabContext={dummyTabContext}
        onChange={onChange}
      />
    );

    expect(html).toContain('data-testid="tab-condition-visual"');
    expect(html).toContain('data-testid="tab-condition-formula"');
    expect(html).toContain('data-testid="condition-row-0"');
    expect(html).toContain('data-testid="select-condition-variable-0"');
    expect(html).toContain('data-testid="select-condition-test-0"');
    expect(html).toContain('data-testid="input-condition-value-0"');
    expect(html).toContain('value="prod"');
    expect(html).toContain('data-testid="condition-result"');
    expect(html).toContain('data-state="shows"');
  });

  it("renders suggestions when Tab Context is ready", () => {
    const onChange = mock();
    const html = renderToStaticMarkup(
      <ConditionWorkbench
        predicate="$ENV == 'prod'"
        isActive={true}
        declaredVariables={["ENV", "ROLE", "DEBUG"]}
        tabContext={dummyTabContext}
        onChange={onChange}
      />
    );

    expect(html).toContain("Match pages like this one:");
    expect(html).toContain('data-testid="condition-suggestion-ENV"');
    expect(html).toContain('data-testid="condition-suggestion-ROLE"');
    expect(html).toContain('data-testid="condition-suggestion-DEBUG"');
    expect(html).toContain('$ENV is &quot;prod&quot;');
    expect(html).toContain("$DEBUG is missing");
  });

  it("opens complex grouping predicates in Formula mode and disables Visual tab", () => {
    const onChange = mock();
    const complexPredicate = "($ENV == 'prod' and $ROLE == 'admin') or $DEBUG";
    const html = renderToStaticMarkup(
      <ConditionWorkbench
        predicate={complexPredicate}
        isActive={true}
        declaredVariables={["ENV", "ROLE", "DEBUG"]}
        tabContext={dummyTabContext}
        onChange={onChange}
      />
    );

    expect(html).toContain('data-testid="tab-condition-formula"');
    expect(html).toContain('data-testid="notice-condition-visual-unavailable"');
    expect(html).toContain("This condition uses grouping that the visual editor cannot show. Edit it as a formula.");
    expect(html).toContain('data-testid="input-action-predicate"');
    expect(html).toContain('data-testid="predicate-highlight"');
  });

  it("renders no variables notice when configuration declares no variables", () => {
    const onChange = mock();
    const html = renderToStaticMarkup(
      <ConditionWorkbench
        predicate="$SOMETHING == 'x'"
        isActive={true}
        declaredVariables={[]}
        tabContext={dummyTabContext}
        onChange={onChange}
      />
    );

    expect(html).toContain('data-testid="condition-no-variables"');
    expect(html).toContain("A condition tests a variable. Add an extraction first.");
  });

  it("renders disabled state on result line when action is disabled", () => {
    const onChange = mock();
    const html = renderToStaticMarkup(
      <ConditionWorkbench
        predicate="$ENV == 'prod'"
        isActive={false}
        declaredVariables={["ENV"]}
        tabContext={dummyTabContext}
        onChange={onChange}
      />
    );

    expect(html).toContain('data-testid="condition-result"');
    expect(html).toContain('data-state="disabled"');
    expect(html).toContain("This action is disabled. It does not show on any page.");
  });

  it("renders test values section with declared variables", () => {
    const onChange = mock();
    const html = renderToStaticMarkup(
      <ConditionWorkbench
        predicate="$ENV == 'prod'"
        isActive={true}
        declaredVariables={["ENV", "ROLE"]}
        tabContext={dummyTabContext}
        onChange={onChange}
      />
    );

    expect(html).toContain('data-testid="section-test-values"');
    expect(html).toContain('data-testid="test-value-row-ENV"');
    expect(html).toContain('data-testid="select-test-value-state-ENV"');
    expect(html).toContain('data-testid="test-value-row-ROLE"');
    expect(html).toContain('data-testid="btn-reset-test-values"');
  });
});

describe("ConditionWorkbench stored conditions (review findings)", () => {
  it("opens a stored `$ENV != ''` condition without a row error", () => {
    const html = renderToStaticMarkup(
      <ConditionWorkbench predicate="$ENV != ''" declaredVariables={["ENV"]} onChange={() => {}} />
    );
    expect(html).not.toContain("Type a value, or use &quot;is empty&quot;.");
  });
});

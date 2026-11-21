import { describe, it, expect, mock } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RuleTreeGroup } from './RuleTreeGroup';
import type { RuleTreeGroupData } from './RuleTreeGroup';

describe('Organisms', () => {
  describe('RuleTreeGroup', () => {
    const baseGroup: RuleTreeGroupData = {
      id: 'root-1',
      operator: 'AND',
      isNot: false,
      evaluationResult: true,
      conditions: [
        {
          id: 'c1',
          variable: '$ROLE',
          operator: '==',
          value: 'admin',
          isNot: false,
        },
      ],
    };

    it('renders depth 0 group with emerald border and ( Root Group ) title', () => {
      const onChange = mock();
      const html = renderToStaticMarkup(
        <RuleTreeGroup depth={0} group={baseGroup} onChange={onChange} />
      );
      expect(html).toContain('tree-group-box');
      expect(html).toContain('tree-depth-0');
      expect(html).toContain('( Root Group )');
      expect(html).toContain('tree-group-title--0');
      expect(html).toContain('✅ TRUE');
    });

    it('renders depth 1 group with purple border and ( Nested Group ) title', () => {
      const onChange = mock();
      const html = renderToStaticMarkup(
        <RuleTreeGroup depth={1} group={{ ...baseGroup, evaluationResult: false }} onChange={onChange} />
      );
      expect(html).toContain('tree-depth-1');
      expect(html).toContain('( Nested Group )');
      expect(html).toContain('tree-group-title--1');
      expect(html).toContain('⛔ FALSE');
    });

    it('renders depth 2 group with blue border and disables + Add Sub-Group', () => {
      const onChange = mock();
      const html = renderToStaticMarkup(
        <RuleTreeGroup depth={2} maxDepth={2} group={baseGroup} onChange={onChange} />
      );
      expect(html).toContain('tree-depth-2');
      expect(html).toContain('( Nested Sub-Group )');
      expect(html).toContain('tree-group-title--2');
      expect(html).toContain('disabled=""');
      expect(html).toContain('Max nesting depth reached (depth 2)');
    });

    it('renders nested child groups recursively', () => {
      const onChange = mock();
      const nestedGroup: RuleTreeGroupData = {
        id: 'root-recursive',
        operator: 'AND',
        isNot: false,
        conditions: [
          {
            id: 'root-cond',
            variable: '$ROLE',
            operator: '==',
            value: 'admin',
          },
        ],
        children: [
          {
            id: 'child-1',
            operator: 'OR',
            isNot: true,
            conditions: [
              {
                id: 'child-cond-1',
                variable: '$ENV',
                operator: '!=',
                value: 'staging',
              },
            ],
            children: [
              {
                id: 'child-2',
                operator: 'XOR',
                isNot: false,
                conditions: [
                  {
                    id: 'child-cond-2',
                    variable: '$DEBUG_MODE',
                    operator: '==',
                    value: 'true',
                  },
                ],
              },
            ],
          },
        ],
      };

      const html = renderToStaticMarkup(
        <RuleTreeGroup depth={0} maxDepth={2} group={nestedGroup} onChange={onChange} />
      );
      expect(html).toContain('tree-depth-0');
      expect(html).toContain('tree-depth-1');
      expect(html).toContain('tree-depth-2');
      expect(html).toContain('( Root Group )');
      expect(html).toContain('( Nested Group )');
      expect(html).toContain('( Nested Sub-Group )');
      expect(html).toContain('value="admin"');
      expect(html).toContain('value="staging"');
      expect(html).toContain('value="true"');
    });

    it('handles adding a condition to the group', () => {
      const onChange = mock();
      const rendered = RuleTreeGroup({
        depth: 0,
        group: baseGroup,
        availableVariables: ['$ROLE', '$ENV'],
        onChange,
      }) as React.ReactElement<any>;

      const children = React.Children.toArray(rendered.props.children) as any[];
      const actionsRow = children.find((c) => c?.props?.className?.includes('tree-action-btns-row'));
      const addCondBtn = actionsRow.props.children[0];
      addCondBtn.props.onClick();

      expect(onChange).toHaveBeenCalled();
      const updated = onChange.mock.calls[0][0] as RuleTreeGroupData;
      expect(updated.conditions.length).toBe(2);
      expect(updated.conditions[1].variable).toBe('$ROLE');
    });

    it('handles adding a child group', () => {
      const onChange = mock();
      const rendered = RuleTreeGroup({
        depth: 0,
        group: baseGroup,
        availableVariables: ['$ROLE', '$ENV'],
        onChange,
      }) as React.ReactElement<any>;

      const children = React.Children.toArray(rendered.props.children) as any[];
      const actionsRow = children.find((c) => c?.props?.className?.includes('tree-action-btns-row'));
      const addGroupBtn = actionsRow.props.children[1];
      addGroupBtn.props.onClick();

      expect(onChange).toHaveBeenCalled();
      const updated = onChange.mock.calls[0][0] as RuleTreeGroupData;
      expect(updated.children?.length).toBe(1);
      expect(updated.children?.[0].operator).toBe('OR');
    });

    it('handles toggling group NOT invert', () => {
      const onChange = mock();
      const rendered = RuleTreeGroup({
        depth: 0,
        group: baseGroup,
        onChange,
      }) as React.ReactElement<any>;

      const header = rendered.props.children[0];
      const controls = header.props.children[1];
      const notToggle = controls.props.children[0];
      notToggle.props.onChange(true);

      expect(onChange).toHaveBeenCalledWith(
        expect.objectContaining({ isNot: true })
      );
    });

    it('handles changing group logical operator', () => {
      const onChange = mock();
      const rendered = RuleTreeGroup({
        depth: 0,
        group: baseGroup,
        onChange,
      }) as React.ReactElement<any>;

      const header = rendered.props.children[0];
      const selectorWrap = header.props.children[0];
      const opSelect = selectorWrap.props.children[1];
      opSelect.props.onChange('XOR');

      expect(onChange).toHaveBeenCalledWith(
        expect.objectContaining({ operator: 'XOR' })
      );
    });
  });
});

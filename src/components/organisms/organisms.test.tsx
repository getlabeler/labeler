import { describe, it, expect, mock } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RuleTreeGroup } from './RuleTreeGroup';
import type { RuleTreeGroupData } from './RuleTreeGroup';
import { ConfigurationCard } from './ConfigurationCard';
import { ActionsList } from './ActionsList';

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

  describe('ConfigurationCard', () => {
    it('renders name, pattern, and action chips', () => {
      const html = renderToStaticMarkup(
        <ConfigurationCard
          id="test-card-1"
          name="Production Cluster"
          pattern="exact: prod.example.com"
          order={1}
          actions={[{ type: 'border' }, { type: 'banner' }]}
        />
      );
      expect(html).toContain('Production Cluster');
      expect(html).toContain('prod.example.com');
      expect(html).toContain('action-chip-badge--border');
      expect(html).toContain('action-chip-badge--banner');
      expect(html).toContain('data-testid="config-card-test-card-1"');
    });

    it('renders winning active badge when isWinning is true', () => {
      const html = renderToStaticMarkup(
        <ConfigurationCard
          id="test-card-2"
          name="Active Match"
          pattern="prefix: prod"
          isWinning={true}
        />
      );
      expect(html).toContain('#1 WINNING ACTIVE');
    });

    it('renders disabled status when isActive is false', () => {
      const html = renderToStaticMarkup(
        <ConfigurationCard
          id="test-card-3"
          name="Disabled Card"
          pattern="exact: dev.local"
          isActive={false}
        />
      );
      expect(html).toContain('DISABLED');
      expect(html).toContain('is-disabled');
    });

    it('renders toggle button and ellipsis menu when handlers are provided', () => {
      const html = renderToStaticMarkup(
        <ConfigurationCard
          id="test-card-4"
          name="Menu Card"
          pattern="exact: test.dev"
          isActive={true}
          onToggleActive={() => {}}
          onEdit={() => {}}
          onClone={() => {}}
          onDelete={() => {}}
        />
      );
      expect(html).toContain('data-testid="toggle-active-test-card-4"');
      expect(html).toContain('data-testid="menu-trigger-test-card-4"');
    });
  });

  describe('ActionsList', () => {
    it('renders empty state when actions array is empty', () => {
      const html = renderToStaticMarkup(
        <ActionsList
          actions={[]}
          onAddActionClick={() => {}}
          onEditAction={() => {}}
          onDeleteAction={() => {}}
          onMoveUpAction={() => {}}
          onMoveDownAction={() => {}}
        />
      );
      expect(html).toContain('data-testid="section-actions-list"');
      expect(html).toContain('data-testid="btn-add-action"');
      expect(html).toContain('data-testid="actions-list-empty"');
      expect(html).toContain('0 Actions');
    });

    it('renders list of multiple actions in ordered sequence', () => {
      const html = renderToStaticMarkup(
        <ActionsList
          actions={[
            { type: 'page_border', color: '#ff0000', width: '4px' },
            { type: 'banner', position: 'top', content: 'STAGING' },
            { type: 'tab_title', mode: 'prefix', text: '[PROD] ' },
          ]}
          onAddActionClick={() => {}}
          onEditAction={() => {}}
          onDeleteAction={() => {}}
          onMoveUpAction={() => {}}
          onMoveDownAction={() => {}}
        />
      );
      expect(html).toContain('data-testid="section-actions-list"');
      expect(html).toContain('3 Actions');
      expect(html).toContain('data-testid="action-item-0"');
      expect(html).toContain('data-testid="action-item-1"');
      expect(html).toContain('data-testid="action-item-2"');
    });

    it('triggers onAddActionClick when add action button is clicked', () => {
      const onAddActionClick = mock();
      const rendered = ActionsList({
        actions: [],
        onAddActionClick,
        onEditAction: () => {},
        onDeleteAction: () => {},
        onMoveUpAction: () => {},
        onMoveDownAction: () => {},
      }) as React.ReactElement<any>;

      const children = React.Children.toArray(rendered.props.children) as any[];
      const header = children.find((c) => c?.props?.className?.includes('pipeline-spec-header'));
      const addBtn = header.props.children[1];
      addBtn.props.onClick();
      expect(onAddActionClick).toHaveBeenCalled();
    });

    it('renders expanded editor inside the edited action item when editingIndex matches', () => {
      const html = renderToStaticMarkup(
        <ActionsList
          actions={[
            { type: 'page_border', color: '#ff0000', width: '4px' },
            { type: 'banner', position: 'top', content: 'STAGING' },
          ]}
          editingIndex={1}
          editorContent={<div data-testid="inline-editing-tile">Inline Tile Editor</div>}
          onAddActionClick={() => {}}
          onEditAction={() => {}}
          onDeleteAction={() => {}}
          onMoveUpAction={() => {}}
          onMoveDownAction={() => {}}
        />
      );
      expect(html).toContain('data-testid="action-item-0"');
      expect(html).toContain('data-testid="action-item-1"');
      expect(html).toContain('action-item-expanded');
      expect(html).toContain('data-testid="inline-editing-tile"');
      expect(html).toContain('Inline Tile Editor');
    });

    it('renders new action editor tile when editingIndex is null and editorContent is provided', () => {
      const html = renderToStaticMarkup(
        <ActionsList
          actions={[]}
          editingIndex={null}
          editorContent={<div data-testid="new-action-editor">New Action Editor</div>}
          onAddActionClick={() => {}}
          onEditAction={() => {}}
          onDeleteAction={() => {}}
          onMoveUpAction={() => {}}
          onMoveDownAction={() => {}}
        />
      );
      expect(html).toContain('data-testid="action-item-new"');
      expect(html).toContain('data-testid="new-action-editor"');
      expect(html).not.toContain('data-testid="actions-list-empty"');
    });

    it('triggers onReorderActions callback when an action item receives drop event', () => {
      const onReorderActions = mock();
      const rendered = ActionsList({
        actions: [
          { type: 'page_border', color: '#ff0000', width: '4px' },
          { type: 'banner', position: 'top', content: 'TEST' },
        ],
        onAddActionClick: () => {},
        onEditAction: () => {},
        onDeleteAction: () => {},
        onMoveUpAction: () => {},
        onMoveDownAction: () => {},
        onReorderActions,
      }) as React.ReactElement<any>;

      const children = React.Children.toArray(rendered.props.children) as any[];
      const listContainer = children.find((c) => c?.props?.className === 'action-items-list');
      const items = React.Children.toArray(listContainer.props.children) as any[];
      const secondItem = items[1];

      // Simulate drop of item 0 onto item 1
      const mockEvent = {
        preventDefault: mock(),
        dataTransfer: {
          getData: () => '0',
        },
      };
      secondItem.props.onDrop(mockEvent, 1);
      expect(onReorderActions).toHaveBeenCalledWith(0, 1);
    });
  });
});

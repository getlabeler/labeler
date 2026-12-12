import { describe, it, expect, mock } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RuleTreeGroup } from './RuleTreeGroup';
import type { RuleTreeGroupData } from './RuleTreeGroup';
import { ConfigurationCard } from './ConfigurationCard';
import { ActionsList, type ActionsListProps } from './ActionsList';
import { ReorderableList } from './ReorderableList';
import { initialReorderState, type ReorderState } from './reorderable-list-machine';
import type { Action } from '../../schema/configuration';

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

    it('renders disabled status when isActive is false', () => {
      const html = renderToStaticMarkup(
        <ConfigurationCard
          id="test-card-3"
          name="Disabled Card"
          pattern="exact: dev.local"
          isActive={false}
          status="disabled"
        />
      );
      expect(html).toContain('Disabled');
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
      // The trigger shows the Edit icon, not the ⋮ glyph.
      expect(html).toMatch(/data-testid="menu-trigger-test-card-4"[^>]*><svg[^>]*class="icon-edit"/);
      expect(html).toContain('aria-label="Configuration Menu Card menu"');
      expect(html).not.toContain('⋮');
    });
  });

  describe('ActionsList', () => {
    const threeActions: Action[] = [
      { id: 'act-1', type: 'page-border', color: '#dc2626', width: 4 },
      { id: 'act-2', type: 'banner', position: 'top', text: 'STAGING' },
      { id: 'act-3', type: 'browser-tab', mode: 'prefix', text: '[PROD] ' },
    ];

    const renderList = (props: Partial<ActionsListProps> = {}) =>
      renderToStaticMarkup(
        <ActionsList
          actions={threeActions}
          onAddActionClick={() => {}}
          onEditAction={() => {}}
          onDeleteAction={() => {}}
          onReorderActions={() => {}}
          {...props}
        />
      );

    const liftedAt = (key: string, order = ['0', '1', '2']): ReorderState => ({
      ...initialReorderState,
      lift: { key, originKeys: ['0', '1', '2'], order },
      announcement: `Lifted Action #${Number(key) + 1}`,
    });

    /** Opening tag of the element with this test ID, or null. */
    const tag = (html: string, id: string) =>
      html.match(new RegExp(`<[a-z]+[^>]*data-testid="${id}"[^>]*>`))?.[0] ?? null;

    it('renders empty state when actions array is empty', () => {
      const html = renderList({ actions: [] });
      expect(html).toContain('data-testid="section-actions-list"');
      expect(html).toContain('data-testid="btn-add-action"');
      expect(html).toContain('data-testid="actions-list-empty"');
      expect(html).toContain('0 Configured');
    });

    it('renders list of multiple actions in ordered sequence', () => {
      const html = renderList();
      expect(html).toContain('3 Configured');
      expect(html.indexOf('data-testid="action-item-0"')).toBeLessThan(html.indexOf('data-testid="action-item-1"'));
      expect(html.indexOf('data-testid="action-item-1"')).toBeLessThan(html.indexOf('data-testid="action-item-2"'));
    });

    it('shows only a grip button per action at rest, keyed by array index', () => {
      const html = renderList();
      for (const index of [0, 1, 2]) {
        expect(tag(html, `action-drag-handle-${index}`)).toStartWith('<button');
        expect(tag(html, `btn-move-up-action-${index}`)).toBeNull();
        expect(tag(html, `btn-move-down-action-${index}`)).toBeNull();
      }
      expect(tag(html, 'action-reorder-status')).toContain('aria-live="polite"');
    });

    it('does not make the whole action card draggable', () => {
      const html = renderList();
      for (const index of [0, 1, 2]) {
        expect(tag(html, `action-item-${index}`)).not.toContain('draggable');
      }
    });

    it('shows chevrons only on the lifted action, disabled at the first position', () => {
      const html = renderList({ initialReorderState: liftedAt('0') });
      expect(tag(html, 'btn-move-up-action-0')).toContain('disabled');
      expect(tag(html, 'btn-move-down-action-0')).not.toContain('disabled');
      expect(tag(html, 'btn-move-up-action-1')).toBeNull();
      expect(html).toContain('Lifted Action #1');
    });

    it('disables the down chevron when the lifted action is last', () => {
      const html = renderList({ initialReorderState: liftedAt('2') });
      expect(tag(html, 'btn-move-up-action-2')).not.toContain('disabled');
      expect(tag(html, 'btn-move-down-action-2')).toContain('disabled');
    });

    it('numbers actions by their shown position while one is lifted and moved', () => {
      const html = renderList({ initialReorderState: liftedAt('0', ['1', '0', '2']) });
      expect(tag(html, 'btn-action-menu-1')).toContain('aria-label="Action 1 menu"');
      expect(tag(html, 'btn-action-menu-0')).toContain('aria-label="Action 2 menu"');
    });

    it('labels rows as "Action #N <type badge>" and forwards drops to onReorderActions', () => {
      const onReorderActions = mock();
      const rendered = ActionsList({
        actions: threeActions,
        onAddActionClick: () => {},
        onEditAction: () => {},
        onDeleteAction: () => {},
        onReorderActions,
      }) as React.ReactElement<any>;

      const findList = (node: any): any => {
        if (!node || typeof node !== 'object') return null;
        if (node.type === ReorderableList) return node;
        for (const child of React.Children.toArray(node.props?.children)) {
          const found = findList(child);
          if (found) return found;
        }
        return null;
      };
      const list = findList(rendered);
      expect(list.props.entity).toBe('action');
      expect(list.props.getKey(threeActions[1], 1)).toBe('1');
      expect(list.props.getLabel(threeActions[0], 0)).toBe('Action #1 Page Border');
      expect(list.props.getLabel(threeActions[1], 1)).toBe('Action #2 Top Banner');
      expect(list.props.getLabel(threeActions[2], 2)).toBe('Action #3 Tab Title');

      list.props.onReorder(0, 2);
      expect(onReorderActions).toHaveBeenCalledWith(0, 2);
    });

    it('triggers onAddActionClick when add action button is clicked', () => {
      const onAddActionClick = mock();
      const rendered = ActionsList({
        actions: [],
        onAddActionClick,
        onEditAction: () => {},
        onDeleteAction: () => {},
        onReorderActions: () => {},
      }) as React.ReactElement<any>;

      // The list renders a PipelineStage, which owns the + button.
      expect(rendered.props.addTestId).toBe('btn-add-action');
      rendered.props.onAdd();
      expect(onAddActionClick).toHaveBeenCalled();
    });

    it('renders expanded editor inside the edited action item when editingIndex matches', () => {
      const html = renderList({
        actions: threeActions.slice(0, 2),
        editingIndex: 1,
        editorContent: <div data-testid="inline-editing-tile">Inline Tile Editor</div>,
      });
      expect(html).toContain('data-testid="action-item-0"');
      expect(html).toContain('data-testid="action-item-1"');
      expect(html).toContain('action-item-expanded');
      expect(html).toContain('data-testid="inline-editing-tile"');
    });

    it('renders new action editor tile when editingIndex is null and editorContent is provided', () => {
      const html = renderList({
        actions: [],
        editingIndex: null,
        editorContent: <div data-testid="new-action-editor">New Action Editor</div>,
      });
      expect(html).toContain('data-testid="action-item-new"');
      expect(html).toContain('data-testid="new-action-editor"');
      expect(html).not.toContain('data-testid="actions-list-empty"');
    });
  });
});

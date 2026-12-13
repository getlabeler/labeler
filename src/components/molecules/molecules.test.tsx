import { describe, it, expect, mock } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SearchInput } from './SearchInput';
import { ExtractionRow } from './ExtractionRow';
import type { ExtractionData } from './ExtractionRow';
import { TransformationRow } from './TransformationRow';
import type { Transformation } from '../../schema/configuration';
import { RuleTreeConditionRow } from './RuleTreeConditionRow';
import type { ConditionData } from './RuleTreeConditionRow';
import { SidepanelHeader } from './SidepanelHeader';
import { ActionListItem } from './ActionListItem';
import { ConfirmDialog } from './ConfirmDialog';
import { EllipsisMenu } from '../EllipsisMenu';
import { AllConfigRow } from './AllConfigRow';
import { AppliedConfigCard } from './AppliedConfigCard';

describe('Molecules', () => {
  describe('SearchInput', () => {
    it('renders with search icon by default (List view)', () => {
      const onChange = mock();
      const html = renderToStaticMarkup(
        <SearchInput value="" onChange={onChange} placeholder="Search rules..." />
      );
      expect(html).toContain('search-icon');
      expect(html).toContain('🔍');
      expect(html).toContain('with-icon');
      expect(html).toContain('placeholder="Search rules..."');
    });

    it('renders without search icon when showIcon=false (Manage view)', () => {
      const onChange = mock();
      const html = renderToStaticMarkup(
        <SearchInput value="" onChange={onChange} showIcon={false} />
      );
      expect(html).not.toContain('search-icon');
      expect(html).not.toContain('🔍');
      expect(html).not.toContain('with-icon');
    });

    it('displays clear button when value is non-empty', () => {
      const onChange = mock();
      const html = renderToStaticMarkup(
        <SearchInput value="test-filter" onChange={onChange} />
      );
      expect(html).toContain('search-clear-btn');
      expect(html).toContain('✕');
    });

    it('triggers onClear callback when clear button is clicked', () => {
      const onChange = mock();
      const onClear = mock();
      const rendered = SearchInput({
        value: 'active-value',
        onChange,
        onClear,
      }) as React.ReactElement<any>;
      // Find the clear button among children of the wrap div
      const children = React.Children.toArray(rendered.props.children);
      const clearBtn = children.find(
        (child: any) => child?.props?.['data-testid'] === 'search-input-clear'
      ) as any;
      expect(clearBtn).toBeDefined();
      clearBtn.props.onClick();
      expect(onClear).toHaveBeenCalled();
    });
  });

  describe('ExtractionRow', () => {
    const baseData: ExtractionData = {
      source: 'domain',
      domainLevel: 'SUBDOMAIN_1',
      targetVariable: '$ENV',
      defaultValue: 'production',
    };

    // Code review (Gemini 7): an error that is not a pattern or variable error stays visible.
    it('shows any other error of a page title row under Assign Variable', () => {
      const html = renderToStaticMarkup(
        <ExtractionRow
          index={0}
          data={{ source: 'title', type: 'title', targetVariable: 'P' }}
          error="Some other problem."
          onChange={mock()}
          onRemove={mock()}
        />
      );
      expect(html).toContain('Some other problem.');
      expect(html).toContain('extraction-row-title-help-0');
    });

    it('renders domain source with domain level options', () => {
      const onChange = mock();
      const onRemove = mock();
      const html = renderToStaticMarkup(
        <ExtractionRow index={0} data={baseData} onChange={onChange} onRemove={onRemove} />
      );
      expect(html).toContain('Extraction #1');
      expect(html).toContain('Full Domain');
      expect(html).toContain('HOSTNAME');
      expect(html).toContain('TLD');
      expect(html).toContain('DOMAIN');
      expect(html).toContain('SUBDOMAIN_N');
      expect(html).toContain('value="$ENV"');
      expect(html).toContain('value="production"');
    });

    it('places every field on its own line (no side-by-side grid)', () => {
      const variants: ExtractionData[] = [
        { source: 'domain', domainLevel: 'SUBDOMAIN_N', subdomainIndex: 2, targetVariable: 'ENV' },
        { source: 'path', pathSegment: 1, targetVariable: 'ENV' },
        { source: 'query', queryKey: 'tenant', targetVariable: 'ENV' },
        { source: 'hash', hashKey: 'section', targetVariable: 'ENV' },
      ];
      for (const data of variants) {
        const html = renderToStaticMarkup(
          <ExtractionRow index={0} data={data} onChange={mock()} onRemove={mock()} />
        );
        expect(html).not.toContain('grid-2');
        expect(html).not.toContain('grid-3');
        expect(html).toContain('class="form-stack"');
      }
    });

    it('shows each domain level option once (no duplicate legacy options)', () => {
      const html = renderToStaticMarkup(
        <ExtractionRow index={0} data={baseData} onChange={mock()} onRemove={mock()} />
      );
      expect(html).not.toContain('value="subdomain1"');
      expect(html).not.toContain('value="subdomain_n"');
      expect(html).not.toContain('Subdomain 1');
      expect(html.match(/<option value="SUBDOMAIN_1"/g)?.length).toBe(1);
    });

    it.each([
      ['SUBDOMAIN_1', 'SUBDOMAIN_1'],
      ['SUBDOMAIN_2', 'SUBDOMAIN_2'],
      ['DOMAIN', 'DOMAIN'],
      ['TLD', 'TLD'],
      ['HOSTNAME', 'HOSTNAME'],
    ] as const)('selects the domain level option %s', (level, expected) => {
      const html = renderToStaticMarkup(
        <ExtractionRow
          index={0}
          data={{ source: 'domain', domainLevel: level, targetVariable: 'ENV' }}
          onChange={mock()}
          onRemove={mock()}
        />
      );
      expect(html).toContain(`<option value="${expected}" selected="">`);
    });

    it('selects HOSTNAME when no domain level is stored', () => {
      const html = renderToStaticMarkup(
        <ExtractionRow index={0} data={{ source: 'domain', targetVariable: 'ENV' }} onChange={mock()} onRemove={mock()} />
      );
      expect(html).toContain('<option value="HOSTNAME" selected="">');
    });

    it('renders subdomainIndex input when SUBDOMAIN_N is selected', () => {
      const onChange = mock();
      const onRemove = mock();
      const domainNData: ExtractionData = {
        source: 'domain',
        domainLevel: 'SUBDOMAIN_N',
        subdomainIndex: 4,
        targetVariable: 'SHARD_ID',
        defaultValue: 'shard-0',
      };
      const html = renderToStaticMarkup(
        <ExtractionRow index={0} data={domainNData} onChange={onChange} onRemove={onRemove} />
      );
      expect(html).toContain('Subdomain Index (N');
      expect(html).toContain('value="4"');
    });

    it('renders path source with path segment options', () => {
      const onChange = mock();
      const onRemove = mock();
      const pathData: ExtractionData = {
        source: 'path',
        pathSegment: 2,
        targetVariable: '$CLUSTER',
      };
      const html = renderToStaticMarkup(
        <ExtractionRow index={1} data={pathData} onChange={onChange} onRemove={onRemove} />
      );
      expect(html).toContain('Path Segment');
      expect(html).toContain('2 (Segment 2)');
    });

    it('renders query source with queryKey input', () => {
      const onChange = mock();
      const onRemove = mock();
      const queryData: ExtractionData = {
        source: 'query',
        queryKey: 'tenant_id',
        targetVariable: '$TENANT',
      };
      const html = renderToStaticMarkup(
        <ExtractionRow index={2} data={queryData} onChange={onChange} onRemove={onRemove} />
      );
      expect(html).toContain('Query Param Key');
      expect(html).toContain('value="tenant_id"');
    });

    it('renders hash source with hashKey input', () => {
      const onChange = mock();
      const onRemove = mock();
      const hashData: ExtractionData = {
        source: 'hash',
        hashKey: 'section',
        targetVariable: '$HASH_VAR',
      };
      const html = renderToStaticMarkup(
        <ExtractionRow index={3} data={hashData} onChange={onChange} onRemove={onRemove} />
      );
      expect(html).toContain('Hash Key / Fragment');
      expect(html).toContain('value="section"');
    });

    it('renders validation error state with is-invalid and form-error-msg', () => {
      const onChange = mock();
      const onRemove = mock();
      const html = renderToStaticMarkup(
        <ExtractionRow
          index={0}
          data={baseData}
          onChange={onChange}
          onRemove={onRemove}
          error="Assign Variable cannot be blank."
        />
      );
      expect(html).toContain('is-invalid');
      expect(html).toContain('has-error');
      expect(html).toContain('form-error-msg');
      expect(html).toContain('Assign Variable cannot be blank.');
    });

    it('triggers onRemove when remove button is clicked', () => {
      const onChange = mock();
      const onRemove = mock();
      const rendered = ExtractionRow({
        index: 0,
        data: baseData,
        onChange,
        onRemove,
      }) as React.ReactElement<any>;
      const header = rendered.props.children[0];
      const removeBtn = header.props.children[1];
      removeBtn.props.onClick();
      expect(onRemove).toHaveBeenCalled();
    });
  });

  describe('TransformationRow', () => {
    const step: Transformation = { id: 't1', operation: 'to-upper', sourceVariable: 'ENV', targetVariable: 'ENV_UPPER' };
    const render = (props: Partial<React.ComponentProps<typeof TransformationRow>> = {}) =>
      renderToStaticMarkup(
        <TransformationRow
          step={step}
          position={1}
          availableVariables={['ENV', 'ROLE']}
          onChange={mock()}
          onDelete={mock()}
          {...props}
        />
      );

    it('renders the step with $-prefixed variable names and test ids', () => {
      const html = render();
      expect(html).toContain('Step #1');
      expect(html).toContain('data-testid="transformation-step-t1"');
      expect(html).toContain('data-testid="select-transformation-operation-t1"');
      expect(html).toContain('data-testid="select-transformation-source-t1"');
      expect(html).toContain('data-testid="input-transformation-target-t1"');
      expect(html).toContain('data-testid="btn-delete-transformation-t1"');
      expect(html).toContain('>$ENV</option>');
      expect(html).toContain('>$ROLE</option>');
      expect(html).toContain('value="ENV_UPPER"');
      expect(html).toContain('Uppercase (to-upper)');
    });

    it('marks a source that does not exist at this position', () => {
      const html = render({ step: { id: 't1', operation: 'trim', sourceVariable: 'GONE' } });
      expect(html).toContain('$GONE (not available)');
    });

    it('shows an operation without an editor form as read-only', () => {
      const html = render({ step: { id: 't1', operation: 'future-op', sourceVariable: 'ENV' } as unknown as Transformation });
      expect(html).toContain('not editable here yet');
      expect(html).toContain('data-testid="text-transformation-operation-t1"');
      expect(html).not.toContain('<select id="transformation-operation-t1"');
    });

    it('renders the validation error state', () => {
      const html = render({ error: 'Select a source variable.' });
      expect(html).toContain('has-error');
      expect(html).toContain('data-testid="error-transformation-t1"');
      expect(html).toContain('Select a source variable.');
    });
  });

  describe('RuleTreeConditionRow', () => {
    const baseCond: ConditionData = {
      variable: '$ROLE',
      operator: '==',
      value: 'admin',
      isNot: false,
    };

    it('renders condition row components correctly', () => {
      const onChange = mock();
      const onRemove = mock();
      const html = renderToStaticMarkup(
        <RuleTreeConditionRow
          condition={baseCond}
          availableVariables={['$ROLE', '$ENV']}
          onChange={onChange}
          onRemove={onRemove}
        />
      );
      expect(html).toContain('tree-cond-row');
      expect(html).toContain('$ROLE');
      expect(html).toContain('==');
      expect(html).toContain('value="admin"');
      expect(html).toContain('btn-not-toggle');
      expect(html).toContain('btn-tree-remove');
    });

    it('renders active NOT toggle when isNot is true', () => {
      const onChange = mock();
      const onRemove = mock();
      const html = renderToStaticMarkup(
        <RuleTreeConditionRow
          condition={{ ...baseCond, isNot: true }}
          onChange={onChange}
          onRemove={onRemove}
        />
      );
      expect(html).toContain('btn-not-toggle active');
    });

    it('renders validation error message when error is provided', () => {
      const onChange = mock();
      const onRemove = mock();
      const html = renderToStaticMarkup(
        <RuleTreeConditionRow
          condition={baseCond}
          onChange={onChange}
          onRemove={onRemove}
          error="Comparison value cannot be empty."
        />
      );
      expect(html).toContain('tree-cond-error');
      expect(html).toContain('Comparison value cannot be empty.');
    });

    it('triggers onRemove when remove button is clicked', () => {
      const onChange = mock();
      const onRemove = mock();
      const rendered = RuleTreeConditionRow({
        condition: baseCond,
        onChange,
        onRemove,
      }) as React.ReactElement<any>;
      const row = rendered.props.children[0];
      const removeBtn = row.props.children[4];
      removeBtn.props.onClick();
      expect(onRemove).toHaveBeenCalled();
    });
  });

  describe('SidepanelHeader', () => {
    it('renders title, manage button, and add button correctly', () => {
      const onManage = mock();
      const onAdd = mock();
      const html = renderToStaticMarkup(
        <SidepanelHeader
          title="Labeler"
          onManageClick={onManage}
          onAddClick={onAdd}
        />
      );
      expect(html).toContain('panel-header');
      expect(html).toContain('Labeler');
      expect(html).toContain('⚙ Manage');
      expect(html).toContain('+ Add');
    });

    it('renders version badge when badge prop is provided', () => {
      const html = renderToStaticMarkup(
        <SidepanelHeader title="Labeler" badge="v2.4" />
      );
      expect(html).toContain('v2.4');
    });
  });

  describe('EllipsisMenu', () => {
    it('renders a custom trigger in place of the ⋮ glyph', () => {
      const html = renderToStaticMarkup(
        <EllipsisMenu testId="t" trigger={<span className="custom-trigger">E</span>} options={[]} />
      );
      expect(html).toContain('<span class="custom-trigger">E</span>');
      expect(html).not.toContain('⋮');
    });

    it('renders trigger button with aria attributes and testId', () => {
      const html = renderToStaticMarkup(
        <EllipsisMenu
          testId="menu-test"
          options={[{ label: 'Edit', onClick: () => {} }]}
        />
      );
      expect(html).toContain('data-testid="menu-test"');
      expect(html).toContain('class="ellipsis-menu-btn"');
      expect(html).toContain('aria-haspopup="menu"');
      expect(html).toContain('aria-expanded="false"');
      expect(html).toContain('⋮');
      // Dropdown should not be present when closed
      expect(html).not.toContain('ellipsis-menu-dropdown');
    });

    it('renders open dropdown box with options and role=menu when defaultOpen=true', () => {
      const onEdit = mock();
      const onDelete = mock();
      const html = renderToStaticMarkup(
        <EllipsisMenu
          testId="menu-open-test"
          defaultOpen={true}
          options={[
            { label: 'Edit', onClick: onEdit },
            { label: 'Delete', onClick: onDelete, variant: 'danger' },
          ]}
        />
      );
      expect(html).toContain('ellipsis-menu-dropdown');
      expect(html).toContain('role="menu"');
      expect(html).toContain('data-testid="menu-item-edit"');
      expect(html).toContain('data-testid="menu-item-delete"');
      expect(html).toContain('ellipsis-menu-option--danger');
    });

    it('renders left-aligned dropdown class when align=left', () => {
      const html = renderToStaticMarkup(
        <EllipsisMenu
          defaultOpen={true}
          align="left"
          options={[{ label: 'Option 1', onClick: () => {} }]}
        />
      );
      expect(html).toContain('ellipsis-menu-dropdown align-left');
    });

    it('renders disabled attribute on disabled options', () => {
      const html = renderToStaticMarkup(
        <EllipsisMenu
          defaultOpen={true}
          options={[
            { label: 'Active Option', onClick: () => {} },
            { label: 'Disabled Option', onClick: () => {}, disabled: true },
          ]}
        />
      );
      expect(html).toContain('Active Option');
      expect(html).toContain('Disabled Option');
      expect(html).toContain('disabled=""');
    });
  });

  describe('ActionListItem', () => {
    /** Finds the EllipsisMenu element in a rendered (not mounted) ActionListItem tree. */
    const findMenu = (node: any): any => {
      if (!node || typeof node !== 'object') return null;
      if (node.type === EllipsisMenu) return node;
      for (const child of React.Children.toArray(node.props?.children)) {
        const hit = findMenu(child);
        if (hit) return hit;
      }
      return null;
    };

    it('renders the thumbnail, type, color text and summary', () => {
      const html = renderToStaticMarkup(
        <ActionListItem
          action={{
            type: 'page-border',
            color: '#D32F2F',
            width: 4,
            style: 'solid',
            pulse: true,
            pulseDuration: 3,
          }}
          index={0}
          onEdit={() => {}}
          onDelete={() => {}}
        />
      );
      expect(html).toContain('data-testid="action-item-0"');
      // No index badge: the list order and the grip label give the position.
      expect(html).not.toContain('action-index-');
      expect(html).toContain('data-testid="action-thumbnail-0"');
      expect(html).toContain('action-thumbnail-page-border');
      expect(html).toMatch(/data-testid="action-type-badge-0"[^>]*>Page Border</);
      expect(html).toMatch(/data-testid="action-swatch-0"[^>]*>#D32F2F</);
      expect(html).toContain('data-testid="action-summary-0"');
      expect(html).toContain('4px solid, pulse: 3s');
      // At rest the card shows only the edit-icon menu trigger; the trash can is in the menu.
      expect(html).toContain('data-testid="btn-action-menu-0"');
      expect(html).toContain('icon-edit');
      expect(html).not.toContain('icon-trash');
      expect(html).not.toContain('icon-gear-wrench');
      expect(html).not.toContain('data-testid="btn-delete-action-0"');
      expect(html).not.toContain('is-disabled');
      expect(html).not.toContain('action-disabled-0');
    });

    it('marks a switched-off action as disabled', () => {
      const html = renderToStaticMarkup(
        <ActionListItem
          action={{ type: 'banner', text: 'OFF', enabled: false }}
          index={2}
          onEdit={() => {}}
          onDelete={() => {}}
        />
      );
      expect(html).toContain('action-card-thumb is-disabled');
      expect(html).toMatch(/data-testid="action-disabled-2"[^>]*>Disabled</);
    });

    it('lists Edit, Clone, Disable and Delete in the open menu', () => {
      const html = renderToStaticMarkup(
        <EllipsisMenu
          defaultOpen
          options={
            findMenu(
              ActionListItem({
                action: { type: 'banner', text: 'X' },
                index: 0,
                onEdit: () => {},
                onClone: () => {},
                onToggleActive: () => {},
                onDelete: () => {},
              })
            ).props.options
          }
        />
      );
      const labels = [...html.matchAll(/role="menuitem"[^>]*>(?:<span[^>]*>.*?<\/span>)?([A-Za-z]+)</g)].map((m) => m[1]);
      expect(labels).toEqual(['Edit', 'Clone', 'Disable', 'Delete']);
      expect(html).toContain('data-testid="btn-edit-action-0"');
      expect(html).toContain('data-testid="btn-clone-action-0"');
      expect(html).toContain('data-testid="btn-toggle-action-0"');
      expect(html).toContain('data-testid="btn-delete-action-0"');
      expect(html).toContain('icon-edit');
      expect(html).toContain('icon-trash');
    });

    it('renders a banner action without its own reorder controls or native drag', () => {
      const html = renderToStaticMarkup(
        <ActionListItem
          action={{
            type: 'banner',
            position: 'top',
            text: 'CRITICAL',
          }}
          index={1}
          onEdit={() => {}}
          onDelete={() => {}}
        />
      );
      expect(html).toContain('data-testid="action-item-1"');
      expect(html).toMatch(/data-testid="action-type-badge-1"[^>]*>Top Banner</);
      expect(html).toContain('action-thumbnail-banner');
      expect(html).toContain("Top banner: &#x27;CRITICAL&#x27;");
      // The grip and chevrons belong to the ReorderableList row, not the card.
      expect(html).not.toContain('action-drag-handle');
      expect(html).not.toContain('btn-move-');
      expect(html).not.toContain('draggable');
    });

    it('names the menu trigger by the shown position when one is given', () => {
      const html = renderToStaticMarkup(
        <ActionListItem
          action={{ type: 'banner', text: 'MOVED' }}
          index={0}
          position={2}
          onEdit={() => {}}
          onDelete={() => {}}
        />
      );
      expect(html).toContain('data-testid="action-item-0"');
      expect(html).toContain('aria-label="Action 3 menu"');
    });

    it('wires Edit, Clone, Disable/Enable and Delete to their handlers', () => {
      const onEdit = mock();
      const onClone = mock();
      const onToggleActive = mock();
      const onDelete = mock();
      const render = (enabled?: boolean) =>
        findMenu(
          ActionListItem({
            action: { type: 'browser-tab', text: '[PROD] ', mode: 'prefix', ...(enabled === undefined ? {} : { enabled }) },
            index: 1,
            onEdit,
            onClone,
            onToggleActive,
            onDelete,
          })
        );

      const menu = render();
      expect(menu.props.openOnHover).toBe(true);
      expect(menu.props.testId).toBe('btn-action-menu-1');
      const option = (testId: string) => menu.props.options.find((o: any) => o.testId === testId);
      option('btn-edit-action-1').onClick();
      expect(onEdit).toHaveBeenCalledWith(1);
      option('btn-clone-action-1').onClick();
      expect(onClone).toHaveBeenCalledWith(1);
      expect(option('btn-toggle-action-1').label).toBe('Disable');
      option('btn-toggle-action-1').onClick();
      expect(onToggleActive).toHaveBeenCalledWith(1);
      expect(option('btn-delete-action-1').variant).toBe('danger');
      option('btn-delete-action-1').onClick();
      expect(onDelete).toHaveBeenCalledWith(1);

      const offMenu = render(false);
      expect(offMenu.props.options.find((o: any) => o.testId === 'btn-toggle-action-1').label).toBe('Enable');
    });

    it('hides Clone and Disable when their handlers are missing', () => {
      const menu = findMenu(
        ActionListItem({ action: { type: 'banner', text: 'X' }, index: 0, onEdit: () => {}, onDelete: () => {} })
      );
      expect(menu.props.options.map((o: any) => o.label)).toEqual(['Edit', 'Delete']);
    });

    it('renders expanded tile view with children when isExpanded is true', () => {
      const html = renderToStaticMarkup(
        <ActionListItem
          action={{ type: 'banner', text: 'TEST' }}
          index={0}
          isExpanded={true}
          onEdit={() => {}}
          onDelete={() => {}}
        >
          <div data-testid="custom-expanded-editor">Inline Editor Content</div>
        </ActionListItem>
      );
      expect(html).toContain('action-item-expanded');
      expect(html).toContain('data-testid="action-item-0"');
      expect(html).toContain('data-testid="custom-expanded-editor"');
      expect(html).toContain('Inline Editor Content');
      expect(html).not.toContain('action-item-controls');
    });

    it('renders condition line as plain sentence when visual model recognizes it', () => {
      const html = renderToStaticMarkup(
        <ActionListItem
          action={{ type: 'banner', text: 'TEST', predicate: "($ENV == 'prod' or $ENV == 'staging') and $ROLE != 'admin'" }}
          index={0}
          onEdit={() => {}}
          onDelete={() => {}}
        />
      );
      expect(html).toContain('data-testid="action-conditional-0"');
      expect(html).toContain('Only when');
      expect(html).toContain(
        '<span><span class="action-predicate-var">ENV</span> is one of &quot;prod&quot;, &quot;staging&quot;</span> and <span><span class="action-predicate-var">ROLE</span> is not &quot;admin&quot;</span>'
      );
    });

    it('renders status tags correctly when tab context is ready', () => {
      const config = {
        name: 'Test',
        extractions: [{ type: 'local-storage' as const, key: 'role', targetVariable: 'ROLE' }],
        transformations: [],
      };

      // Shows here
      const showsHtml = renderToStaticMarkup(
        <ActionListItem
          action={{ type: 'banner', text: 'TEST', predicate: "$ROLE == 'viewer'" }}
          index={0}
          onEdit={() => {}}
          onDelete={() => {}}
          tabContext={{ state: 'ready', variablesMap: { ROLE: 'viewer' } }}
          declaredVariables={new Set(['ROLE'])}
          config={config}
        />
      );
      expect(showsHtml).toContain('data-testid="action-status-0"');
      expect(showsHtml).toContain('data-state="shows"');
      expect(showsHtml).toContain('Shows here');

      // Hidden here
      const hiddenHtml = renderToStaticMarkup(
        <ActionListItem
          action={{ type: 'banner', text: 'TEST', predicate: "$ROLE == 'admin'" }}
          index={1}
          onEdit={() => {}}
          onDelete={() => {}}
          tabContext={{ state: 'ready', variablesMap: { ROLE: 'viewer' } }}
          declaredVariables={new Set(['ROLE'])}
          config={config}
        />
      );
      expect(hiddenHtml).toContain('data-testid="action-status-1"');
      expect(hiddenHtml).toContain('data-state="hidden"');
      expect(hiddenHtml).toContain('Hidden here');
      expect(hiddenHtml).toContain('False: $ROLE == &#x27;admin&#x27; ($ROLE is &quot;viewer&quot;)');

      // Disabled action -> no status tag, only Disabled tag
      const disabledHtml = renderToStaticMarkup(
        <ActionListItem
          action={{ type: 'banner', text: 'TEST', predicate: "$ROLE == 'viewer'", enabled: false }}
          index={2}
          onEdit={() => {}}
          onDelete={() => {}}
          tabContext={{ state: 'ready', variablesMap: { ROLE: 'viewer' } }}
          declaredVariables={new Set(['ROLE'])}
          config={config}
        />
      );
      expect(disabledHtml).toContain('data-testid="action-disabled-2"');
      expect(disabledHtml).not.toContain('action-status-2');

      // Tab context loading -> no status tag
      const loadingHtml = renderToStaticMarkup(
        <ActionListItem
          action={{ type: 'banner', text: 'TEST', predicate: "$ROLE == 'viewer'" }}
          index={3}
          onEdit={() => {}}
          onDelete={() => {}}
          tabContext={{ state: 'loading' }}
          declaredVariables={new Set(['ROLE'])}
          config={config}
        />
      );
      expect(loadingHtml).not.toContain('action-status-3');
    });

    it('renders danger border, error line and Never shows for invalid predicate', () => {
      const html = renderToStaticMarkup(
        <ActionListItem
          action={{ type: 'banner', text: 'TEST', predicate: "$EVN == 'dev'" }}
          index={0}
          onEdit={() => {}}
          onDelete={() => {}}
          tabContext={{ state: 'ready', variablesMap: {} }}
          declaredVariables={new Set(['ROLE'])}
        />
      );
      expect(html).toContain('has-condition-error');
      expect(html).toContain('data-testid="action-condition-error-0"');
      expect(html).toContain('$EVN is not declared');
      expect(html).toContain('data-state="invalid"');
      expect(html).toContain('Never shows');
    });
  });

  describe('ConfirmDialog', () => {
    it('renders with title, "Are you sure?" message, and action buttons when open', () => {
      const html = renderToStaticMarkup(
        <ConfirmDialog
          isOpen={true}
          title="Delete Configuration"
          message="Are you sure?"
          confirmLabel="Delete"
          cancelLabel="Cancel"
          onConfirm={() => {}}
          onCancel={() => {}}
          testId="dialog-confirm-delete"
        />
      );
      expect(html).toContain('data-testid="dialog-confirm-delete"');
      expect(html).toContain('Delete Configuration');
      expect(html).toContain('Are you sure?');
      expect(html).toContain('data-testid="btn-confirm-delete"');
      expect(html).toContain('data-testid="btn-cancel-delete"');
      expect(html).toContain('modal-overlay active');
    });

    it('does not render markup when isOpen is false', () => {
      const html = renderToStaticMarkup(
        <ConfirmDialog
          isOpen={false}
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      );
      expect(html).toBe('');
    });

    it('renders custom labels and classes correctly', () => {
      const html = renderToStaticMarkup(
        <ConfirmDialog
          isOpen={true}
          title="Custom Delete"
          message="Are you sure you want to remove this?"
          confirmLabel="Yes, Remove"
          cancelLabel="No, Keep"
          onConfirm={() => {}}
          onCancel={() => {}}
          testId="dialog-custom-confirm"
        />
      );
      expect(html).toContain('data-testid="dialog-custom-confirm"');
      expect(html).toContain('Custom Delete');
      expect(html).toContain('Are you sure you want to remove this?');
      expect(html).toContain('Yes, Remove');
      expect(html).toContain('No, Keep');
    });

    it('uses custom button test IDs and plain styling when not danger', () => {
      const html = renderToStaticMarkup(
        <ConfirmDialog
          isOpen={true}
          title="Replace all configurations?"
          message={<>You have <strong>3 configurations</strong>.</>}
          confirmLabel="Proceed"
          onConfirm={() => {}}
          onCancel={() => {}}
          testId="dialog-confirm-import"
          confirmTestId="btn-confirm-proceed"
          cancelTestId="btn-confirm-cancel"
          danger={false}
        />
      );
      expect(html).toContain('data-testid="btn-confirm-proceed"');
      expect(html).toContain('data-testid="btn-confirm-cancel"');
      expect(html).not.toContain('btn-confirm-delete');
      expect(html).toContain('<strong>3 configurations</strong>');
    });
  });
});

describe('Current Tab View rows are valid buttons (phrasing content only)', () => {
  const insideButton = (html: string) => html.match(/<button[^>]*>([\s\S]*)<\/button>/)?.[1] ?? '';

  it('AllConfigRow has no <div> inside its button', () => {
    const html = renderToStaticMarkup(
      <AllConfigRow
        id="c1"
        position={2}
        name="Prod"
        pattern="prod.example.com"
        status="shadowed"
        hiddenBy={{ position: 1, name: 'Guard' }}
      />,
    );
    expect(html).toStartWith('<button');
    expect(insideButton(html)).toContain('Prod');
    expect(insideButton(html)).not.toContain('<div');
  });

  it('AppliedConfigCard has no <div> inside its button', () => {
    const html = renderToStaticMarkup(
      <AppliedConfigCard
        id="c1"
        position={1}
        name="Prod"
        pattern="prod.example.com"
        moreTriggers={1}
        actions={[{ type: 'banner' }]}
        onShare={() => {}}
      />,
    );
    // The card holds two sibling buttons (open and Share); neither holds a <div> or a button.
    const buttons = html.match(/<button[^>]*>(.*?)<\/button>/g) ?? [];
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain('Prod');
    expect(buttons[0]).toContain('data-testid="btn-open-applied"');
    expect(buttons[1]).toContain('data-testid="btn-share-applied"');
    for (const button of buttons) {
      expect(button).not.toContain('<div');
      expect(button.slice(7)).not.toContain('<button');
    }
  });

  it('AppliedConfigCard shows Share only with onShare', () => {
    const props = { id: 'c1', position: 1, name: 'Prod', pattern: 'p.test' };
    expect(renderToStaticMarkup(<AppliedConfigCard {...props} />)).not.toContain('btn-share-applied');
    expect(renderToStaticMarkup(<AppliedConfigCard {...props} onShare={() => {}} />)).toContain(
      'aria-label="Share configuration Prod"',
    );
  });
});

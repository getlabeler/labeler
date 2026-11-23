import { describe, it, expect, mock } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SearchInput } from './SearchInput';
import { ExtractionRow } from './ExtractionRow';
import type { ExtractionData } from './ExtractionRow';
import { TransformationRow } from './TransformationRow';
import type { TransformationData } from './TransformationRow';
import { RuleTreeConditionRow } from './RuleTreeConditionRow';
import type { ConditionData } from './RuleTreeConditionRow';
import { SidepanelHeader } from './SidepanelHeader';
import { ActionListItem } from './ActionListItem';
import { ConfirmDialog } from './ConfirmDialog';
import { EllipsisMenu } from '../EllipsisMenu';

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
      subdomainLevel: 'subdomain1',
      targetVariable: '$ENV',
      defaultValue: 'production',
    };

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
        { source: 'domain', sourceVariable: 'SUBDOMAIN_N', subdomainIndex: 2, targetVariable: 'ENV' },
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
      ['subdomain1', 'SUBDOMAIN_1'],
      ['subdomain2', 'SUBDOMAIN_2'],
      ['domain', 'HOSTNAME'],
      ['SUBDOMAIN_1', 'SUBDOMAIN_1'],
    ])('selects the spec option for legacy stored value %s', (legacy, expected) => {
      const html = renderToStaticMarkup(
        <ExtractionRow
          index={0}
          data={{ source: 'domain', subdomainLevel: legacy, targetVariable: 'ENV' }}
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

    it('renders subdomainIndex input for legacy stored value subdomain_n', () => {
      const html = renderToStaticMarkup(
        <ExtractionRow
          index={0}
          data={{ source: 'domain', subdomainLevel: 'subdomain_n', subdomainIndex: 3, targetVariable: 'ENV' }}
          onChange={mock()}
          onRemove={mock()}
        />
      );
      expect(html).toContain('Subdomain Index (N');
      expect(html).toContain('value="3"');
    });

    it('renders subdomainIndex input when SUBDOMAIN_N is selected', () => {
      const onChange = mock();
      const onRemove = mock();
      const domainNData: ExtractionData = {
        source: 'domain',
        sourceVariable: 'SUBDOMAIN_N',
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
    const baseTrans: TransformationData = {
      sourceVariable: '$ENV',
      targetVariable: '$ENV_UPPER',
      operation: 'to-upper',
    };

    it('renders to-upper operation', () => {
      const onChange = mock();
      const onRemove = mock();
      const html = renderToStaticMarkup(
        <TransformationRow index={0} data={baseTrans} onChange={onChange} onRemove={onRemove} />
      );
      expect(html).toContain('Transformation #1');
      expect(html).toContain('to-upper (Uppercase)');
      expect(html).toContain('value="$ENV"');
      expect(html).toContain('value="$ENV_UPPER"');
    });

    it('renders split-take operation with delimiter, side, and count inputs', () => {
      const onChange = mock();
      const onRemove = mock();
      const splitData: TransformationData = {
        sourceVariable: '$CLUSTER',
        operation: 'split-take',
        splitDelimiter: '/',
        splitSide: 'right',
        splitTake: 2,
      };
      const html = renderToStaticMarkup(
        <TransformationRow index={1} data={splitData} onChange={onChange} onRemove={onRemove} />
      );
      expect(html).toContain('Delimiter');
      expect(html).toContain('value="/"');
      expect(html).toContain('Side');
      expect(html).toContain('Take Count');
      expect(html).toContain('value="2"');
    });

    it('renders custom-js operation with snippet input', () => {
      const onChange = mock();
      const onRemove = mock();
      const jsData: TransformationData = {
        sourceVariable: '$ROLE',
        operation: 'custom-js',
        customJs: 'return value.toUpperCase();',
      };
      const html = renderToStaticMarkup(
        <TransformationRow index={2} data={jsData} onChange={onChange} onRemove={onRemove} />
      );
      expect(html).toContain('Custom JS Snippet');
      expect(html).toContain('value="return value.toUpperCase();"');
    });

    it('renders validation error state', () => {
      const onChange = mock();
      const onRemove = mock();
      const html = renderToStaticMarkup(
        <TransformationRow
          index={0}
          data={baseTrans}
          onChange={onChange}
          onRemove={onRemove}
          error="Input variable cannot be blank."
        />
      );
      expect(html).toContain('is-invalid');
      expect(html).toContain('has-error');
      expect(html).toContain('Input variable cannot be blank.');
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
    it('renders action item with index, type badge, swatch, and summary', () => {
      const html = renderToStaticMarkup(
        <ActionListItem
          action={{
            type: 'page_border',
            color: '#D32F2F',
            width: '4px',
            style: 'solid',
            pulse: true,
            pulseDuration: 3,
          }}
          index={0}
          isFirst={true}
          isLast={false}
          onEdit={() => {}}
          onDelete={() => {}}
          onMoveUp={() => {}}
          onMoveDown={() => {}}
        />
      );
      expect(html).toContain('data-testid="action-item-0"');
      expect(html).toContain('data-testid="action-index-0"');
      expect(html).toContain('#1');
      expect(html).toContain('data-testid="action-type-badge-0"');
      expect(html).toContain('page_border');
      expect(html).toContain('data-testid="action-summary-0"');
      expect(html).toContain('4px solid, pulse: 3s');
      expect(html).toContain('data-testid="action-drag-handle-0"');
      expect(html).not.toContain('data-testid="btn-move-up-action-0"');
      expect(html).not.toContain('data-testid="btn-move-down-action-0"');
      expect(html).toContain('icon-gear-wrench');
      expect(html).toContain('icon-trash');
      expect(html).toContain('data-testid="btn-edit-action-0"');
      expect(html).toContain('data-testid="btn-delete-action-0"');
    });

    it('renders drag handle and does not render arrow buttons', () => {
      const html = renderToStaticMarkup(
        <ActionListItem
          action={{
            type: 'banner',
            position: 'top',
            content: 'CRITICAL',
          }}
          index={1}
          isFirst={false}
          isLast={true}
          onEdit={() => {}}
          onDelete={() => {}}
        />
      );
      expect(html).toContain('data-testid="action-item-1"');
      expect(html).toContain('data-testid="action-index-1"');
      expect(html).toContain('#2');
      expect(html).toContain('data-testid="action-type-badge-1"');
      expect(html).toContain('banner');
      expect(html).toContain("Top banner: &#x27;CRITICAL&#x27;");
      expect(html).toContain('data-testid="action-drag-handle-1"');
      expect(html).not.toContain('data-testid="btn-move-down-action-1"');
      expect(html).not.toContain('data-testid="btn-move-up-action-1"');
    });

    it('triggers edit and delete handlers', () => {
      const onEdit = mock();
      const onDelete = mock();

      const rendered = ActionListItem({
        action: { type: 'tab_title', text: '[PROD] ', mode: 'prefix' },
        index: 1,
        onEdit,
        onDelete,
      }) as React.ReactElement<any>;

      const children = React.Children.toArray(rendered.props.children) as any[];
      const controls = children.find((c) => c?.props?.className?.includes('action-item-controls'));
      const buttons = React.Children.toArray(controls.props.children) as any[];

      const editBtn = buttons.find((b) => b?.props?.['data-testid'] === 'btn-edit-action-1');
      const deleteBtn = buttons.find((b) => b?.props?.['data-testid'] === 'btn-delete-action-1');

      editBtn.props.onClick();
      expect(onEdit).toHaveBeenCalledWith(1);

      deleteBtn.props.onClick();
      expect(onDelete).toHaveBeenCalledWith(1);
    });

    it('renders expanded tile view with children when isExpanded is true', () => {
      const html = renderToStaticMarkup(
        <ActionListItem
          action={{ type: 'banner', content: 'TEST' }}
          index={0}
          isFirst={true}
          isLast={false}
          isExpanded={true}
          onEdit={() => {}}
          onDelete={() => {}}
          onMoveUp={() => {}}
          onMoveDown={() => {}}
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

    it('renders drag handle with grip dots icon and drag states', () => {
      const htmlNormal = renderToStaticMarkup(
        <ActionListItem
          action={{ type: 'page_border', color: '#ff0000', width: '4px' }}
          index={0}
          isFirst={true}
          isLast={false}
          onEdit={() => {}}
          onDelete={() => {}}
          onMoveUp={() => {}}
          onMoveDown={() => {}}
        />
      );
      expect(htmlNormal).toContain('data-testid="action-drag-handle-0"');
      expect(htmlNormal).toContain('action-drag-handle');
      expect(htmlNormal).toContain('drag-handle-dots');
      expect(htmlNormal).toContain('title="Drag to reorder"');

      const htmlDragging = renderToStaticMarkup(
        <ActionListItem
          action={{ type: 'banner', content: 'TEST' }}
          index={1}
          isFirst={false}
          isLast={true}
          isDragging={true}
          isDragOver={true}
          onEdit={() => {}}
          onDelete={() => {}}
          onMoveUp={() => {}}
          onMoveDown={() => {}}
        />
      );
      expect(htmlDragging).toContain('is-dragging');
      expect(htmlDragging).toContain('is-drag-over');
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
  });
});

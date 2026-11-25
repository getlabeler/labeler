import { describe, it, expect, mock } from 'bun:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StatusBadge } from './StatusBadge';
import { ActionChip } from './ActionChip';
import { OperatorSelect } from './OperatorSelect';
import { NotToggle } from './NotToggle';
import { ToggleSwitch } from './ToggleSwitch';
import { EditIcon, TrashIcon } from './Icons';

describe('Atoms', () => {
  describe('StatusBadge', () => {
    it('renders winning active badge with emerald style and #1 WINNING ACTIVE text', () => {
      const html = renderToStaticMarkup(<StatusBadge variant="winning" order={1} />);
      expect(html).toContain('status-badge--winning');
      expect(html).toContain('#1 WINNING ACTIVE');
      expect(html).toContain('role="status"');
    });

    it('renders shadowed badge with amber style and warning icon', () => {
      const html = renderToStaticMarkup(<StatusBadge variant="shadowed" />);
      expect(html).toContain('status-badge--shadowed');
      expect(html).toContain('⚠️ SHADOWED');
    });

    it('renders inactive order badge with gray style', () => {
      const html = renderToStaticMarkup(<StatusBadge variant="inactive" order={3} />);
      expect(html).toContain('status-badge--inactive');
      expect(html).toContain('#3 ORDER');
    });

    it('renders matched true badge', () => {
      const html = renderToStaticMarkup(<StatusBadge variant="matched" />);
      expect(html).toContain('status-badge--matched');
      expect(html).toContain('✅ TRUE');
    });

    it('renders skipped false badge', () => {
      const html = renderToStaticMarkup(<StatusBadge variant="skipped" />);
      expect(html).toContain('status-badge--skipped');
      expect(html).toContain('⛔ FALSE');
    });

    it('renders custom label when provided', () => {
      const html = renderToStaticMarkup(<StatusBadge variant="winning" label="Custom Active Rule" />);
      expect(html).toContain('Custom Active Rule');
    });
  });

  describe('ActionChip', () => {
    it('renders Banner chip with blue styling', () => {
      const html = renderToStaticMarkup(<ActionChip type="banner" />);
      expect(html).toContain('action-chip-badge--banner');
      expect(html).toContain('Banner');
      expect(html).toContain('●');
    });

    it('renders Border chip with purple styling', () => {
      const html = renderToStaticMarkup(<ActionChip type="border" />);
      expect(html).toContain('action-chip-badge--border');
      expect(html).toContain('Border');
    });

    it('renders Corner Badge chip with orange styling', () => {
      const html = renderToStaticMarkup(<ActionChip type="corner-badge" />);
      expect(html).toContain('action-chip-badge--corner-badge');
      expect(html).toContain('Corner Badge');
    });

    it('renders Diagonal Banner chip', () => {
      const html = renderToStaticMarkup(<ActionChip type="diagonal-banner" />);
      expect(html).toContain('action-chip-badge--diagonal-banner');
      expect(html).toContain('Diagonal Banner');
    });

    it('renders Tab Title chip with cyan styling', () => {
      const html = renderToStaticMarkup(<ActionChip type="tab-title" />);
      expect(html).toContain('action-chip-badge--tab-title');
      expect(html).toContain('Tab Title');
    });

    it('renders conditional indicator and result status (true)', () => {
      const html = renderToStaticMarkup(
        <ActionChip type="banner" isConditional result={true} label="Prod Banner" />
      );
      expect(html).toContain('⚡');
      expect(html).toContain('is-true');
      expect(html).toContain('✓');
      expect(html).toContain('Prod Banner');
    });

    it('renders conditional indicator and result status (false)', () => {
      const html = renderToStaticMarkup(
        <ActionChip type="border" isConditional result={false} />
      );
      expect(html).toContain('⚡');
      expect(html).toContain('is-false');
      expect(html).toContain('✕');
    });
  });

  describe('OperatorSelect', () => {
    it('renders AND operator with emerald class', () => {
      const onChange = mock();
      const html = renderToStaticMarkup(<OperatorSelect value="AND" onChange={onChange} />);
      expect(html).toContain('tree-op-select--and');
      expect(html).toContain('<option value="AND" selected=""');
    });

    it('renders OR operator with purple class', () => {
      const onChange = mock();
      const html = renderToStaticMarkup(<OperatorSelect value="OR" onChange={onChange} />);
      expect(html).toContain('tree-op-select--or');
      expect(html).toContain('<option value="OR" selected=""');
    });

    it('renders XOR operator with indigo class', () => {
      const onChange = mock();
      const html = renderToStaticMarkup(<OperatorSelect value="XOR" onChange={onChange} />);
      expect(html).toContain('tree-op-select--xor');
      expect(html).toContain('<option value="XOR" selected=""');
    });

    it('renders descriptions when showDescription is enabled', () => {
      const onChange = mock();
      const html = renderToStaticMarkup(
        <OperatorSelect value="AND" onChange={onChange} showDescription />
      );
      expect(html).toContain('AND (All true)');
      expect(html).toContain('OR (Any true)');
      expect(html).toContain('XOR (Exclusive OR)');
    });
  });

  describe('NotToggle', () => {
    it('renders inactive state', () => {
      const onChange = mock();
      const html = renderToStaticMarkup(<NotToggle active={false} onChange={onChange} />);
      expect(html).toContain('btn-not-toggle');
      expect(html).not.toContain('active');
      expect(html).toContain('aria-pressed="false"');
    });

    it('renders active state with active class', () => {
      const onChange = mock();
      const html = renderToStaticMarkup(<NotToggle active={true} onChange={onChange} />);
      expect(html).toContain('btn-not-toggle active');
      expect(html).toContain('aria-pressed="true"');
    });

    it('triggers onChange when clicked', () => {
      const onChange = mock();
      const rendered = NotToggle({ active: false, onChange }) as ReactElement<any>;
      rendered.props.onClick();
      expect(onChange).toHaveBeenCalledWith(true);
    });
  });

  describe('ToggleSwitch', () => {
    it('renders Always Run active when isConditional is false', () => {
      const onChange = mock();
      const html = renderToStaticMarkup(<ToggleSwitch isConditional={false} onChange={onChange} />);
      expect(html).toContain('exec-rule-segmented');
      expect(html).toContain('exec-rule-opt active');
      expect(html).toContain('⚡ Always Run');
      expect(html).toContain('🌲 Rule Tree (Conditional)');
    });

    it('renders Rule Tree active with is-cond when isConditional is true', () => {
      const onChange = mock();
      const html = renderToStaticMarkup(<ToggleSwitch isConditional={true} onChange={onChange} />);
      expect(html).toContain('exec-rule-opt active is-cond');
    });
  });

  describe('Icons', () => {
    it('renders EditIcon with icon-edit class, the open square and the pen', () => {
      const html = renderToStaticMarkup(<EditIcon size={16} title="Edit Item" />);
      expect(html).toContain('icon-edit');
      expect(html).toContain('M11 4H4a2 2 0 0 0-2 2v14');
      expect(html).toContain('M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15');
      expect(html).toContain('width="16"');
      expect(html).toContain('height="16"');
      expect(html).toContain('<title>Edit Item</title>');
      expect(html).toContain('role="img"');
    });

    it('renders TrashIcon with icon-trash class and trash can elements', () => {
      const html = renderToStaticMarkup(<TrashIcon size={18} title="Delete Item" />);
      expect(html).toContain('icon-trash');
      expect(html).toContain('width="18"');
      expect(html).toContain('height="18"');
      expect(html).toContain('<title>Delete Item</title>');
      expect(html).toContain('polyline');
    });
  });
});

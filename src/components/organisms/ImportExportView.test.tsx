import { describe, it, expect } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ImportExportView } from './ImportExportView';
import { Toast } from '../atoms/Toast';
import { Button } from '../Button';
import { SidepanelHeader } from '../molecules/SidepanelHeader';

const noop = () => {};
const render = (props: Partial<React.ComponentProps<typeof ImportExportView>> = {}) =>
  renderToStaticMarkup(
    <ImportExportView
      exportableCount={3}
      storedItemCount={3}
      onBack={noop}
      onExport={noop}
      onImport={noop}
      {...props}
    />,
  );

/** The opening tag of the element with `testId`. */
const tag = (html: string, testId: string) => html.match(new RegExp(`<[^>]*data-testid="${testId}"[^>]*>`))?.[0] ?? '';

describe('ImportExportView', () => {
  it('renders the view, back button, export and import controls', () => {
    const html = render();
    for (const id of ['view-import-export', 'btn-back', 'btn-export', 'export-status', 'input-import-file', 'input-import-json', 'btn-import']) {
      expect(html).toContain(`data-testid="${id}"`);
    }
    expect(html).toContain('Import / Export');
    expect(html).toContain('labeler-config.json');
    expect(tag(html, 'input-import-file')).toContain('accept=".json,application/json"');
  });

  it('reuses the design-system button classes', () => {
    const html = render();
    expect(tag(html, 'btn-back')).toContain('class="btn-tool"');
    expect(tag(html, 'btn-export')).toContain('class="btn-tool"');
    expect(tag(html, 'btn-import')).toContain('class="btn-primary-orange"');
  });

  it('shows the export count', () => {
    expect(render()).toContain('3 configurations');
    expect(render({ exportableCount: 1, storedItemCount: 1 })).toContain('1 configuration<');
  });

  it('disables export and says "Nothing to export" when nothing is valid', () => {
    const html = render({ exportableCount: 0, storedItemCount: 0 });
    expect(tag(html, 'btn-export')).toContain('disabled');
    expect(html).toContain('Nothing to export');
  });

  it('notes the invalid items that export skips', () => {
    const html = render({ exportableCount: 2, storedItemCount: 3 });
    expect(html).toContain('data-testid="export-skipped-note"');
    expect(html).toContain('1 invalid item will not be exported.');
    expect(render()).not.toContain('export-skipped-note');
  });

  it('notes skipped invalid items even when nothing is valid', () => {
    const html = render({ exportableCount: 0, storedItemCount: 2 });
    expect(html).toContain('Nothing to export');
    expect(html).toContain('2 invalid items will not be exported.');
  });

  it('keeps Import disabled while the stored count is unknown', () => {
    const html = render({ storedItemCount: null, initialText: '[]' });
    expect(tag(html, 'btn-import')).toContain('disabled');
    expect(html).not.toContain('export-skipped-note');
  });

  it('disables Import while the text box is empty', () => {
    expect(tag(render(), 'btn-import')).toContain('disabled');
    expect(tag(render({ initialText: '[]' }), 'btn-import')).not.toContain('disabled');
  });

  it('does not show the confirmation dialog or an error at first', () => {
    const html = render({ initialText: '[]' });
    expect(html).not.toContain('dialog-confirm-import');
    expect(html).not.toContain('import-error');
  });

  it('Bug 3: surfaces Layer 2 warnings from a valid v1 import file', () => {
    const jsonWithWarnings = JSON.stringify({
      schemaVersion: 1,
      configurations: [
        {
          id: 'cfg-warn',
          name: 'Warn Config',
          triggers: [{ type: 'host', pattern: 'app.example.com' }],
          extractions: [{ type: 'domain', part: 'domain', targetVariable: 'ENV' }],
          actions: [
            { type: 'banner', text: 'Env: $ENV', predicate: "$NOPE == 'x'" },
          ],
        },
      ],
    });
    const html = render({ initialText: jsonWithWarnings });
    expect(html).toContain('data-testid="import-warnings"');
    expect(html).toContain('$NOPE');
    expect(html).toContain('$ENV');
  });
});

describe('Button', () => {
  it('adds extra classes after the variant class', () => {
    const html = renderToStaticMarkup(<Button variant="orange" className="btn-confirm-delete" text="Go" />);
    expect(html).toContain('class="btn-primary-orange btn-confirm-delete"');
    expect(renderToStaticMarkup(<Button variant="tool" text="Go" />)).toContain('class="btn-tool"');
  });
});

describe('Toast', () => {
  it('renders a status message', () => {
    const html = renderToStaticMarkup(<Toast message="Imported 2 configurations" testId="toast-import-success" />);
    expect(html).toContain('role="status"');
    expect(html).toContain('data-testid="toast-import-success"');
    expect(html).toContain('Imported 2 configurations');
    expect(html).not.toContain('Dismiss message');
  });

  it('renders an error as an alert with a dismiss button', () => {
    const html = renderToStaticMarkup(<Toast message="Failed" tone="error" onDismiss={noop} />);
    expect(html).toContain('role="alert"');
    expect(html).toContain('toast--error');
    expect(html).toContain('aria-label="Dismiss message"');
    expect(html).toContain('data-testid="btn-toast-dismiss"');
  });

  it('renders nothing for an empty message', () => {
    expect(renderToStaticMarkup(<Toast message="" />)).toBe('');
  });
});

describe('SidepanelHeader more menu', () => {
  it('shows the ⋮ menu only when onImportExportClick is set', () => {
    expect(renderToStaticMarkup(<SidepanelHeader />)).not.toContain('btn-header-menu');
    const html = renderToStaticMarkup(<SidepanelHeader onImportExportClick={noop} />);
    expect(html).toContain('data-testid="btn-header-menu"');
    expect(html).toContain('aria-label="More actions"');
  });

  it('highlights the menu while the Import / Export View shows', () => {
    const active = renderToStaticMarkup(<SidepanelHeader onImportExportClick={noop} activeView="import-export" />);
    expect(active).toContain('header-more-menu active');
    const idle = renderToStaticMarkup(<SidepanelHeader onImportExportClick={noop} activeView="manage" />);
    expect(idle).not.toContain('header-more-menu active');
  });
});

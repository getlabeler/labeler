import { describe, it, expect } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Configuration } from '../../schema';
import { ShareDialog } from '../molecules/ShareDialog';
import { ConfirmDialog } from '../molecules/ConfirmDialog';
import { PasteConfigurationView } from './PasteConfigurationView';
import { SHARE_NOTICE } from '../../services/config-share';

const noop = () => {};
const tag = (html: string, testId: string) => html.match(new RegExp(`<[^>]*data-testid="${testId}"[^>]*>`))?.[0] ?? '';

describe('ShareDialog', () => {
  const html = renderToStaticMarkup(
    <ShareDialog
      name="Staging cluster"
      shareCode="labeler1:abc"
      onCopyCode={noop}
      onCopyJson={noop}
      onDownload={noop}
      onClose={noop}
    />,
  );

  it('renders the title, the read-only code box, the notice and every button', () => {
    expect(html).toContain('Share &quot;Staging cluster&quot;');
    for (const id of ['dialog-share', 'share-code', 'share-notice', 'btn-copy-share-code', 'btn-copy-share-json', 'btn-share-download', 'btn-share-close']) {
      expect(html).toContain(`data-testid="${id}"`);
    }
    expect(tag(html, 'share-code')).toContain('readOnly');
    expect(html).toContain('labeler1:abc');
    expect(html).toContain(SHARE_NOTICE);
  });

  it('is a modal dialog and makes Copy share code the primary button', () => {
    expect(tag(html, 'dialog-share')).toContain('role="dialog"');
    expect(tag(html, 'dialog-share')).toContain('aria-modal="true"');
    expect(tag(html, 'btn-copy-share-code')).toContain('btn-primary-orange');
  });

  it('shows the copy error only when there is one', () => {
    expect(html).not.toContain('share-error');
    const failed = renderToStaticMarkup(
      <ShareDialog
        name="x"
        shareCode="labeler1:abc"
        error="Could not copy. Select the code and copy it."
        onCopyCode={noop}
        onCopyJson={noop}
        onDownload={noop}
        onClose={noop}
      />,
    );
    expect(tag(failed, 'share-error')).toContain('role="alert"');
    expect(failed).toContain('Could not copy. Select the code and copy it.');
  });
});

describe('ShareDialog: no share code (code review finding 5)', () => {
  it('disables Copy share code when the code could not be made', () => {
    const html = renderToStaticMarkup(
      <ShareDialog name="x" shareCode="" onCopyCode={noop} onCopyJson={noop} onDownload={noop} onClose={noop} />,
    );
    expect(tag(html, 'btn-copy-share-code')).toContain('disabled');
    expect(tag(html, 'btn-copy-share-json')).not.toContain('disabled');
  });
});

describe('PasteConfigurationView', () => {
  const stored: Configuration[] = [{ id: 'a', name: 'A', triggers: [{ type: 'host', pattern: 'a.example.com' }], actions: [] }];
  const render = (props: Partial<React.ComponentProps<typeof PasteConfigurationView>> = {}) =>
    renderToStaticMarkup(
      <PasteConfigurationView configurations={stored} storedItemCount={1} url={null} onBack={noop} onAdd={noop} {...props} />,
    );

  it('renders the view with Back, the text box, the file input and Review', () => {
    const html = render();
    for (const id of ['view-paste-config', 'btn-back', 'input-paste-config', 'input-paste-file', 'btn-review-paste']) {
      expect(html).toContain(`data-testid="${id}"`);
    }
    expect(html).toContain('Paste shared configuration');
    expect(html).toContain('It is added to your list. Your other configurations do not change.');
    expect(tag(html, 'input-paste-file')).toContain('accept=".json,application/json"');
  });

  it('disables Review while the text box is empty', () => {
    expect(tag(render(), 'btn-review-paste')).toContain('disabled');
    expect(tag(render({ initialText: 'labeler1:x' }), 'btn-review-paste')).not.toContain('disabled');
  });

  it('shows no review and no error before a review', () => {
    const html = render({ initialText: 'labeler1:x' });
    expect(html).not.toContain('section-paste-review');
    expect(html).not.toContain('paste-error');
  });
});

describe('ConfirmDialog: extra action', () => {
  it('places the extra button between cancel and confirm', () => {
    const html = renderToStaticMarkup(
      <ConfirmDialog
        isOpen
        onConfirm={noop}
        onCancel={noop}
        confirmTestId="btn-confirm-proceed"
        cancelTestId="btn-confirm-cancel"
        extraAction={{ label: 'Add it instead', onClick: noop, testId: 'btn-confirm-add-instead' }}
      />,
    );
    const order = ['btn-confirm-cancel', 'btn-confirm-add-instead', 'btn-confirm-proceed'].map((id) => html.indexOf(id));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain('Add it instead');
  });

  it('has no extra button without extraAction', () => {
    const html = renderToStaticMarkup(<ConfirmDialog isOpen onConfirm={noop} onCancel={noop} />);
    expect(html).not.toContain('btn-confirm-add-instead');
  });
});

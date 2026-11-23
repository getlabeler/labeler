import { describe, expect, it, mock } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { StepPreview } from './StepPreview';
import { PreviewControls } from './PreviewControls';

describe('StepPreview', () => {
  it('shows a defined value in quotes', () => {
    const html = renderToStaticMarkup(<StepPreview stepId="a" trace={{ id: 'a', target: 'ENV', value: 'PRODUCTION' }} />);
    expect(html).toContain('data-testid="transformation-preview-a"');
    expect(html).toContain('data-state="defined"');
    expect(html).toContain('✓ Defined');
    expect(html).toContain('&quot;PRODUCTION&quot;');
  });
  it('shows an empty string as a pill', () => {
    const html = renderToStaticMarkup(<StepPreview stepId="b" trace={{ id: 'b', target: 'X', value: '' }} />);
    expect(html).toContain('data-state="empty"');
    expect(html).toContain('✓ Empty String');
    expect(html).toContain('data-testid="pill-empty-string-b"');
  });
  it('shows a cleared value with its reason, never the text "undefined" as a value', () => {
    const html = renderToStaticMarkup(
      <StepPreview stepId="c" trace={{ id: 'c', target: 'X', value: undefined, reason: 'Invalid Base64: wrong padding' }} />
    );
    expect(html).toContain('data-state="cleared"');
    expect(html).toContain('⚠️ Cleared (undefined)');
    expect(html).toContain('data-testid="preview-reason-c"');
    expect(html).toContain('Invalid Base64: wrong padding');
    expect(html).not.toContain('preview-value-c');
  });
});

describe('StepPreview skipped state', () => {
  it('a skipped step never shows Defined, and its reason appears once', () => {
    const html = renderToStaticMarkup(
      <StepPreview stepId="s" trace={{ id: 's', target: 'X', value: 'old', skipped: true, reason: 'Operation not supported' }} />
    );
    expect(html).toContain('data-state="skipped"');
    expect(html).not.toContain('✓ Defined');
    expect(html.split('Operation not supported').length - 1).toBe(1);
  });
});

describe('PreviewControls', () => {
  const base = {
    activeUrl: 'https://qa.example.com/?env=qa',
    sampleUrl: '',
    inputs: [
      { name: 'ENV', value: 'qa' },
      { name: 'EMPTY', value: '' },
      { name: 'SESSION', value: undefined, reason: 'Not available in preview (cookie)' },
    ],
    onSourceChange: mock(),
    onSampleUrlChange: mock(),
  };
  it('shows the active tab URL and the extracted inputs in tab mode', () => {
    const html = renderToStaticMarkup(<PreviewControls source="tab" {...base} />);
    expect(html).toContain('data-testid="select-preview-source"');
    expect(html).toContain('data-testid="preview-active-url"');
    expect(html).toContain('https://qa.example.com/?env=qa');
    expect(html).toContain('data-testid="preview-input-ENV"');
    expect(html).toContain('[Empty String]');
    expect(html).toContain('Not available in preview (cookie)');
    expect(html).not.toContain('input-preview-sample-url');
  });
  it('shows the sample URL input in sample mode, and the error instead of inputs', () => {
    const html = renderToStaticMarkup(<PreviewControls source="sample" {...base} error="Enter an http or https URL to preview." />);
    expect(html).toContain('data-testid="input-preview-sample-url"');
    expect(html).toContain('data-testid="preview-error"');
    expect(html).not.toContain('preview-input-ENV');
  });
});

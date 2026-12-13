import { describe, expect, it, mock } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExtractionRow } from './ExtractionRow';

/** Indexes of `needle` in `html`, so tests can check the order of the fields. */
const at = (html: string, needle: string) => {
  const i = html.indexOf(needle);
  expect(i).toBeGreaterThan(-1);
  return i;
};

describe('ExtractionRow with the Cookie source', () => {
  it('shows Cookie Name, the HttpOnly help, JSON Path and Pattern, and hides the other source fields', () => {
    const html = renderToStaticMarkup(
      <ExtractionRow
        index={2}
        data={{ source: 'cookie', cookieName: 'session_role', jsonPath: 'arn', pattern: '(\\d{12})', targetVariable: 'ROLE' }}
        onChange={mock()}
        onRemove={mock()}
      />
    );
    expect(html).toContain('<option value="cookie" selected="">Cookie</option>');
    expect(html).toContain('data-testid="extraction-row-cookieName-2"');
    expect(html).toContain('placeholder="e.g. session_role"');
    expect(html).toContain('value="session_role"');
    expect(html).toContain(
      'Only cookies that the page can read. HttpOnly cookies cannot be read, so the fallback value is used.'
    );
    expect(html).toContain('data-testid="extraction-row-jsonPath-2"');
    expect(html).toContain('data-testid="extraction-row-pattern-2"');
    expect(html).toContain('Optional regex. Capture group 1 is used; with no groups, the whole match.');
    expect(at(html, 'extraction-row-cookieName-2')).toBeLessThan(at(html, 'extraction-row-cookie-help-2'));
    expect(at(html, 'extraction-row-cookie-help-2')).toBeLessThan(at(html, 'extraction-row-jsonPath-2'));
    expect(at(html, 'extraction-row-jsonPath-2')).toBeLessThan(at(html, 'extraction-row-pattern-2'));
    expect(at(html, 'extraction-row-pattern-2')).toBeLessThan(at(html, 'extraction-row-pattern-help-2'));
    for (const hidden of ['subdomain-2', 'path-2', 'queryKey-2', 'hashKey-2', 'storageKey-2']) {
      expect(html).not.toContain(`extraction-row-${hidden}`);
    }
  });

  it('lists Cookie after Session Storage', () => {
    const html = renderToStaticMarkup(
      <ExtractionRow index={0} data={{ source: 'path', targetVariable: 'P' }} onChange={mock()} onRemove={mock()} />
    );
    expect(at(html, 'value="session-storage"')).toBeLessThan(at(html, 'value="cookie"'));
  });

  it('shows the Cookie Name error under the Cookie Name field', () => {
    const html = renderToStaticMarkup(
      <ExtractionRow
        index={0}
        data={{ source: 'cookie', cookieName: '', targetVariable: 'ROLE' }}
        error="Cookie name is required."
        onChange={mock()}
        onRemove={mock()}
      />
    );
    const errorAt = at(html, 'data-testid="extraction-row-error-0"');
    expect(html).toContain('Cookie name is required.');
    expect(errorAt).toBeGreaterThan(at(html, 'extraction-row-cookieName-0'));
    expect(errorAt).toBeLessThan(at(html, 'extraction-row-jsonPath-0'));
  });

  it('shows the Pattern error under the Pattern field', () => {
    const html = renderToStaticMarkup(
      <ExtractionRow
        index={0}
        data={{ source: 'cookie', cookieName: 'k', pattern: '([', targetVariable: 'ROLE' }}
        error="Pattern is not a valid regular expression."
        onChange={mock()}
        onRemove={mock()}
      />
    );
    const errorAt = at(html, 'data-testid="extraction-row-error-0"');
    expect(errorAt).toBeGreaterThan(at(html, 'extraction-row-pattern-0'));
    expect(errorAt).toBeLessThan(at(html, 'extraction-row-targetVariable-0'));
  });
});

describe('ExtractionRow Pattern field on storage rows', () => {
  it('shows Pattern and its help on Local Storage rows', () => {
    const html = renderToStaticMarkup(
      <ExtractionRow
        index={1}
        data={{ source: 'local-storage', storageKey: 'k', pattern: '^env-(\\w+)$', targetVariable: 'ENV' }}
        onChange={mock()}
        onRemove={mock()}
      />
    );
    expect(html).toContain('data-testid="extraction-row-pattern-1"');
    expect(html).toContain('data-testid="extraction-row-pattern-help-1"');
    expect(html).not.toContain('extraction-row-cookieName-1');
    expect(html).not.toContain('extraction-row-cookie-help-1');
  });

  it('does not show Pattern on URL rows', () => {
    const html = renderToStaticMarkup(
      <ExtractionRow index={0} data={{ source: 'query', targetVariable: 'Q' }} onChange={mock()} onRemove={mock()} />
    );
    expect(html).not.toContain('extraction-row-pattern-0');
  });
});

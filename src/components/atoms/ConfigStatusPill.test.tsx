import { describe, it, expect } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ConfigStatusPill } from './ConfigStatusPill';

describe('ConfigStatusPill', () => {
  it.each([
    ['applied', 'Applied'],
    ['no-match', 'No match'],
    ['disabled', 'Disabled'],
  ] as const)('shows %s as "%s" with the config-status test id', (status, label) => {
    const html = renderToStaticMarkup(<ConfigStatusPill id="cfg-1" status={status} />);
    expect(html).toContain('data-testid="config-status-cfg-1"');
    expect(html).toContain(`>${label}<`);
    expect(html).toContain(`config-status-pill--${status}`);
  });

  it('shows only the short shadowed text, with the hidden-by text in the tooltip', () => {
    const html = renderToStaticMarkup(
      <ConfigStatusPill id="cfg-2" status="shadowed" hiddenBy={{ position: 1, name: "Prod Console Guard" }} />
    );
    expect(html).toContain('>⚠ Shadowed<');
    expect(html).toContain('title="Hidden by #1 Prod Console Guard"');
    expect(html).not.toContain('>Hidden by');
  });
});

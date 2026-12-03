import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { DiagonalBannerPreview } from './DiagonalBannerPreview';

const render = () =>
  renderToStaticMarkup(
    <DiagonalBannerPreview
      corner="top-right"
      angle={45}
      distance={48}
      height={32}
      color="#f97316"
      textColor="#ffffff"
      opacity={1}
      font="sans-serif"
      textSize={14}
      text="STAGING"
    />
  );

describe('DiagonalBannerPreview text clip', () => {
  test('the clip is on a wrapper without a transform, not on the rotated text', () => {
    const html = render();
    // A clip-path is drawn in its element's user space, transform included: on the rotated
    // <text> it would turn with the text and cut off the ends of the word ("'TAGIN").
    const text = /<text\b[^>]*>/.exec(html)?.[0] ?? '';
    expect(text).toContain('transform="rotate(45');
    expect(text).not.toContain('clip-path');
    const wrapper = /<g\b[^>]*data-testid="preview-diagonal-banner-text-clip"[^>]*>/.exec(html)?.[0] ?? '';
    expect(wrapper).toContain('clip-path="url(#');
    expect(wrapper).not.toContain('transform');
    expect(html).toContain('>STAGING</text>');
  });
});

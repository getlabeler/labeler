import { describe, expect, test } from 'bun:test';
import { buildManifest, mergeManifest } from './manifest';

describe('mergeManifest', () => {
  test('adds overlay keys to the base', () => {
    expect(mergeManifest({ name: 'L' }, { side_panel: { default_path: 'index.html' } })).toEqual({
      name: 'L',
      side_panel: { default_path: 'index.html' },
    });
  });

  test('merges nested objects key by key', () => {
    expect(mergeManifest({ action: { default_title: 'Open', default_icon: { '16': 'a.png' } } }, { action: { default_title: 'Toggle' } })).toEqual({
      action: { default_title: 'Toggle', default_icon: { '16': 'a.png' } },
    });
  });

  test('replaces arrays instead of concatenating them', () => {
    expect(mergeManifest({ permissions: ['storage', 'tabs'] }, { permissions: ['storage'] })).toEqual({ permissions: ['storage'] });
  });

  test('removes a key when the overlay sets it to null', () => {
    expect(mergeManifest({ side_panel: { default_path: 'x' }, name: 'L' }, { side_panel: null })).toEqual({ name: 'L' });
  });

  test('does not mutate its inputs', () => {
    const base = { action: { default_title: 'Open' } };
    mergeManifest(base, { action: { default_title: 'Toggle' } });
    expect(base.action.default_title).toBe('Open');
  });
});

describe('buildManifest', () => {
  const base = { manifest_version: 3, name: 'Labeler', description: 'd' };

  test('takes the version from the argument and merges the overlay', () => {
    expect(buildManifest(base, { permissions: ['storage'] }, '1.2.3')).toEqual({
      manifest_version: 3,
      name: 'Labeler',
      version: '1.2.3',
      description: 'd',
      permissions: ['storage'],
    });
  });

  test('puts version right after name in the output', () => {
    expect(Object.keys(buildManifest(base, {}, '1.2.3')).slice(0, 3)).toEqual(['manifest_version', 'name', 'version']);
  });

  test('rejects a version in the base or an overlay, so package.json stays the one source', () => {
    expect(() => buildManifest({ ...base, version: '0.1.0' }, {}, '1.2.3')).toThrow(/package\.json/);
    expect(() => buildManifest(base, { version: '0.1.0' }, '1.2.3')).toThrow(/package\.json/);
  });

  test.each(['1', '0.1', '0.1.0', '1.2.3.4', '65535.0.0'])('accepts the store version %p', (version) => {
    expect(buildManifest(base, {}, version).version).toBe(version);
  });

  test.each(['', '0.1.0-beta.1', '1.2.3.4.5', '01.2.3', '1..2', '65536.0.0', 'v1.0.0', '1.0.0+build'])(
    'rejects the store version %p',
    (version) => {
      expect(() => buildManifest(base, {}, version)).toThrow(/version/);
    }
  );

  test('rejects a version that is not a string, such as a JSON number in package.json', () => {
    expect(() => buildManifest(base, {}, 1.2 as unknown as string)).toThrow(/Invalid extension version/);
  });
});

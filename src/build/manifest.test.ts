import { describe, expect, test } from 'bun:test';
import { mergeManifest } from './manifest';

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

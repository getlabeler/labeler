import { describe, expect, test } from 'bun:test';
import { unzipSync } from 'fflate';
import {
  assertBunVersion,
  assertProductionEnv,
  buildDocProblems,
  assertRequiredFiles,
  createZip,
  isPackagedFile,
  pinnedBunVersion,
  sourceZipName,
  sourceZipSkipReason,
  zipName,
  type PackageFile,
} from './package';

const text = (value: string) => new TextEncoder().encode(value);

const files: PackageFile[] = [
  { path: 'manifest.json', data: text('{"version":"0.1.0"}') },
  { path: 'assets/index.js', data: text('console.log(1)') },
  { path: 'LICENSE', data: text('Apache-2.0') },
];

describe('isPackagedFile', () => {
  test('keeps build output', () => {
    for (const file of ['manifest.json', 'assets/index-abc.js', 'icons/icon-128.png', 'THIRD_PARTY_NOTICES.md']) {
      expect(isPackagedFile(file)).toBe(true);
    }
  });

  test('drops source maps, dotfiles, files in dot folders and OS junk', () => {
    for (const file of ['assets/index.js.map', '.DS_Store', 'assets/.DS_Store', '.vite/manifest.json', 'Thumbs.db', 'icons/thumbs.db', 'desktop.ini']) {
      expect(isPackagedFile(file)).toBe(false);
    }
  });

  test('accepts Windows separators', () => {
    expect(isPackagedFile('assets\\index.js')).toBe(true);
    expect(isPackagedFile('assets\\.DS_Store')).toBe(false);
  });
});

describe('zipName', () => {
  test('names the zip after the browser and version', () => {
    expect(zipName('chrome', '0.1.0')).toBe('labeler-chrome-0.1.0.zip');
    expect(zipName('firefox', '1.2.3.4')).toBe('labeler-firefox-1.2.3.4.zip');
  });
});

describe('createZip', () => {
  test('puts the files at the zip root, sorted by path, with / separators', () => {
    const zip = createZip([...files, { path: 'icons\\icon.png', data: text('png') }]);
    const entries = unzipSync(zip);
    expect(Object.keys(entries)).toEqual(['LICENSE', 'assets/index.js', 'icons/icon.png', 'manifest.json']);
    expect(new TextDecoder().decode(entries['manifest.json'])).toBe('{"version":"0.1.0"}');
  });

  test('gives the same bytes for the same files in any order', () => {
    const first = createZip(files);
    const second = createZip([...files].reverse());
    expect(Buffer.from(second).equals(Buffer.from(first))).toBe(true);
  });

  test('gives the same bytes at different times', async () => {
    const first = createZip(files);
    await Bun.sleep(1100);
    expect(Buffer.from(createZip(files)).equals(Buffer.from(first))).toBe(true);
  });

  test('changes when a file changes', () => {
    const changed = files.map((file) => (file.path === 'LICENSE' ? { ...file, data: text('MIT') } : file));
    expect(Buffer.from(createZip(changed)).equals(Buffer.from(createZip(files)))).toBe(false);
  });

  test('refuses duplicate paths', () => {
    expect(() => createZip([...files, { path: 'assets\\index.js', data: text('x') }])).toThrow('Duplicate file in package: assets/index.js');
  });

  test('refuses integer-like root names, whose order fflate would change', () => {
    expect(() => createZip([...files, { path: '42', data: text('x') }])).toThrow('named like an integer');
  });
});

describe('assertRequiredFiles', () => {
  test('passes when the manifest and license files are there', () => {
    expect(() => assertRequiredFiles(['manifest.json', 'LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md', 'a.js'], 'build/chrome/')).not.toThrow();
  });

  test('names the missing files', () => {
    expect(() => assertRequiredFiles(['manifest.json', 'LICENSE'], 'build/chrome/')).toThrow('build/chrome/ is missing NOTICE, THIRD_PARTY_NOTICES.md');
  });
});

describe('sourceZipName', () => {
  test('names the source zip after the version', () => {
    expect(sourceZipName('0.1.0')).toBe('labeler-source-0.1.0.zip');
  });
});

describe('pinnedBunVersion', () => {
  test('reads the version from bun@x.y.z', () => {
    expect(pinnedBunVersion('bun@1.4.5')).toBe('1.4.5');
  });

  test('refuses a missing, ranged or non-Bun package manager', () => {
    for (const value of [undefined, 'bun', 'bun@^1.4.5', 'bun@1.4', 'npm@11.0.0', 'bun@1.4.5+sha512.abc']) {
      expect(() => pinnedBunVersion(value)).toThrow('"packageManager" must be "bun@<x.y.z>"');
    }
  });
});

describe('assertBunVersion', () => {
  test('passes on the pinned version', () => {
    expect(() => assertBunVersion('1.4.5', '1.4.5')).not.toThrow();
  });

  test('names both versions and the install command on a mismatch', () => {
    expect(() => assertBunVersion('1.4.5', '1.4.6')).toThrow(/needs Bun 1\.4\.5.*this is Bun 1\.4\.6.*bun-v1\.4\.5/);
  });
});

describe('sourceZipSkipReason', () => {
  test('allows a clean git checkout', () => {
    expect(sourceZipSkipReason('')).toBeNull();
    expect(sourceZipSkipReason('\n')).toBeNull();
  });

  test('skips outside git, as when building from the source zip', () => {
    expect(sourceZipSkipReason(null)).toContain('not a git checkout');
  });

  test('skips with uncommitted or untracked changes and lists them', () => {
    const reason = sourceZipSkipReason(' M src/a.ts\n?? src/new.ts\n');
    expect(reason).toContain('uncommitted changes');
    expect(reason).toContain('  M src/a.ts');
    expect(reason).toContain('?? src/new.ts');
  });

  test('lists at most five changes', () => {
    const status = Array.from({ length: 8 }, (_, i) => `?? f${i}`).join('\n');
    const reason = sourceZipSkipReason(status) ?? '';
    expect(reason).toContain('?? f4');
    expect(reason).not.toContain('?? f5');
    expect(reason).toContain('… and 3 more');
  });
});

describe('sourceZipSkipReason with ignored files', () => {
  test('skips when the build inputs hold ignored files and lists them', () => {
    const reason = sourceZipSkipReason('!! public/debug.local\n') ?? '';
    expect(reason).toContain('git-ignored files');
    expect(reason).toContain('!! public/debug.local');
    expect(reason).not.toContain('uncommitted');
  });

  test('gives both reasons when there are changes and ignored files', () => {
    const reason = sourceZipSkipReason(' M src/a.ts\n!! public/debug.local\n') ?? '';
    expect(reason).toContain('uncommitted changes');
    expect(reason).toContain('git-ignored files');
  });
});

describe('assertProductionEnv', () => {
  test('passes when NODE_ENV is unset or production', () => {
    expect(() => assertProductionEnv(undefined)).not.toThrow();
    expect(() => assertProductionEnv('production')).not.toThrow();
  });

  test('refuses any other NODE_ENV', () => {
    for (const value of ['development', 'test', '']) {
      expect(() => assertProductionEnv(value)).toThrow('NODE_ENV unset or "production"');
    }
  });
});

describe('buildDocProblems', () => {
  const doc = [
    'Bun 1.4.5, exactly.',
    'curl -fsSL https://bun.sh/install | bash -s "bun-v1.4.5"',
    'unzip -q ../labeler-source-0.1.0.zip',
    'sha256sum build/labeler-firefox-0.1.0.zip',
  ].join('\n');

  test('passes when every version matches package.json', () => {
    expect(buildDocProblems(doc, '1.4.5', '0.1.0')).toEqual([]);
  });

  test('reports a stale Bun version in the text and in the install command', () => {
    const problems = buildDocProblems(doc, '1.4.6', '0.1.0');
    expect(problems).toContain('BUILD.md has "Bun 1.4.5", but the pinned Bun version is 1.4.6.');
    expect(problems).toContain('BUILD.md has "bun-v1.4.5", but the pinned Bun version is 1.4.6.');
  });

  test('reports every zip name with a stale extension version', () => {
    const problems = buildDocProblems(doc, '1.4.5', '0.2.0');
    expect(problems).toEqual([
      'BUILD.md has "labeler-source-0.1.0.zip", but the package.json version is 0.2.0.',
      'BUILD.md has "labeler-firefox-0.1.0.zip", but the package.json version is 0.2.0.',
    ]);
  });

  test('reports a BUILD.md that names no version', () => {
    expect(buildDocProblems('Install Bun.', '1.4.5', '0.1.0')).toHaveLength(3);
  });
});

import { expect, test } from 'vitest';
import { offlineFiles, offlineVersion } from '../src/offline/files';

test('the offline list keeps the game and leaves out the voice parts, the worker and maps', () => {
  const files = offlineFiles(['index.html', 'assets/x.js', 'assets/x.js.map', 'credits.txt', 'sw.js',
    'voice/manifest.json', 'voice/engine.bin', 'voice/model-1.bin', 'assets/font.woff2']);
  expect(files).toEqual(['./', 'assets/font.woff2', 'assets/x.js', 'credits.txt', 'index.html', 'voice/manifest.json']);
});

test('the offline list uses forward slashes', () => {
  expect(offlineFiles(['assets\\y.css'])).toEqual(['./', 'assets/y.css']);
});

test('the version is 12 hex characters and changes when any file changes', () => {
  const a = offlineVersion([{ name: 'index.html', hash: 'aa' }, { name: 'assets/x.js', hash: 'bb' }]);
  const b = offlineVersion([{ name: 'index.html', hash: 'aa' }, { name: 'assets/x.js', hash: 'bc' }]);
  const c = offlineVersion([{ name: 'assets/x.js', hash: 'bb' }, { name: 'index.html', hash: 'aa' }]);
  expect(a).toMatch(/^[0-9a-f]{12}$/);
  expect(a).not.toBe(b);
  expect(a).toBe(c);
});

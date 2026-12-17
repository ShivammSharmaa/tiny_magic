import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';
import { offlineFiles, offlineVersion } from './src/offline/files';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

/** Writes sw.js, the offline worker, with the list of built files to keep and a version made from their contents. */
function offline(): Plugin {
  let outDir = 'dist';
  return {
    name: 'tiny-magic-offline',
    apply: 'build',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir); },
    closeBundle() {
      const names = readdirSync(outDir, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
        .map(f => relative(outDir, join(f.parentPath, f.name)).replaceAll('\\', '/'));
      const files = offlineFiles(names).filter(n => n !== './');
      const hashes = files.map(name => ({ name, hash: createHash('sha256').update(readFileSync(join(outDir, name))).digest('hex') }));
      const worker = readFileSync('scripts/offline-worker.js', 'utf8')
        .replace('self.FILES = [];', `self.FILES = ${JSON.stringify(['./', ...files])};`)
        .replace("self.VERSION = '';", `self.VERSION = '${offlineVersion(hashes)}';`);
      writeFileSync(join(outDir, 'sw.js'), worker);
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [offline()],
  build: { target: 'es2022', outDir: mode === 'test' ? 'dist-test' : 'dist', chunkSizeWarningLimit: 7000 },
  test: { include: ['tests/*.test.ts'] },
}));

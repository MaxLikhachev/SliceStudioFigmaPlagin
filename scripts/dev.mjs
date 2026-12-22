import { rmSync } from 'node:fs';
import { build } from 'vite';

rmSync('dist', { recursive: true, force: true });
await Promise.all([
  build({ configFile: 'vite.config.ts', build: { watch: {} } }),
  build({ configFile: 'vite.plugin.config.ts', build: { watch: {} } })
]);

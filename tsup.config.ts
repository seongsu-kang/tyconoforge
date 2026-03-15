import { defineConfig } from 'tsup';

export default defineConfig([
  // ESM + CJS for bundlers (tycono web app, etc.)
  {
    entry: { index: 'src/index.ts' },
    format: ['esm', 'cjs'],
    dts: true,
    outDir: 'dist',
    platform: 'browser',
    target: 'es2020',
    clean: true,
  },
  // IIFE for <script> tag usage (games, landing pages)
  {
    entry: { tyconoforge: 'src/standalone.ts' },
    format: ['iife'],
    globalName: 'TyconoForge',
    outDir: 'dist',
    minify: true,
    noExternal: [/.*/],
    platform: 'browser',
    target: 'es2020',
    clean: false,
    outExtension: () => ({ js: '.js' }),
  },
]);

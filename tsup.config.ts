import { defineConfig } from 'tsup';

export default defineConfig([
   // 1. Library: ESM + CJS + type declarations.
  {
    entry: { index: 'src/index.ts' },
    format: ['esm', 'cjs'],
    dts: true,
    sourcemap: true,
    clean: true,
    outDir: 'dist',
    target: 'node20',
  },
  // 2. CLI binary: ESM only. tsup keeps the shebang written in src/cli/main.ts
  //    and marks the output file executable.
  {
    entry: { cli: 'src/cli/main.ts' },
    format: ['esm'],
    dts: false,
    sourcemap: true,
    clean: false,
    outDir: 'dist',
    target: 'node20',
  },
]);

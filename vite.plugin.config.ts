import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    target: 'es2017',
    lib: {
      entry: 'src/plugin/code.ts',
      formats: ['iife'],
      name: 'SliceStudioPlugin',
      fileName: () => 'code.js'
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true
      }
    }
  }
});

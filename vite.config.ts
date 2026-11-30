import { defineConfig } from 'vite';

// React и ReactDOM подключаются из CDN (UMD-сборка), поэтому в бандл не входят.
export default defineConfig(({ command }) => ({
  base: './',
  esbuild: { jsx: 'transform', jsxFactory: 'React.createElement', jsxFragment: 'React.Fragment' },
  build: {
    target: 'es2019',
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
    rollupOptions: command === 'build' ? {
      external: ['react', 'react-dom', 'react-dom/client'],
      output: {
        format: 'iife',
        globals: { react: 'React', 'react-dom': 'ReactDOM', 'react-dom/client': 'ReactDOM' },
        entryFileNames: 'assets/app.js',
        assetFileNames: 'assets/[name][extname]',
      },
    } : undefined,
  },
}));

import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  build: { outDir: 'dist/web' },
  plugins: mode === 'staging' ? [{
    name: 'staging-noindex',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow' }, injectTo: 'head' }],
  }] : [],
}));

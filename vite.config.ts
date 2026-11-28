import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

/**
 * Inlines the small (~20 KB gzip) main stylesheet into index.html at build time
 * so zero render-blocking CSS requests delay FCP/LCP.
 */
function inlineMainCss(): Plugin {
  return {
    name: 'inline-main-css',
    enforce: 'post',
    apply: 'build',
    transformIndexHtml(html, ctx) {
      const bundle = ctx.bundle;
      if (!bundle) return html;
      return html.replace(
        /<link\s+rel="stylesheet"\s+[^>]*href="(\/assets\/index-[^"]+\.css)"[^>]*>/g,
        (fullMatch, href: string) => {
          const fileName = href.replace(/^\//, '');
          const asset = bundle[fileName];
          if (asset && asset.type === 'asset' && typeof asset.source === 'string') {
            delete bundle[fileName];
            return `<style>${asset.source}</style>`;
          }
          return fullMatch;
        }
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), inlineMainCss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/motion/') || id.includes('node_modules/framer-motion/')) {
            return 'vendor-motion';
          }
          if (id.includes('node_modules/morphicons/') || id.includes('node_modules/lucide/')) {
            return 'vendor-icons';
          }
          if (id.includes('node_modules/radix-ui/') || id.includes('node_modules/@radix-ui/')) {
            return 'vendor-radix';
          }
          if (
            id.includes('/src/lib/ink/textures') ||
            id.includes('/src/lib/ink/react/defs') ||
            id.includes('/src/lib/ink/paper/defs')
          ) {
            return 'looseleaf-textures';
          }
          if (
            id.includes('/src/lib/ink/art/') ||
            id.includes('/src/lib/ink/art-draw')
          ) {
            return 'looseleaf-art';
          }
          if (id.includes('/src/lib/ink/')) {
            return 'looseleaf-ink';
          }
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});

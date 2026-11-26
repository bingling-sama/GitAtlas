import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
          if (id.includes('/src/lib/ink/textures')) {
            return 'looseleaf-textures';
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

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const backend = 'http://localhost:8080';

export default defineConfig({
  plugins: [react()],
  base: '/',
  server: {
    proxy: {
      '/api': backend,
      '/covers': backend,
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});

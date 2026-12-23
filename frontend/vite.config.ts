import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const backend = 'http://localhost:8080';

export default defineConfig({
  plugins: [react(), VitePWA({
    registerType: 'prompt',
    injectRegister: false,
    manifest: {
      id: '/',
      name: 'Atlas',
      short_name: 'Atlas',
      description: 'Your physical and digital game collections, consoles and wishlist.',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      background_color: '#100f0f',
      theme_color: '#100f0f',
      icons: [192, 512].map(size => ({
        src: '/atlas-' + size + '.png', sizes: size + 'x' + size, type: 'image/png',
      })),
    },
    workbox: {
      cacheId: 'atlas-shell',
      globPatterns: ['**/*.{html,css,js,woff2,svg,png,webp}'],
      // Only public build files belong here. Never substitute HTML for an API or cover request.
      navigateFallbackAllowlist: [/^\/(?:virtual|wishlist|consoles|stats|settings)?\/?(?:\?.*)?$/],
      clientsClaim: true,
    },
  })],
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
    rollupOptions: {
      output: { manualChunks: { react: ['react', 'react-dom'], storage: ['dexie'] } },
    },
  },
});

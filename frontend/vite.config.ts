import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const backend = 'http://localhost:8080';

function installPlugins(develop: boolean) {
  const touchIcon = {
    name: 'develop-touch-icon',
    transformIndexHtml(html: string) {
      return html.replace('/shradsoft-touch-icon.png', '/shradsoft-touch-icon-dev.png');
    },
  };
  return [develop && touchIcon, VitePWA({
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
        src: `/atlas-${develop ? 'dev-' : ''}${size}.png`, sizes: size + 'x' + size, type: 'image/png',
      })),
    },
    workbox: {
      cacheId: 'atlas-shell',
      globPatterns: ['**/*.{html,css,js,woff2,svg,png,webp}'],
      globIgnores: develop ? [] : ['atlas-dev-*.png', 'shradsoft-touch-icon-dev.png'],
      // Only public build files belong here. Never substitute HTML for an API or cover request.
      navigateFallbackAllowlist: [/^\/(?:virtual|wishlist|consoles|stats|settings)?\/?(?:\?.*)?$/],
      clientsClaim: true,
    },
  })];
}

export default defineConfig(({ command, mode, isPreview }) => ({
  // The develop Docker image runs a production build with a revision.
  plugins: [react(), installPlugins(
    (command === 'serve' && !isPreview) || Boolean(loadEnv(mode, '.', 'VITE_DEVELOP_SHA').VITE_DEVELOP_SHA),
  )],
  base: '/',
  server: {
    proxy: {
      '/api': backend,
      '/media': backend,
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: { manualChunks: { react: ['react', 'react-dom'], storage: ['dexie'] } },
    },
  },
}));

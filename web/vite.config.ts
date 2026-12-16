import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  server: {
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Сбер Игры',
        short_name: 'Сбер Игры',
        description: 'Детская платформа коротких 2D-игр и студия с ИИ',
        theme_color: '#1E823A',
        background_color: '#F4F4F2',
        display: 'standalone',
        lang: 'ru',
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ['phaser'],
          blockly: ['blockly'],
          three: ['three'],
        },
      },
    },
  },
});

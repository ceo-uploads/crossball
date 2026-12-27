import { defineConfig } from 'vite';
import { imagetools } from 'vite-imagetools';
import { resolve } from 'path';
export default defineConfig({
  base: './',
  plugins: [imagetools({ include: /\.(?:avif|heif|jpe?g|png|tiff)(?:\?.*)?$/i })],
  build: {
    assetsInlineLimit: 0, chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: { main: resolve('index.html'), admin: resolve('admin/index.html') },
      output: { manualChunks: { firebase: ['firebase/app', 'firebase/database'], three: ['three'] } },
    },
  },
});

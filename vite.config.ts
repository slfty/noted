import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // older targets rewrite light-dark() so it follows windows and ignores the theme setting
  build: { target: 'chrome130' },
  clearScreen: false,
  server: {
    host: 'localhost',
    port: 4250,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
});

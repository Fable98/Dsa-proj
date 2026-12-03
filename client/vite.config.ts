import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const apiUrl = process.env.VITE_API_URL ?? 'http://localhost:4000';
const wsUrl = apiUrl.replace(/^http/, 'ws');

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/auth': apiUrl,
      '/orders': apiUrl,
      '/symbols': apiUrl,
      '/book': apiUrl,
      '/trades': apiUrl,
      '/stats': apiUrl,
      '/health': apiUrl,
      '/ws': {
        target: wsUrl,
        ws: true,
      },
    },
  },
});

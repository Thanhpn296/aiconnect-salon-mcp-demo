import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/mcp': 'http://localhost:4610',
      '/.well-known': 'http://localhost:4610',
      '/api': 'http://localhost:4610',
    },
  },
});

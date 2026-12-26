import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Calls to /api go to the backend, so no CORS setup or frontend .env is needed.
    // If you change PORT in backend/.env, change it here too.
    proxy: { '/api': 'http://127.0.0.1:4000' },
  },
  build: { chunkSizeWarningLimit: 2000 },
});

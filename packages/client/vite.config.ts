import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
export default defineConfig({
  // Dua HP hanya boleh bertanding bila versinya sama.
  define: { 'import.meta.env.VITE_BUILD': JSON.stringify(Date.now().toString(36)) },
  plugins: [react()],
  server: { host: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 3000 },
});

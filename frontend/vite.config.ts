import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En staging y producción el backend sirve `dist/` desde el mismo origen, así que
// la API va por rutas relativas. En `vite dev` se reenvía al backend local.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://127.0.0.1:3108' },
  },
  build: { outDir: 'dist', sourcemap: false },
});

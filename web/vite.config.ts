import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // No borra los archivos de versiones anteriores: así una pantalla que quedó abierta
    // antes de una actualización puede seguir imprimiendo / abriendo secciones.
    emptyOutDir: false,
  },
})

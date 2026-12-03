import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // 5173 lo usa otro proyecto en esta máquina.
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
  // Pruebas del front: viven en client/tests/ y las escribe QA.
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.{js,jsx}'],
    setupFiles: ['tests/setup.js'],
    // La infraestructura debe pasar también antes de que exista la primera prueba.
    passWithNoTests: true,
  },
})

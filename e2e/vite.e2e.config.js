// Config de Vite solo para el E2E: reutiliza la del cliente y cambia puerto y proxy
// para no chocar con el `npm run dev` de desarrollo (front 5174/5173, back 3000).
import { fileURLToPath } from 'node:url'
import base from '../client/vite.config.js'
import { BACK_PORT, FRONT_PORT } from './ports.js'

export default {
  ...base,
  root: fileURLToPath(new URL('../client', import.meta.url)),
  server: {
    port: FRONT_PORT,
    strictPort: true,
    proxy: { '/api': `http://localhost:${BACK_PORT}` },
  },
}

// Entrada del Worker de Cloudflare (wrangler.jsonc). Solo recibe /api/* (run_worker_first):
// el resto lo sirven los archivos estáticos de client/dist sin pasar por aquí.
// La lógica del proxy está en functions/api/[[path]].js (BACK-25, C-13) y se reutiliza tal cual.
import { proxyRequest } from '../functions/api/[[path]].js'

export default {
  fetch(request, env) {
    return proxyRequest(request, env)
  },
}

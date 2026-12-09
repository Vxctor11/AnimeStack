// Entrada del Worker de Cloudflare (wrangler.jsonc). Solo recibe /api/* (run_worker_first):
// el resto lo sirven los archivos estáticos de client/dist sin pasar por aquí.
// La lógica del proxy está en functions/api/[[path]].js (BACK-25, C-13) y se reutiliza tal cual.
import { proxyRequest } from '../functions/api/[[path]].js'

// Mantiene despierto el backend de Render (BACK-33): el Cron Trigger de wrangler.jsonc llama a esto
// cada 14 min. Solo pide /api/health, que no toca la base ni pasa por límites; no lleva PROXY_SECRET
// ni la IP. Un fallo (Render dormido o caído) no debe marcar el cron como roto: se anota y sigue.
export async function keepAlive(env, fetchImpl = (...args) => fetch(...args)) {
  if (!env?.API_ORIGIN) return
  try {
    await fetchImpl(`${new URL(env.API_ORIGIN).origin}/api/health`, {
      headers: { 'User-Agent': 'AnimeStack-keepalive/1.0' },
      signal: AbortSignal.timeout(60_000),
    })
  } catch (err) {
    console.warn(`keepalive: no respondió (${err?.name ?? 'error'})`)
  }
}

export default {
  fetch(request, env) {
    return proxyRequest(request, env)
  },
  scheduled(controller, env, ctx) {
    ctx.waitUntil(keepAlive(env))
  },
}

// IP del visitante para los límites (C-14). Detrás de Cloudflare y de Render el número de saltos que
// ve Express (TRUST_PROXY) no es fiable, así que el Worker del front manda la IP en una cabecera y
// la firma con un secreto compartido (PROXY_SECRET). Con el secreto correcto y una IP válida,
// req.clientIp es esa IP; en cualquier otro caso, req.ip (como antes). Las dos cabeceras se borran
// siempre: nada más adelante las ve ni puede fiarse de ellas.
import { createHash, timingSafeEqual } from 'node:crypto';
import net from 'node:net';
import { config } from '../config.js';

export const CLIENT_IP_HEADER = 'x-animestack-client-ip';
export const PROXY_SECRET_HEADER = 'x-animestack-proxy-secret';

// Se comparan los SHA-256 (misma longitud siempre) en tiempo constante.
const digest = (value) => createHash('sha256').update(String(value)).digest();
export function secretMatches(given, expected) {
  if (typeof given !== 'string' || !expected) return false;
  return timingSafeEqual(digest(given), digest(expected));
}

export function clientIp(req, res, next) {
  const secret = req.headers[PROXY_SECRET_HEADER];
  const ip = req.headers[CLIENT_IP_HEADER];
  const trusted = secretMatches(secret, config.proxySecret) && typeof ip === 'string' && net.isIP(ip.trim()) !== 0;
  req.clientIp = trusted ? ip.trim() : req.ip;
  delete req.headers[PROXY_SECRET_HEADER];
  delete req.headers[CLIENT_IP_HEADER];
  next();
}

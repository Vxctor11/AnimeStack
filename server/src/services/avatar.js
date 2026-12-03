// Avatares: se guardan en users.avatar (ya recortados a 256×256 en el navegador).

export const AVATAR_MAX_BYTES = 300 * 1024;
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// El tipo se deduce de los primeros bytes, no de la cabecera que manda el cliente.
export function detectImageType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

// URL pública del avatar; ?v= cambia con cada subida para que el navegador no use la copia vieja.
export function avatarUrl(username, updatedAt) {
  if (!updatedAt) return null;
  return `/api/users/${encodeURIComponent(username)}/avatar?v=${new Date(updatedAt).getTime()}`;
}

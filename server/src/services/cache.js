// Caché en memoria con tiempo de vida (TTL), límite de entradas y deduplicación:
// si llegan varias peticiones iguales a la vez, solo se ejecuta una carga.
// Si la carga falla y hay un valor vencido, se devuelve ese valor (mejor viejo que nada).
export function createCache({ maxEntries = 500, now = Date.now } = {}) {
  const store = new Map(); // key -> { value, expiresAt }
  const inflight = new Map(); // key -> Promise

  function remember(key, value, ttlMs) {
    store.delete(key); // reinsertar = pasar al final (más reciente)
    store.set(key, { value, expiresAt: now() + ttlMs });
    while (store.size > maxEntries) {
      store.delete(store.keys().next().value); // el más antiguo
    }
  }

  async function getOrLoad(key, ttlMs, loader) {
    const entry = store.get(key);
    if (entry && entry.expiresAt > now()) return entry.value;
    if (inflight.has(key)) return inflight.get(key);

    const promise = (async () => {
      try {
        const value = await loader();
        remember(key, value, ttlMs);
        return value;
      } catch (err) {
        if (entry) return entry.value; // valor vencido como respaldo
        throw err;
      } finally {
        inflight.delete(key);
      }
    })();
    inflight.set(key, promise);
    return promise;
  }

  return {
    getOrLoad,
    clear: () => store.clear(),
    get size() {
      return store.size;
    },
  };
}

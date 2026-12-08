// Caché en memoria con tiempo de vida (TTL), límite de entradas y deduplicación:
// si llegan varias peticiones iguales a la vez, solo se ejecuta una carga.
// Con un valor vencido no se hace esperar: si la recarga tarda más de staleWaitMs
// (o la anterior falló), se entrega el vencido y la recarga sigue en segundo plano.
export function createCache({ maxEntries = 500, now = Date.now, staleWaitMs = 500 } = {}) {
  const store = new Map(); // key -> { value, expiresAt, failed? }
  const inflight = new Map(); // key -> Promise

  function remember(key, value, ttlMs) {
    store.delete(key); // reinsertar = pasar al final (más reciente)
    store.set(key, { value, expiresAt: now() + ttlMs });
    while (store.size > maxEntries) {
      store.delete(store.keys().next().value); // el más antiguo
    }
  }

  // Una sola carga a la vez por clave. Con un valor vencido (stale) nunca falla.
  function load(key, ttlMs, loader, stale) {
    if (inflight.has(key)) return inflight.get(key);

    const promise = (async () => {
      try {
        const value = await loader();
        remember(key, value, ttlMs);
        return value;
      } catch (err) {
        if (!stale) throw err;
        stale.failed = true;
        return stale.value; // valor vencido como respaldo
      } finally {
        inflight.delete(key);
      }
    })();
    inflight.set(key, promise);
    return promise;
  }

  async function getOrLoad(key, ttlMs, loader) {
    const entry = store.get(key);
    if (entry && entry.expiresAt > now()) return entry.value;

    const reload = load(key, ttlMs, loader, entry);
    if (!entry) return reload;
    if (entry.failed) return entry.value;

    let timer;
    const waited = new Promise((resolve) => {
      timer = setTimeout(resolve, staleWaitMs, entry.value);
    });
    return Promise.race([reload, waited]).finally(() => clearTimeout(timer));
  }

  // Valor vigente o undefined, sin cargar nada (para cachés por lote).
  function peek(key) {
    const entry = store.get(key);
    return entry && entry.expiresAt > now() ? entry.value : undefined;
  }

  return {
    getOrLoad,
    peek,
    set: remember,
    clear: () => store.clear(),
    get size() {
      return store.size;
    },
  };
}

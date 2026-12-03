// Cola que reparte "turnos" respetando un intervalo mínimo entre llamadas
// y un máximo de llamadas por ventana deslizante. Las llamadas salen en orden.
export function createRateLimiter({
  minIntervalMs,
  maxPerWindow,
  windowMs,
  now = Date.now,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  const recent = []; // marcas de tiempo dentro de la ventana
  let last = -Infinity;
  let chain = Promise.resolve();

  async function waitTurn() {
    for (;;) {
      const t = now();
      while (recent.length && t - recent[0] >= windowMs) recent.shift();
      let wait = Math.max(0, last + minIntervalMs - t);
      if (recent.length >= maxPerWindow) wait = Math.max(wait, recent[0] + windowMs - t);
      if (wait <= 0) break;
      await sleep(wait);
    }
    last = now();
    recent.push(last);
  }

  // Resuelve cuando es nuestro turno de llamar.
  return function acquire() {
    const turn = chain.then(waitTurn);
    chain = turn.catch(() => {});
    return turn;
  };
}

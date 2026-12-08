// Trabajo que corre después de responder (correos de recuperación y de amistad). Un fallo nunca
// llega a la respuesta: se anota y sigue. Se lleva la cuenta de lo pendiente para que las
// pruebas puedan esperarlo con whenIdle().
const pending = new Set();

export function runInBackground(job, label = 'No se pudo completar una tarea en segundo plano') {
  const task = Promise.resolve(job)
    .catch((err) => console.error(`${label}: ${err?.message || err?.code || err}`))
    .finally(() => pending.delete(task));
  pending.add(task);
}

export async function whenIdle() {
  while (pending.size) await Promise.allSettled(pending);
}

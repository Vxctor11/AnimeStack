import request from 'supertest';

export const PASSWORD = 'contraseña123';

// Registra un usuario y devuelve un agente de supertest con su sesión (cookie).
// Recibe `app` como parámetro para respetar los vi.mock de cada archivo de pruebas.
export async function newUser(app, username = 'otaku', password = PASSWORD) {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/register')
    .send({ username, email: `${username}@example.com`, password });
  if (res.status !== 201) {
    throw new Error(`No se pudo registrar a ${username}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return agent;
}

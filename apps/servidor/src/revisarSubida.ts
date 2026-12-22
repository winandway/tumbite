import type { Env } from './env';

// C-KYC-PLAZO: las cargas directas no pasan por el asistente. El reloj sigue como respaldo.
// Una sola persona, con el mismo consentimiento, topes, duplicados y alertas de la vuelta normal.
export async function revisarSubida(
  c: { env: Env; executionCtx: { waitUntil: (p: Promise<unknown>) => void } },
  db: D1Database,
  id: string,
) {
  const trabajo = import('./robotIdentidad')
    .then(({ correrRobotIdentidad }) => correrRobotIdentidad(c.env, db, { soloId: id }))
    .catch((error: unknown) => console.error('KYC: revisión de carga directa', String(error)));
  try {
    c.executionCtx.waitUntil(trabajo);
  } catch {
    // En pruebas y entornos sin ExecutionContext se espera la misma promesa.
    await trabajo;
  }
}

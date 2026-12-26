import { URL_SERVIDOR, leerTokenConEstado } from '@tumbite/movil';

/** Lo más que la tarea de fondo espera por esto (Android la corta a los quince segundos). */
export const TOPE_AVISO_PUESTO_MS = 4_000;

/**
 * C-AVISO-PUESTO (26 dic 2026): le cuenta al servidor que el aviso de esta oferta ya se puso. Se llama
 * DESPUÉS de ponerlo. Nunca lanza y nunca reintenta: sin red, sin sesión o con el servidor caído, la
 * oferta sigue exactamente igual y solo se pierde la medida.
 */
export async function contarAvisoPuesto(operacionId: string, codigo: string): Promise<void> {
  const { token } = await leerTokenConEstado();
  await fetch(
    `${URL_SERVIDOR}/datos/conductor/ofertas/${encodeURIComponent(operacionId)}/aviso-puesto`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ codigo }),
    },
  );
}

/**
 * C-SONDEO-DEL-SERVIDOR (16 dic 2026, base saturada): el ritmo con que Driver pregunta lo manda el
 * servidor. Carril rápido (estado, ofertas, viaje en curso): entre 3 y 15 s, 5 s por defecto. Carril
 * lento (panel de servicios, billetera, ruta de Flex): nunca más seguido que el rápido, 30 s por defecto.
 */
export type Ritmo = { rapido: number; lento: number };
export const RITMO_INICIAL: Ritmo = { rapido: 5000, lento: 30_000 };

export function ritmoDelServidor(
  antes: Ritmo,
  s: { sondeoMs?: number; sondeoLentoMs?: number },
): Ritmo {
  if (!s.sondeoMs && !s.sondeoLentoMs) return antes;
  const rapido = Math.min(15_000, Math.max(3000, s.sondeoMs ?? antes.rapido));
  const lento = Math.max(rapido, s.sondeoLentoMs ?? antes.lento);
  return antes.rapido === rapido && antes.lento === lento ? antes : { rapido, lento };
}

/** ¿Esta vuelta trae también el carril lento? Siempre si no es el sondeo, o si ya le toca. */
export const tocaCarrilLento = (completa: unknown, ahora: number, lentoHasta: number) =>
  completa !== false || ahora >= lentoHasta;

/**
 * C-SONDEO-UNA-LLAMADA (16 dic 2026, base saturada): el carril rápido en UNA llamada
 * (`/datos/conductor/sondeo`: estado, ofertas de comida, viaje en curso, ofertas de viaje y panel). Con un
 * servidor que todavía no la tiene (404), se hace como antes, con las cuatro llamadas y las mismas
 * reglas, y no se vuelve a probar en esta sesión de la app.
 */
export type Pedir = <T>(metodo: 'GET', ruta: string) => Promise<T>;
export type VueltaRapida<E, P, V, O, X> = {
  estado: E;
  /** El panel de servicios; null con un servidor viejo (lo pide quien llama, como antes). */
  panel: unknown;
  ofertas: P[];
  actual: { operacion: V | null; perdido?: X | null };
  ofertasViaje: O[];
};
let servidorSinRutaJunta = false;
/** Solo para las pruebas: vuelve a probar la ruta junta. */
export const olvidarServidorViejo = () => {
  servidorSinRutaJunta = false;
};

export async function traerVueltaRapida<
  E extends { conectado?: boolean; activo?: unknown },
  P,
  V,
  O,
  X,
>(pedir: Pedir, sinConexion: (x: unknown) => boolean): Promise<VueltaRapida<E, P, V, O, X>> {
  if (!servidorSinRutaJunta) {
    try {
      const r = await pedir<{
        estado: E;
        ofertas: { ofertas: P[] } | null;
        actual: { operacion: V | null; perdido?: X | null } | null;
        ofertasViaje: { ofertas: O[] } | null;
        panel?: unknown;
      }>('GET', '/datos/conductor/sondeo');
      // Las ofertas de comida fallidas hacen fallar la vuelta, como antes (y el sondeo espacia).
      if (!r.ofertas) throw new Error('ofertas');
      return {
        estado: r.estado,
        ofertas: r.ofertas.ofertas,
        actual: r.actual ?? { operacion: null, perdido: null },
        ofertasViaje: r.ofertasViaje?.ofertas ?? [],
        panel: r.panel ?? null,
      };
    } catch (x) {
      if ((x as { estado?: number } | null)?.estado !== 404) throw x;
      servidorSinRutaJunta = true;
    }
  }
  const estado = await pedir<E>('GET', '/datos/repartidor/estado');
  const libre = Boolean(estado.conectado) && !estado.activo;
  const ofertas = libre
    ? (await pedir<{ ofertas: P[] }>('GET', '/datos/repartidor/ofertas')).ofertas
    : [];
  const actual = await pedir<{ operacion: V | null; perdido?: X | null }>(
    'GET',
    '/datos/conductor/operaciones/actual',
  ).catch((x: unknown) => {
    // C-VIAJE-SIN-SENAL: sin conexión el viaje NO desaparece (la vuelta falla y queda lo último).
    if (sinConexion(x)) throw x;
    return { operacion: null, perdido: null };
  });
  const ofertasViaje =
    libre && !actual.operacion
      ? (
          await pedir<{ ofertas: O[] }>('GET', '/datos/conductor/operaciones/ofertas').catch(
            () => ({ ofertas: [] as O[] }),
          )
        ).ofertas
      : [];
  return { estado, ofertas, actual, ofertasViaje, panel: null };
}

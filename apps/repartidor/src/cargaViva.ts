/**
 * C-OFERTA-PRIMERO (18 dic 2026, emergencia del lanzamiento de Valencia, Gerencia) — todos los países ·
 * Driver.
 *
 * Lo que el inicio de Driver lee en cada carga, y en qué orden. Antes iba todo en fila: estado, ofertas de
 * comida, viaje actual y, al final, las ofertas de viaje. Con la red de Venezuela eso son tres o cuatro
 * viajes de ida y vuelta (2 a 4 s) antes de ver una oferta que dura 35 s. Medido en producción el 18 dic:
 * ofertas vistas entre 1 y 28 s después de creadas.
 *
 * Ahora, si en la carga anterior el conductor estaba conectado y libre, las ofertas de viaje se piden
 * a la vez que el estado y se muestran apenas llegan. Al final se decide como siempre: con un viaje en
 * curso, desconectado u ocupado, las ofertas quedan vacías. No se hace ni una petición de más: la de las
 * ofertas ya se hacía en ese caso, ahora solo sale antes.
 */
export type CargaViva<E, C, V, O> = {
  /** ¿En la carga anterior estaba conectado, sin pedido activo y sin viaje? */
  libreAntes: boolean;
  estado: () => Promise<E>;
  comida: () => Promise<C[]>;
  viaje: () => Promise<V>;
  ofertasViaje: () => Promise<O[]>;
  alEstado: (s: E) => void;
  alComida: (o: C[]) => void;
  alViaje: (v: V) => void;
  alOfertasViaje: (o: O[]) => void;
};

/** ¿Puede recibir ofertas de viaje? Conectado, sin pedido de comida activo y sin viaje en curso. */
/** C-VIAJE-AL-ACEPTAR: cuándo se vuelve a preguntar por el viaje recién aceptado si aún no llegó. */
export const MS_REPREGUNTAR_TRAS_ACEPTAR = [1500, 3500, 7000] as const;

export const libreParaViaje = (
  s: { conectado?: unknown; activo?: unknown },
  v: { operacion?: unknown },
) => Boolean(s.conectado) && !s.activo && !v.operacion;

export async function cargaViva<
  E extends { conectado?: unknown; activo?: unknown },
  C,
  V extends { operacion?: unknown },
  O,
>(
  p: CargaViva<E, C, V, O>,
): Promise<{
  estado: E;
  viaje: V;
  libre: boolean;
  /** false: no se pudo leer si hay ofertas (no es lo mismo que «no hay»). */
  ofertasLeidas: boolean;
}> {
  const leer = () => p.ofertasViaje().catch(() => null);
  // Mientras la carga no decide, la respuesta temprana se puede mostrar; después, manda la decisión.
  let temprano = true;
  const temprana = p.libreAntes ? leer() : null;
  void temprana?.then((o) => {
    if (o && temprano) p.alOfertasViaje(o);
  });
  try {
    const s = await p.estado();
    p.alEstado(s);
    p.alComida(s.conectado && !s.activo ? await p.comida() : []);
    const v = await p.viaje();
    p.alViaje(v);
    const libre = libreParaViaje(s, v);
    temprano = false;
    const ofertas = libre ? ((temprana ? await temprana : null) ?? (await leer())) : [];
    p.alOfertasViaje(ofertas ?? []);
    return { estado: s, viaje: v, libre, ofertasLeidas: ofertas !== null };
  } finally {
    temprano = false;
  }
}

/**
 * C-BASE-POR-PAIS fase 3 (15 dic 2026) — Venezuela. El panel del equipo ve todos los estados a la vez:
 * cada lectura del equipo pide `TODAS` (el servidor junta la central y cada estado encendido y marca
 * cada fila con `_celda`), y cada cambio sobre una fila viaja con la celda de donde vino esa fila.
 * Con los estados apagados el servidor ignora todo esto: nada cambia.
 */
export const CABECERA_CELDA = 'x-divoox-celda';
const RUTAS_DEL_EQUIPO = /^\/datos\/(admin|gerente|lider|equipo|operaciones|superadmin)(\/|$|\?)/;
const CAMPOS_CON_ID = [
  'id',
  'usuarioId',
  'usuario_id',
  'pedidoId',
  'pedido_id',
  'viajeId',
  'operacionId',
  'operacion_id',
  'conductorId',
  'repartidorId',
  'restauranteId',
  'ticketId',
];

/** Cuántas filas se recuerdan (las pantallas del día no pasan de unos miles). */
const TOPE = 20_000;

export function crearCeldasPanel() {
  const celdaDe = new Map<string, string>();

  function recordarFila(x: Record<string, unknown>) {
    const id = x.id;
    const celda = x._celda;
    if ((typeof id === 'string' || typeof id === 'number') && typeof celda === 'string') {
      if (celdaDe.size >= TOPE) celdaDe.delete(celdaDe.keys().next().value!);
      celdaDe.set(String(id), celda);
    }
  }
  function recorrer(v: unknown, hondo = 0) {
    if (hondo > 6 || !v || typeof v !== 'object') return;
    if (Array.isArray(v)) {
      for (const x of v) recorrer(x, hondo + 1);
      return;
    }
    const o = v as Record<string, unknown>;
    recordarFila(o);
    for (const x of Object.values(o)) if (x && typeof x === 'object') recorrer(x, hondo + 1);
  }

  /** La celda de un cambio: la de la fila nombrada en la dirección o en el cuerpo. */
  function celdaDeCambio(ruta: string, cuerpo: unknown): string | null {
    const camino = ruta.split('?')[0]!.split('/').filter(Boolean);
    for (const parte of [...camino].reverse()) {
      const c = celdaDe.get(decodeURIComponent(parte));
      if (c) return c;
    }
    if (cuerpo && typeof cuerpo === 'object' && !Array.isArray(cuerpo)) {
      const o = cuerpo as Record<string, unknown>;
      for (const campo of CAMPOS_CON_ID) {
        const v = Object.hasOwn(o, campo) ? Reflect.get(o, campo) : undefined;
        if (typeof v === 'string' || typeof v === 'number') {
          const c = celdaDe.get(String(v));
          if (c) return c;
        }
      }
    }
    return null;
  }

  return {
    cabecera(metodo: string, ruta: string, cuerpo: unknown): string | null {
      if (!RUTAS_DEL_EQUIPO.test(ruta)) return null;
      if (metodo === 'GET') return 'TODAS';
      // CENTRAL = la sesión de siempre: no hace falta cabecera.
      const c = celdaDeCambio(ruta, cuerpo);
      return c && c !== 'CENTRAL' ? c : null;
    },
    recordar(ruta: string, datos: unknown) {
      if (RUTAS_DEL_EQUIPO.test(ruta)) recorrer(datos);
    },
  };
}

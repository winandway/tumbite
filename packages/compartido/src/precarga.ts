/**
 * C-BASE-CARGA (18 dic 2026, orden de Richard: «tres días con las bases de datos cayéndose») — todos
 * los países · Divoox Driver (paquete compartido).
 *
 * Abrir Driver eran unas 39 peticiones en cinco segundos (unas 180 llamadas a la base). Ahora, antes de
 * montar la pantalla de inicio, la app pide TODO lo del arranque en una sola petición
 * (`GET /datos/conductor/arranque`) y guarda cada respuesta unos segundos. Cuando una pantalla pide una
 * de esas rutas, la recibe de aquí sin ir al servidor. Las pantallas no cambian.
 *
 * - Solo respuestas buenas (2xx). Una ruta que falló dentro del arranque se pide sola, como siempre.
 * - Cada respuesta sirve UNA vez (dos, las tarjetas que se montan dos veces) y vale `MS_PRECARGA`.
 * - Con la base ocupada, las pantallas que piden rutas del arranque se juntan en UN arranque (api.ts).
 * - Cualquier envío (POST, PUT, PATCH, DELETE) borra todo: lo que la persona hace se ve en el acto.
 * - Un servidor viejo (sin la ruta) contesta 404 y la app sigue como antes.
 */
export const MS_PRECARGA = 10_000;
/** Si el arranque tarda más que esto, la pantalla se monta igual (y pide lo suyo como antes). */
export const ESPERA_MAXIMA_PRECARGA_MS = 4_000;
export const RUTA_ARRANQUE = '/datos/conductor/arranque';

/**
 * El «desde» de las ganancias de Inicio (lo que se cobró en mano): el lunes de esta semana o el día 1
 * del mes, lo que llegue antes, con un día de margen (el servidor filtra en UTC y la app en hora local).
 */
export function desdeGananciasInicio(ahora = new Date()): string {
  const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
  const inicioSemana = new Date(ahora);
  inicioSemana.setDate(ahora.getDate() - ((ahora.getDay() + 6) % 7));
  const desde = new Date(Math.min(inicioMes.getTime(), inicioSemana.getTime()) - 86_400_000);
  return desde.toISOString().slice(0, 10);
}

/** Lo que Driver pide al abrir (Inicio.tsx, la puerta del celular y lo que se monta con él). Lista cerrada en el servidor. */
export function rutasArranqueDriver(p: { avisoIa: string | number; desde?: string }): string[] {
  return [
    '/datos/repartidor/saldo-prepago',
    '/datos/cuentas/yo/regalo',
    '/datos/billetera',
    '/datos/repartidor/avisos',
    '/datos/conductor/que-te-falta',
    '/datos/conductor/panel-servicios',
    '/datos/repartidor/flota',
    '/datos/repartidor/estado',
    '/datos/conductor/fundador',
    '/datos/repartidor/mi-gerente',
    '/datos/repartidor/clientes',
    `/datos/conductor/verificacion?opcionales=1&aviso=${p.avisoIa}`,
    '/datos/repartidor/llamados',
    '/datos/repartidor/accesibilidad',
    '/datos/conductor/mediciones',
    `/datos/repartidor/ganancias?desde=${p.desde ?? desdeGananciasInicio()}`,
    '/datos/v1/flex/conductor/invitaciones',
    '/datos/v1/flex/conductor/rutas',
    '/datos/cuentas/perfil',
    '/datos/cuentas/lugar',
    '/datos/cuentas/grupo-zona',
    '/datos/repartidor/destino',
    '/datos/repartidor/regreso',
    '/datos/conductor/operaciones/actual',
    // La puerta del celular y los anuncios emergentes, que se piden al mismo tiempo que el arranque.
    '/datos/cuentas/telefono',
    '/datos/anuncios-internos',
  ];
}

/**
 * C-ESCUDO-BASE (plan V4, etapa 1): lo secundario del arranque va en un arranque aparte, después de lo
 * esencial (C-OLA-EN-FRIO: de 20 a 90 s al azar, ESCALONAR_LARGO), cuando lo esencial ya está en
 * pantalla: saldo, viaje, ofertas, estado y verificación primero; las tarjetas de abajo después. Las pantallas que lo piden antes lo esperan.
 */
export const RUTAS_ARRANQUE_DESPUES = new Set([
  '/datos/cuentas/yo/regalo',
  '/datos/repartidor/clientes',
  '/datos/repartidor/llamados',
  '/datos/repartidor/accesibilidad',
  '/datos/conductor/mediciones',
  '/datos/v1/flex/conductor/invitaciones',
  '/datos/repartidor/destino',
  '/datos/repartidor/regreso',
  '/datos/cuentas/grupo-zona',
  '/datos/cuentas/lugar',
  '/datos/repartidor/mi-gerente',
  '/datos/conductor/fundador',
  '/datos/repartidor/flota',
  '/datos/anuncios-internos',
]);
/**
 * C-OLA-EN-FRIO (18 dic 2026, Gerencia): lo que no hace falta para pintar el mapa pero se ve pronto (la
 * campana y los cobros en mano) va en un arranque aparte, unos segundos después de lo
 * esencial. Mientras tanto cada pieza muestra su espera (sin punto en la campana, sin tarjeta), nunca un
 * cero.
 */
export const RUTAS_ARRANQUE_PRONTO = new Set([
  '/datos/repartidor/avisos',
  '/datos/repartidor/ganancias',
]);

/** Cuándo sale cada escalón del arranque, en milisegundos después de lo esencial: [mínimo, máximo]. */
export type Escalonar = {
  prontoMs: readonly [number, number];
  despuesMs: readonly [number, number];
};
/**
 * C-OLA-EN-FRIO: trescientos conductores que abren Driver en el mismo minuto (un aviso masivo, la hora
 * pico) ya no piden todo a la vez: lo pronto se reparte entre 3 y 10 s y lo de después entre 20 y 90 s,
 * al azar. Es lo que usa Driver si el servidor no dice otra cosa.
 */
export const ESCALONAR_LARGO: Escalonar = {
  prontoMs: [3_000, 10_000],
  despuesMs: [20_000, 90_000],
};
/** El sitio de pruebas y las pruebas de pantallas: como antes (lo de después, de 2 a 5 s). */
export const ESCALONAR_CORTO: Escalonar = { prontoMs: [0, 0], despuesMs: [2_000, 5_000] };
/**
 * Una pantalla que se abre pasado este tiempo desde que llegó lo esencial no espera su escalón: lo
 * adelanta (el conductor la abrió a propósito). Las tarjetas de Inicio, que se montan antes o justo al
 * llegar el estado, sí esperan.
 */
export const ADELANTAR_TRAS_MS = 3_000;
const TOPE_ESCALON_MS = 120_000;

/** Lo que dice el servidor en el arranque (`escalonar`), revisado; null si no dice nada válido. */
export function leerEscalonar(x: unknown): Escalonar | null {
  const par = (v: unknown): [number, number] | null => {
    if (!Array.isArray(v) || v.length !== 2) return null;
    const [a, b] = v.map(Number);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    const min = Math.min(TOPE_ESCALON_MS, Math.max(0, a!));
    return [min, Math.min(TOPE_ESCALON_MS, Math.max(min, b!))];
  };
  const o = (x ?? {}) as { prontoMs?: unknown; despuesMs?: unknown };
  const prontoMs = par(o.prontoMs);
  const despuesMs = par(o.despuesMs);
  return prontoMs && despuesMs ? { prontoMs, despuesMs } : null;
}

/** Un momento al azar dentro del escalón. */
export const demoraDe = ([min, max]: readonly [number, number], azar = Math.random()) =>
  Math.round(min + (max - min) * azar);

export const consultaArranque = (rutas: string[]) =>
  `${RUTA_ARRANQUE}?${rutas.map((r) => `r=${encodeURIComponent(r)}`).join('&')}`;

/**
 * Las tarjetas de Inicio que se montan dos veces al abrir (al llegar el estado del conductor la pantalla
 * cambia de diseño y React las vuelve a montar). Solo leen al montarse: la segunda vez, dentro de los
 * diez segundos, reciben la misma respuesta. Las demás rutas (el viaje actual, la puerta del celular,
 * la campana) sirven UNA vez: cuando vuelven a preguntar es porque esperan algo nuevo.
 */
export const RUTAS_DOS_VECES = new Set([
  '/datos/conductor/fundador',
  '/datos/repartidor/flota',
  '/datos/v1/flex/conductor/invitaciones',
  '/datos/cuentas/perfil',
  '/datos/cuentas/yo/regalo',
]);

type Guardada = { hasta: number; datos: unknown; quedan: number };

export function crearPrecarga(reloj: () => number = Date.now) {
  const guardadas = new Map<string, Guardada>();
  return {
    /** Guarda lo que trajo el arranque (solo lo que salió bien). */
    guardar(respuesta: unknown) {
      const rutas = (respuesta as { rutas?: Record<string, { estado?: unknown; datos?: unknown }> })
        ?.rutas;
      if (!rutas || typeof rutas !== 'object') return 0;
      const hasta = reloj() + MS_PRECARGA;
      let n = 0;
      for (const [ruta, r] of Object.entries(rutas)) {
        const estado = Number(r?.estado);
        if (estado >= 200 && estado < 300) {
          guardadas.set(ruta, { hasta, datos: r.datos, quedan: RUTAS_DOS_VECES.has(ruta) ? 2 : 1 });
          n++;
        }
      }
      return n;
    },
    /**
     * La respuesta guardada de esa ruta, si todavía vale; si no, `undefined`. Sirve UNA vez (dos las
     * tarjetas de `RUTAS_DOS_VECES`): la pantalla que vuelve a preguntar (el viaje actual tras un aviso,
     * la puerta del celular) va al servidor y nunca recibe una copia de hace unos segundos.
     */
    tomar(ruta: string): { datos: unknown } | undefined {
      const g = guardadas.get(ruta);
      if (!g) return undefined;
      if (g.hasta <= reloj()) {
        guardadas.delete(ruta);
        return undefined;
      }
      g.quedan--;
      if (g.quedan <= 0) guardadas.delete(ruta);
      // Una copia para cada pantalla: ninguna toca lo que recibe la otra (como dos respuestas de red).
      return {
        datos: g.quedan > 0 ? (JSON.parse(JSON.stringify(g.datos ?? null)) as unknown) : g.datos,
      };
    },
    olvidar() {
      guardadas.clear();
    },
    get cuantas() {
      return guardadas.size;
    },
  };
}
export type Precarga = ReturnType<typeof crearPrecarga>;

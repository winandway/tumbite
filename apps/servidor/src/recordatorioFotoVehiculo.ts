import { z } from 'zod';
import { type AjustesRezagados, leerAjustesRezagados } from './rezagados';
import { vehiculosSinFotos } from './vehiculoSinFotos';
import { consentimientos } from './whatsappFalta';

/**
 * C-VEHICULO-SIN-FOTOS (26 dic 2026) — todos los países. El recordatorio «falta la foto de tu
 * vehículo» del vigilante de registros, con su interruptor por ciudad.
 *
 * Cómo nace: IGUAL que estaba. El recordatorio sale solo en las ciudades con los recordatorios de
 * registro «encendidos» (El Vigía y Tucaní). Esta lista suma ciudades donde sale SOLO ese paso, sin
 * encender los demás recordatorios del registro. Nace vacía: encender una ciudad manda mensajes a
 * gente real, y eso lo decide Richard.
 *
 * Qué NO tocar: la lista vive en su propia clave de `config` (no dentro de «rezagados»: la pantalla
 * de recordatorios rearma esos ajustes campo por campo y la borraría). Los topes de siempre siguen
 * igual (uno al día por persona, tres por paso, el tope del día, el horario, las bajas, nunca a una
 * cuenta de prueba): esto solo decide en qué ciudades se mira ese paso.
 */
export const CLAVE_FOTO_VEHICULO_ZONAS = 'rezagados_foto_vehiculo';

/**
 * Los cupos PROPIOS de las ciudades «solo foto del vehículo» (pedido del dueño de despacho): no salen
 * del tope del día de las ciudades con todo encendido, y esas van primero en cada vuelta.
 */
/** Correos y SMS al día, entre todas las ciudades «solo foto». */
export const TOPE_DIARIO_FOTO_VEHICULO = 60;
/** WhatsApp al día, entre todas las ciudades «solo foto» (además del tope de gasto del canal). */
export const TOPE_DIARIO_WHATSAPP_FOTO_VEHICULO = 60;
/** WhatsApp por vuelta del reloj. */
export const LOTE_WHATSAPP_FOTO_VEHICULO = 10;
/** El cursor de su vuelta de WhatsApp (aparte del de la vuelta de siempre). */
export const CLAVE_CURSOR_WHATSAPP_FOTO = 'whatsapp_falta_cursor_foto_vehiculo';

/**
 * Lo que ya salió solo en las últimas 24 horas, partido en dos: `resto` (correos y SMS de las ciudades
 * con todo encendido: lo que se descuenta de SU tope del día) y `aparte` (lo de las ciudades «solo
 * foto», que tiene su cupo propio). Parte de los mensajes del día (por su índice de fecha) y busca a
 * cada persona por su clave: no recorre la tabla de usuarios. Solo lee.
 */
export async function gastoDelDiaPorCiudades(
  db: D1Database,
  desde: string,
  aparte: readonly string[],
): Promise<{ resto: number; aparte: { deCobro: number; whatsapp: number } }> {
  const lista = aparte.map(() => '?').join(', ') || 'NULL';
  const f = await db
    .prepare(
      `SELECT COALESCE(SUM(x.cobro AND NOT x.ap), 0) AS resto,
              COALESCE(SUM(x.cobro AND x.ap), 0) AS c,
              COALESCE(SUM(x.wa AND x.ap), 0) AS w
         FROM (SELECT m.canal IN ('correo', 'sms') AS cobro, m.canal = 'whatsapp' AS wa,
                      COALESCE(COALESCE(r.zona_id, u.zona_id) IN (${lista}), 0) AS ap
                 FROM rezagados_mensajes m
                 LEFT JOIN usuarios u ON u.id = m.usuario_id
                 LEFT JOIN repartidores r ON r.usuario_id = m.usuario_id
                WHERE m.origen = 'auto' AND m.creado_en >= ?) x`,
    )
    .bind(...aparte, desde)
    .first<{ resto: number; c: number; w: number }>();
  return {
    resto: Number(f?.resto ?? 0),
    aparte: { deCobro: Number(f?.c ?? 0), whatsapp: Number(f?.w ?? 0) },
  };
}

/** Cuántas ciudades pueden ir aparte: cada una es un valor de la consulta del cupo (la base admite 100). */
export const MAXIMO_CIUDADES_FOTO_VEHICULO = 80;
const esquema = z.object({ zonas: z.array(z.string().min(1).max(60)).max(500) });

/** Las ciudades donde el recordatorio de la foto del vehículo está encendido aparte. */
export async function leerZonasFotoVehiculo(db: D1Database): Promise<string[]> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_FOTO_VEHICULO_ZONAS)
    .first<{ valor: string }>();
  if (!f) return [];
  try {
    const r = esquema.safeParse(JSON.parse(f.valor));
    if (r.success) return [...new Set(r.data.zonas)];
    console.error('recordatorio de la foto del vehículo: ajustes inválidos, va apagado');
  } catch (e) {
    console.error('recordatorio de la foto del vehículo: ajustes ilegibles, va apagado', e);
  }
  return [];
}

export async function guardarZonasFotoVehiculo(db: D1Database, zonas: readonly string[]) {
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
    )
    .bind(CLAVE_FOTO_VEHICULO_ZONAS, JSON.stringify({ zonas: [...new Set(zonas)].sort() }))
    .run();
}

/**
 * Las ciudades donde sale SOLO el paso de la foto del vehículo: las de la lista que no tienen ya
 * todos los recordatorios encendidos (pieza pura, la usa la vuelta del reloj).
 */
export function zonasSoloFotoVehiculo(
  a: Pick<AjustesRezagados, 'zonas'>,
  lista: readonly string[],
): string[] {
  const encendidas = new Set(
    Object.entries(a.zonas)
      .filter(([, m]) => m === 'encendido')
      .map(([z]) => z),
  );
  // El tope va aquí también: si después se apaga «todo» en una ciudad de la lista, no se pasa.
  return lista.filter((z) => !encendidas.has(z)).slice(0, MAXIMO_CIUDADES_FOTO_VEHICULO);
}

/**
 * ¿Se le puede escribir a esta cuenta en esta vuelta? Sí en una ciudad con todos los recordatorios
 * encendidos, sí si la cuenta está autorizada una por una, y en una ciudad «solo foto del vehículo»
 * ÚNICAMENTE si lo que le falta es esa foto (pieza pura).
 */
export function leTocaRecordatorio(
  c: { id: string; zona: string; paso: string | null },
  r: {
    encendidas: ReadonlySet<string>;
    autorizados: ReadonlySet<string>;
    soloFoto: ReadonlySet<string>;
  },
): boolean {
  return (
    r.encendidas.has(c.zona) ||
    r.autorizados.has(c.id) ||
    (r.soloFoto.has(c.zona) && c.paso === 'foto_vehiculo')
  );
}

/** De estos usuarios, los que el vigilante todavía mira (la misma ventana de `SQL_CANDIDATOS`). */
async function registradosDesde(db: D1Database, ids: readonly string[], desde: string) {
  const salida = new Set<string>();
  for (let i = 0; i < ids.length; i += 90) {
    const lote = ids.slice(i, i + 90);
    const { results } = await db
      .prepare(
        `SELECT id FROM usuarios WHERE id IN (${lote.map(() => '?').join(', ')})
            AND (creado_en >= ? OR (lugar_paso_en IS NOT NULL AND lugar_paso_en >= ?))`,
      )
      .bind(...lote, desde, desde)
      .all<{ id: string }>();
    for (const f of results) salida.add(String(f.id));
  }
  return salida;
}

export type CiudadFotoVehiculo = {
  zonaId: string;
  ciudad: string;
  pais: string;
  /** Conductores reales con el vehículo guardado y sin la foto del frente. */
  sinFotos: number;
  /** De esos, cuántos confirmaron su celular por WhatsApp (el canal que sí les llega). */
  conWhatsapp: number;
  /** De esos, cuántos tienen la identidad aprobada: son a quienes hoy les toca ese paso. */
  conIdentidad: number;
  /**
   * De esos, cuántos mira el recordatorio: los que se registraron dentro de la ventana de días del
   * vigilante. A los más viejos no les llega nada solo: se les escribe desde la lista.
   */
  alcanzables: number;
  /** Ya recibe todos los recordatorios del registro (se cambia en «Recordatorios de registro»). */
  todoEncendido: boolean;
  /** Encendido aparte, solo para la foto del vehículo. */
  encendido: boolean;
};

/**
 * El tablero del interruptor: por ciudad, cuántos tienen el vehículo sin fotos y a cuántos les
 * llegaría. Solo lee; no manda nada. Salen las ciudades con alguien en la lista o ya encendidas.
 */
export async function ciudadesFotoVehiculo(db: D1Database): Promise<CiudadFotoVehiculo[]> {
  const [ajustes, lista, sinFotos, { results: zonas }] = await Promise.all([
    leerAjustesRezagados(db),
    leerZonasFotoVehiculo(db),
    vehiculosSinFotos(db),
    db
      .prepare(
        'SELECT id, nombre, pais FROM zonas WHERE activa = 1 ORDER BY pais, nombre LIMIT 300',
      )
      .all<{ id: string; nombre: string; pais: string }>(),
  ]);
  const permisos = await consentimientos(
    db,
    sinFotos.map((c) => c.conductorId),
  );
  const aparte = new Set(lista);
  const recientes = await registradosDesde(
    db,
    sinFotos.map((c) => c.conductorId),
    new Date(Date.now() - ajustes.ventanaDias * 86_400_000)
      .toISOString()
      .slice(0, 19)
      .replace('T', ' '),
  );
  return zonas
    .map((z) => {
      const suyos = sinFotos.filter((c) => c.zonaId === z.id);
      const todoEncendido = ajustes.zonas[z.id] === 'encendido';
      return {
        zonaId: z.id,
        ciudad: z.nombre,
        pais: z.pais,
        sinFotos: suyos.length,
        conWhatsapp: suyos.filter((c) => permisos.get(c.conductorId)?.ok).length,
        conIdentidad: suyos.filter((c) => c.identidad === 'aprobado').length,
        alcanzables: suyos.filter((c) => recientes.has(c.conductorId)).length,
        todoEncendido,
        encendido: todoEncendido || aparte.has(z.id),
      };
    })
    .filter((z) => z.sinFotos > 0 || z.encendido)
    .sort((a, b) => b.sinFotos - a.sinFotos || a.ciudad.localeCompare(b.ciudad));
}

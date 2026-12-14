import { gerenteDeLaZona } from './ciudadDeSuGerente';
import type { Env } from './env';
import { ErrorDatos } from './validar';
import { type Aviso, type Idioma, notificar } from './notificaciones';

/**
 * C-CLIENTES-GERENTE-OFICIAL (2 dic 2026) y C-GERENTE-POR-CIUDAD (11 dic 2026, Richard) — todos los
 * países. El CLIENTE de una ciudad con Gerente de Zona queda anotado bajo él (el único o, si hay
 * varios, el oficial), para que lo vea en «Mi equipo» y le ayude. Reglas:
 * - NO entra a `miembros_equipo` (esa tabla cuenta conductores y la comisión del equipo sale de sus
 *   operaciones): vive en `clientes_de_gerente` y NO da ganancias; la pantalla no promete nada.
 * - Con código viejo o enlace de otro Gerente manda la ciudad. Nunca una cuenta de prueba o nuestra.
 * - Si ya está anotado no cambia (el primero que lo recibió se queda con él).
 * - El Gerente ve lo útil para ayudar: si confirmó su celular y si ya hizo su primer viaje.
 *   Nada de dinero, ni correo, ni celular, ni direcciones.
 * - C-CLIENTES-CIUDAD-SIN-NOMBRE (14 dic 2026, Gerencia; Richard lo notó) — todos los países: el
 *   cliente que llegó SIN su código es un desconocido para el Gerente. Su nombre no le sirve para
 *   ayudarlo (no tiene su celular) y sí lo expone: el servidor NUNCA lo manda. En su lugar va un alias
 *   estable que no se puede revertir («Cliente C-48213», de la huella del id). Solo el cliente que el
 *   Gerente invitó con su propio código personal (C-REFERIDOS-CLIENTES-CONDUCTOR) conserva su nombre:
 *   ese lo trajo él. El código del equipo no vale en la app de clientes.
 * - Para ayudarlos, el Gerente toca «Recordarles que confirmen su celular» o «Invitarlos a su primer
 *   viaje»: el aviso lo manda Divoox por la app del cliente, nunca el Gerente; como mucho UNO por
 *   cliente cada 72 horas y por tandas (RECORDATORIOS_POR_VUELTA por minuto). El Gerente nunca recibe
 *   su teléfono.
 */

/** Cuántos clientes se muestran por pantalla. */
export const TOPE_CLIENTES_GERENTE = 200;

/**
 * Anota al cliente bajo el Gerente oficial de `zonaId`, si aplica. Devuelve true si quedó anotado ahora.
 * Corre cuando se sabe la ciudad del cliente: al registrarse, al elegir su ciudad y cuando su ciudad abre.
 */
export async function anotarClienteDeGerente(
  db: D1Database,
  clienteId: string,
  zonaId: string | null | undefined,
): Promise<boolean> {
  const g = await gerenteDeLaZona(db, zonaId);
  if (!g) return false;
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO clientes_de_gerente (cliente_id, gerente_id, zona_id)
       SELECT u.id, ?2, ?3 FROM usuarios u
        WHERE u.id = ?1 AND u.rol = 'cliente' AND u.activo = 1
          AND u.es_prueba = 0 AND lower(u.correo) NOT LIKE '%@windoce.com'
          AND lower(u.nombre) NOT LIKE '%soporte%'
          AND u.id <> ?2`,
    )
    .bind(clienteId, g.usuarioId, zonaId)
    .run();
  return Boolean(r.meta.changes);
}

/** C-CLIENTES-CIUDAD-SIN-NOMBRE: horas mínimas entre dos recordatorios al mismo cliente. */
export const HORAS_ENTRE_RECORDATORIOS = 72;
/** Cuántos recordatorios salen por vuelta del reloj (cada minuto), como C-AVISOS-ESCALONADOS. */
export const RECORDATORIOS_POR_VUELTA = 40;

export type TipoRecordatorio = 'celular' | 'viaje';

/**
 * El alias del cliente: «C-» y cinco cifras de la huella SHA-256 de su id. Siempre el mismo para el
 * mismo cliente y no se puede volver atrás (el id es un UUID: no hay forma de adivinarlo).
 */
export async function aliasCliente(clienteId: string): Promise<string> {
  const huella = new Uint8Array(
    await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(`cliente-de-gerente:${clienteId}`),
    ),
  );
  const n = ((huella[0]! << 24) | (huella[1]! << 16) | (huella[2]! << 8) | huella[3]!) >>> 0;
  return `C-${String(10000 + (n % 90000))}`;
}

export type ClienteDeGerente = {
  /** El alias (nunca el id de la cuenta): sirve de clave en la pantalla. */
  id: string;
  /** «C-48213»: lo que la pantalla muestra de quien llegó sin su código. */
  alias: string;
  /**
   * Su nombre solo si el Gerente lo invitó con su código; si no, el alias con «Cliente» delante
   * (así una app vieja, que muestra `nombre`, ya no ve el nombre real).
   */
  nombre: string;
  /** Lo invitó el Gerente con su propio código. */
  invitadoPorTi: boolean;
  /** Confirmó su celular con el código. */
  celularConfirmado: boolean;
  /** Ya hizo su primer viaje o pedido (terminado o entregado). */
  primerViaje: boolean;
  /** Desde cuándo es su cliente (fecha de la base, UTC). */
  desde: string;
};

export type ClientesDelGerente = {
  total: number;
  confirmaron: number;
  conPrimerViaje: number;
  /** A cuántos se les puede recordar ahora cada cosa (les falta y no tuvieron aviso en 72 horas). */
  porRecordar: Record<TipoRecordatorio, number>;
  lista: ClienteDeGerente[];
};

/** Hizo su primer viaje o pedido (SQL sobre `u.id`). */
const HIZO_PRIMER_VIAJE = `(EXISTS (SELECT 1 FROM operaciones o WHERE o.cliente_id = u.id AND o.estado_general = 'terminada')
          OR EXISTS (SELECT 1 FROM pedidos p WHERE p.cliente_id = u.id AND p.estado = 'entregado'))`;
/** Ya tuvo un recordatorio en las últimas 72 horas (SQL sobre `u.id`). */
const RECORDADO_HACE_POCO = `EXISTS (SELECT 1 FROM recordatorios_clientes rc WHERE rc.cliente_id = u.id
            AND rc.creado_en > datetime('now', '-${HORAS_ENTRE_RECORDATORIOS} hours'))`;

/** Los clientes anotados bajo este Gerente (solo los suyos: lo decide el servidor con la sesión). */
export async function clientesDelGerente(
  db: D1Database,
  gerenteId: string,
): Promise<ClientesDelGerente> {
  const { results } = await db
    .prepare(
      `SELECT u.id, cg.creado_en AS desde,
         -- C-CLIENTES-CIUDAD-SIN-NOMBRE: el nombre solo sale de la base si lo invitó el Gerente.
         CASE WHEN EXISTS (SELECT 1 FROM clientes_de_conductor x WHERE x.cliente_id = u.id
                           AND x.conductor_id = cg.gerente_id AND x.estado = 'activo')
                OR EXISTS (SELECT 1 FROM referidos r WHERE r.invitado_id = u.id AND r.invitador_id = cg.gerente_id)
              THEN u.nombre END AS nombre_suyo,
         u.telefono_verificado_en IS NOT NULL AS confirmado,
         ${HIZO_PRIMER_VIAJE} AS viaje,
         ${RECORDADO_HACE_POCO} AS reciente
         FROM clientes_de_gerente cg JOIN usuarios u ON u.id = cg.cliente_id
        WHERE cg.gerente_id = ? AND u.activo = 1
        ORDER BY cg.creado_en DESC LIMIT ${TOPE_CLIENTES_GERENTE}`,
    )
    .bind(gerenteId)
    .all<{
      id: string;
      nombre_suyo: string | null;
      desde: string;
      confirmado: number;
      viaje: number;
      reciente: number;
    }>();
  const lista: (ClienteDeGerente & { reciente: boolean })[] = await Promise.all(
    results.map(async (r) => {
      const alias = await aliasCliente(r.id);
      const suyo = r.nombre_suyo !== null && r.nombre_suyo !== undefined;
      return {
        id: alias,
        alias,
        nombre: suyo ? String(r.nombre_suyo) : `Cliente ${alias}`,
        invitadoPorTi: suyo,
        celularConfirmado: Number(r.confirmado) === 1,
        primerViaje: Number(r.viaje) === 1,
        desde: r.desde,
        reciente: Number(r.reciente) === 1,
      };
    }),
  );
  return {
    total: lista.length,
    confirmaron: lista.filter((c) => c.celularConfirmado).length,
    conPrimerViaje: lista.filter((c) => c.primerViaje).length,
    porRecordar: {
      celular: lista.filter((c) => !c.celularConfirmado && !c.reciente).length,
      viaje: lista.filter((c) => !c.primerViaje && !c.reciente).length,
    },
    lista: lista.map(
      ({ id, alias, nombre, invitadoPorTi, celularConfirmado, primerViaje, desde }) => ({
        id,
        alias,
        nombre,
        invitadoPorTi,
        celularConfirmado,
        primerViaje,
        desde,
      }),
    ),
  };
}

/** Qué le falta a un cliente para cada recordatorio (SQL sobre `u.id`). */
const leFalta = (tipo: TipoRecordatorio): string =>
  tipo === 'celular' ? 'u.telefono_verificado_en IS NULL' : `NOT ${HIZO_PRIMER_VIAJE}`;

/**
 * El Gerente toca un botón: se anotan en la cola los clientes suyos a los que les falta eso y no
 * tuvieron recordatorio en 72 horas. Divoox los manda por tandas desde el reloj.
 */
export async function recordarAClientes(
  db: D1Database,
  gerenteId: string,
  tipo: TipoRecordatorio,
): Promise<{ encolados: number; recientes: number }> {
  const tiene = await db
    .prepare('SELECT 1 AS si FROM clientes_de_gerente WHERE gerente_id = ? LIMIT 1')
    .bind(gerenteId)
    .first();
  if (!tiene)
    throw new ErrorDatos('Solo el Gerente de Zona de la ciudad puede pedir esto.', undefined, 403);
  const cuenta = await db
    .prepare(
      `SELECT COUNT(*) AS faltan, COALESCE(SUM(${RECORDADO_HACE_POCO}), 0) AS recientes
         FROM clientes_de_gerente cg JOIN usuarios u ON u.id = cg.cliente_id
        WHERE cg.gerente_id = ? AND u.activo = 1 AND ${leFalta(tipo)}`,
    )
    .bind(gerenteId)
    .first<{ faltan: number; recientes: number }>();
  const faltan = Number(cuenta?.faltan ?? 0);
  const recientes = Number(cuenta?.recientes ?? 0);
  if (!faltan)
    throw new ErrorDatos(
      tipo === 'celular'
        ? 'Todos tus clientes ya confirmaron su celular.'
        : 'Todos tus clientes ya hicieron su primer viaje.',
      undefined,
      409,
    );
  if (recientes >= faltan)
    throw new ErrorDatos(
      'Ya les llegó un recordatorio hace poco. Divoox les vuelve a avisar 72 horas después del último.',
      undefined,
      429,
    );
  const r = await db
    .prepare(
      `INSERT INTO recordatorios_clientes (id, cliente_id, gerente_id, tipo)
       SELECT lower(hex(randomblob(16))), u.id, cg.gerente_id, ?2
         FROM clientes_de_gerente cg JOIN usuarios u ON u.id = cg.cliente_id
        WHERE cg.gerente_id = ?1 AND u.activo = 1 AND ${leFalta(tipo)}
          AND NOT ${RECORDADO_HACE_POCO}`,
    )
    .bind(gerenteId, tipo)
    .run();
  return { encolados: Number(r.meta?.changes ?? 0), recientes };
}

/** El aviso que le llega al cliente (en la app de clientes), en su idioma. */
export function avisoRecordatorio(tipo: TipoRecordatorio): (i: Idioma) => Aviso {
  return (i) =>
    tipo === 'celular'
      ? {
          titulo: i === 'es' ? 'Confirma tu celular en Divoox' : 'Confirm your phone on Divoox',
          cuerpo:
            i === 'es'
              ? 'Abre Divoox y confirma tu número con el código que te enviamos. Toma menos de un minuto.'
              : 'Open Divoox and confirm your number with the code we send you. It takes less than a minute.',
          datos: { tipo: 'recordatorio_cliente', paso: 'celular' },
        }
      : {
          titulo: i === 'es' ? 'Tu primer viaje con Divoox' : 'Your first trip with Divoox',
          cuerpo:
            i === 'es'
              ? 'Abre Divoox, escribe a dónde vas y un conductor de tu ciudad te lleva.'
              : 'Open Divoox, enter where you’re going and a driver in your city takes you there.',
          datos: { tipo: 'recordatorio_cliente', paso: 'viaje' },
        };
}

/**
 * Vuelta del reloj: manda hasta RECORDATORIOS_POR_VUELTA recordatorios de la cola. Si al salir ya no
 * le falta (confirmó o viajó mientras tanto), no se le manda. Lee una vez; escribe solo si hay cola.
 */
export async function procesarRecordatoriosClientes(
  env: Env,
  db: D1Database,
  porVuelta = RECORDATORIOS_POR_VUELTA,
): Promise<{ enviados: number; innecesarios: number; sinTelefono: number }> {
  const r = { enviados: 0, innecesarios: 0, sinTelefono: 0 };
  // Primero solo los pendientes (índice parcial): la vuelta sin nada que mandar no paga la
  // consulta de «¿ya hizo su primer viaje?» (C-LECTURAS-VUELTA-RUTAS).
  const { results: pendientes } = await db
    .prepare(
      `SELECT id FROM recordatorios_clientes
        WHERE estado = 'pendiente' ORDER BY creado_en LIMIT ?`,
    )
    .bind(porVuelta)
    .all<{ id: string }>();
  if (!pendientes.length) return r;
  const { results } = await db
    .prepare(
      `SELECT rc.id, rc.cliente_id, rc.tipo,
         CASE rc.tipo WHEN 'celular' THEN ${leFalta('celular')} ELSE ${leFalta('viaje')} END AS falta
         FROM recordatorios_clientes rc JOIN usuarios u ON u.id = rc.cliente_id
        WHERE rc.id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(pendientes.map((p) => p.id)))
    .all<{ id: string; cliente_id: string; tipo: TipoRecordatorio; falta: number }>();
  const estados: { id: string; estado: string }[] = [];
  // La cuenta que ya no existe no frena la cola: su recordatorio queda como innecesario.
  const vistos = new Set(results.map((f) => f.id));
  for (const p of pendientes)
    if (!vistos.has(p.id)) {
      r.innecesarios++;
      estados.push({ id: p.id, estado: 'innecesario' });
    }
  for (let i = 0; i < results.length; i += 10) {
    await Promise.all(
      results.slice(i, i + 10).map(async (f) => {
        if (Number(f.falta) !== 1) {
          r.innecesarios++;
          estados.push({ id: f.id, estado: 'innecesario' });
          return;
        }
        const { enviados } = await notificar(env, db, { id: f.cliente_id, app: 'cliente' }, (i) =>
          avisoRecordatorio(f.tipo === 'celular' ? 'celular' : 'viaje')(i),
        );
        if (enviados) r.enviados++;
        else r.sinTelefono++;
        estados.push({ id: f.id, estado: enviados ? 'enviado' : 'sin_telefono' });
      }),
    );
  }
  await db.batch(
    estados.map((e) =>
      db
        .prepare(
          "UPDATE recordatorios_clientes SET estado = ?, enviado_en = datetime('now') WHERE id = ?",
        )
        .bind(e.estado, e.id),
    ),
  );
  return r;
}

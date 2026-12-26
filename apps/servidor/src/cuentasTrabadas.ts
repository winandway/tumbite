import { correosEquipo } from './avisosEquipo';
import { agrupador } from './agrupador';
import { nuevoId } from './cripto';
import { enviarCorreo } from './correo';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { veredictoTrabajo, veredictosTrabajo } from './puedeTrabajar';
import {
  DIAS_SIN_CONECTARSE,
  HORAS_VIAJE_TRABADO,
  MINUTOS_ESPERA_TRABADA,
  MOTIVOS_TRABADA,
  MOTIVOS_TRABADA_SIN_PODER_TRABAJAR,
  MOTIVO_TRABADA,
  type MotivoTrabada,
} from '@tumbite/compartido';
import {
  CASO_EN_FILA,
  type CasoTrabada,
  SQL_TRABADA_NECESITA_PERSONA,
  cerrarCasoSiDestrabado,
} from './trabadasAuto';
import { rachaSinRespuesta } from './ofertasSinRespuesta';
import { leerAjustesTrabadas } from './trabadasAjustes';
import { trabadosPorVehiculoSinFotos } from './vehiculoSinFotos';

/** Los motivos que no pasan por la regla de «puede trabajar» (el viaje a medias y quien aún no puede). */
const sinRegla = (m: MotivoTrabada) =>
  m === 'viaje_trabado' || MOTIVOS_TRABADA_SIN_PODER_TRABAJAR.includes(m);

export { OFERTAS_SIN_RESPUESTA_SEGUIDAS, desconectarSinRespuesta } from './ofertasSinRespuesta';

/** C-VEHICULO-SIN-FOTOS: a cuántos casos NUEVOS se les pasa la regla cara de «puede trabajar» por vuelta. */
export const LOTE_SIN_FOTOS_NUEVOS = 30;

type SinFotos = Awaited<ReturnType<typeof trabadosPorVehiculoSinFotos>>;

/** Dónde quedó la vuelta anterior del lote de casos nuevos (solo se escribe si no caben todos). */
export const CLAVE_CURSOR_SIN_FOTOS = 'vehiculo_sin_fotos_cursor';

/**
 * El lote de casos NUEVOS de esta vuelta: sigue donde quedó la anterior (`cursor`), así nadie se queda
 * sin turno corra la tarea cada hora, cada dos o salteada. Sin esto, treinta que sí pueden trabajar
 * (nunca se anotan en ningún lado) ocupaban el lote siempre y el bloqueado de después no entraba
 * nunca (hallazgo del revisor de calidad). Pieza pura: devuelve el lote y el cursor que sigue.
 */
export function loteSinFotosNuevos<T extends { conductorId: string; desde: string }>(
  nuevos: readonly T[],
  cursor: string,
): { lote: T[]; cursor: string | null } {
  const llave = (c: T) => `${c.desde}|${c.conductorId}`;
  const orden = [...nuevos].sort((x, y) => llave(x).localeCompare(llave(y)));
  if (orden.length <= LOTE_SIN_FOTOS_NUEVOS) return { lote: orden, cursor: null };
  const despues = orden.filter((c) => llave(c) > cursor);
  const lote = [...despues, ...orden.filter((c) => llave(c) <= cursor)].slice(
    0,
    LOTE_SIN_FOTOS_NUEVOS,
  );
  return { lote, cursor: llave(lote.at(-1)!) };
}

/**
 * C-VEHICULO-SIN-FOTOS: de los que tienen el vehículo sin fotos, los que de verdad no pueden trabajar.
 * `aptos` (cuando se mira a uno, o en una prueba) ya dice quién puede. Si no: los que ya están en la
 * lista por este motivo siguen (salen solos al subir la foto o al terminar un viaje), y a los nuevos
 * se les pasa la regla única, `LOTE_SIN_FOTOS_NUEVOS` por vuelta, siguiendo donde quedó la anterior.
 */
export async function sinFotosQueNoPueden(
  db: D1Database,
  candidatos: SinFotos,
  o: {
    aptos?: readonly string[];
    /** La regla única de «puede trabajar» (se cambia solo en las pruebas). */
    veredictos?: typeof veredictosTrabajo;
  } = {},
): Promise<SinFotos> {
  if (!candidatos.length) return candidatos;
  if (o.aptos) return candidatos.filter((c) => !o.aptos!.includes(c.conductorId));
  const { results } = await db
    .prepare(
      "SELECT DISTINCT conductor_id AS id FROM cuentas_trabadas WHERE resuelta_en IS NULL AND motivo = 'vehiculo_sin_fotos' LIMIT 3000",
    )
    .all<{ id: string }>();
  const ya = new Set(results.map((f) => f.id));
  const porVer = candidatos.filter((c) => !ya.has(c.conductorId));
  // El cursor solo se lee y se escribe cuando no caben todos (lo normal es que quepan: cero escrituras).
  const guardado =
    porVer.length > LOTE_SIN_FOTOS_NUEVOS
      ? await db
          .prepare('SELECT valor FROM config WHERE clave = ?')
          .bind(CLAVE_CURSOR_SIN_FOTOS)
          .first<{ valor: string }>()
      : null;
  const { lote: nuevos, cursor } = loteSinFotosNuevos(porVer, guardado?.valor ?? '');
  const veredictos = await (o.veredictos ?? veredictosTrabajo)(
    db,
    nuevos.map((c) => c.conductorId),
  );
  if (cursor !== null)
    // Si no se pudo guardar, la próxima vuelta repite este lote: no tumba la revisión de las demás.
    await db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
      )
      .bind(CLAVE_CURSOR_SIN_FOTOS, cursor)
      .run()
      .catch((e: unknown) =>
        console.error('vehículo sin fotos: no se pudo guardar por dónde va el lote', e),
      );
  const entran = new Set(
    nuevos
      .filter((c) => !veredictos.get(c.conductorId)?.servicios.length)
      .map((c) => c.conductorId),
  );
  return candidatos.filter((c) => ya.has(c.conductorId) || entran.has(c.conductorId));
}

/**
 * C-CUENTAS-TRABADAS (8 dic 2026, emergencia de Richard con Fabián, conductor de Carro en Guayana) —
 * todos los países.
 *
 * Lo que pasó: el superadmin decía «Puede trabajar» y su cuenta estaba completa, pero entre la 1 y las
 * 5 de la tarde estuvo «conectado» mandando su ubicación y siete ofertas seguidas vencieron sin que
 * las viera (la app no sonaba). El reparto lo seguía tratando como disponible y los pasajeros
 * esperaban 30 segundos por él cada vez. Nadie lo veía: Divoox se enteraba cuando el conductor
 * reclamaba. Ese día había 23 conductores aprobados sin ningún celular registrado para recibir avisos.
 *
 * Dos partes, las dos para todos:
 *
 * 1. C-OFERTAS-SIN-RESPUESTA (como Uber: «si no respondes varias solicitudes seguidas, te
 *    desconectamos»). Con 3 ofertas seguidas vencidas sin respuesta, el sistema lo pasa a
 *    desconectado y le avisa por qué. Así deja de tragarse ofertas y él sabe qué revisar.
 *
 * 2. La lista «Cuentas trabadas»: los conductores que pueden trabajar según la regla única
 *    (`quienesPuedenTrabajar`) y que en la práctica no trabajan, cada uno con el motivo exacto, desde
 *    cuándo y la acción que lo arregla. Más cualquier conductor con un viaje a medias de horas. La
 *    calcula el reloj una vez por hora y escribe solo lo que cambió; el panel la lee.
 */

export {
  DIAS_SIN_CONECTARSE,
  HORAS_VIAJE_TRABADO,
  MOTIVOS_TRABADA,
  type MotivoTrabada,
} from '@tumbite/compartido';

export type Trabada = {
  conductorId: string;
  motivo: MotivoTrabada;
  zonaId: string | null;
  desde: string;
  /** El viaje (operación) a medias, para `viaje_trabado`. */
  referencia?: string | null;
};

// ───────────────────────── 2. La lista ─────────────────────────

type FilaApto = {
  id: string;
  zona: string | null;
  ubicacion_en: string | null;
  aprobado_en: string | null;
  avisos: number;
  ultimo_aparato: string | null;
  desconectado_sin_respuesta: string | null;
  respondio_despues: number;
};

/**
 * Lo que hoy deja trabado a cada conductor. Solo lee. `aptos` = los que pueden trabajar según la regla
 * única (se pasa en las pruebas; si no, se calcula).
 */
export async function detectarTrabadas(
  db: D1Database,
  aptosDados?: readonly string[],
  ahora: Date = new Date(),
  /** Mirar el vehículo sin fotos de UN conductor (el botón «Volver a revisar»). */
  soloConductor?: string,
): Promise<Trabada[]> {
  // C-RELOJ-LIVIANO (15 dic 2026, base saturada): la regla única de «puede trabajar» es lo caro (unas
  // 300 filas por conductor en producción, 137.000 por vuelta con 458 aprobados). Primero se miran los
  // datos baratos de TODOS los aprobados (por índice) y la regla se pide solo para los que tienen algún
  // motivo; el resultado es el mismo: la lista es «puede trabajar» Y «tiene motivo».
  const aptos = aptosDados ?? (await aprobadosConductores(db));
  const salida: Trabada[] = [];
  // C-TRABADAS-AUTO: la racha se cuenta con el umbral del panel.
  const umbral = (await leerAjustesTrabadas(db)).ofertasSeguidas;
  // Un viaje a medias de horas: cualquier conductor (aunque hoy no «pueda trabajar»).
  const { results: viajes } = await db
    .prepare(
      `SELECT o.conductor_id AS id, o.id AS ref, o.zona_id AS zona, MIN(o.actualizado_en) AS desde
         FROM operaciones o JOIN usuarios u ON u.id = o.conductor_id AND u.es_prueba = 0
        WHERE o.estado_general IN ('asignada', 'en_curso') AND o.conductor_id IS NOT NULL
          -- C-ESPERA-CON-TOPE: o con «Llegué» marcado y el viaje sin empezar desde hace media hora.
          AND (o.actualizado_en < datetime('now', ?)
               OR EXISTS (SELECT 1 FROM viajes v WHERE v.operacion_id = o.id
                           AND v.estado = 'conductor_llego' AND v.llego_en < datetime('now', ?)))
        GROUP BY o.conductor_id LIMIT 200`,
    )
    .bind(`-${HORAS_VIAJE_TRABADO} hours`, `-${MINUTOS_ESPERA_TRABADA} minutes`)
    .all<{ id: string; ref: string; zona: string | null; desde: string }>();
  for (const v of viajes)
    salida.push({
      conductorId: v.id,
      motivo: 'viaje_trabado',
      zonaId: v.zona,
      desde: v.desde,
      referencia: v.ref,
    });
  // C-VEHICULO-SIN-FOTOS: guardó su vehículo hace más de un día y no subió la foto del frente. No
  // «puede trabajar» (por eso no sale de la regla única): tiene su consulta propia. Con `aptosDados`
  // (un solo conductor, o una prueba) se mira solo a esos.
  // Quien SÍ puede trabajar no recibe este motivo (se le quitarían sus avisos de siempre): al que ya
  // está en la lista por esto no se le repite la regla cara aquí (se le repasa abajo, en su tanda); al nuevo sí, con tope por vuelta y siguiendo donde
  // quedó la anterior (los que no caben entran en las vueltas siguientes).
  const sinFotos = await sinFotosQueNoPueden(
    db,
    await trabadosPorVehiculoSinFotos(db, soloConductor),
    { aptos: aptosDados },
  );
  for (const v of sinFotos)
    salida.push({
      conductorId: v.conductorId,
      motivo: 'vehiculo_sin_fotos',
      zonaId: v.zonaId,
      desde: v.desde,
    });
  for (let i = 0; i < aptos.length; i += 100) {
    const lote = aptos.slice(i, i + 100);
    const { results } = await db
      .prepare(
        `WITH ap AS MATERIALIZED (SELECT value AS id FROM json_each(?1))
         SELECT ap.id, COALESCE(d.zona_id, u.zona_id) AS zona, d.ubicacion_en,
           COALESCE(k.revisado_en, k.enviado_en, u.creado_en) AS aprobado_en,
           (SELECT COUNT(*) FROM dispositivos x WHERE x.usuario_id = ap.id AND x.activo = 1
               AND (x.app IS NULL OR x.app = 'repartidor')) AS avisos,
           (SELECT MAX(x.visto_en) FROM dispositivos x WHERE x.usuario_id = ap.id
               AND (x.app IS NULL OR x.app = 'repartidor')) AS ultimo_aparato,
           (SELECT MAX(x.en) FROM conductor_desconexiones x WHERE x.conductor_id = ap.id
               AND x.motivo = 'ofertas_sin_respuesta' AND x.en > datetime('now', '-7 days')) AS desconectado_sin_respuesta,
           EXISTS (SELECT 1 FROM ofertas_operacion f WHERE f.conductor_id = ap.id
               AND f.estado IN ('aceptada', 'rechazada')
               AND f.respondida_en > COALESCE((SELECT MAX(x.en) FROM conductor_desconexiones x
                    WHERE x.conductor_id = ap.id AND x.motivo = 'ofertas_sin_respuesta'), '')) AS respondio_despues
           FROM ap JOIN usuarios u ON u.id = ap.id AND u.es_prueba = 0
           LEFT JOIN repartidores d ON d.usuario_id = ap.id
           LEFT JOIN kyc k ON k.usuario_id = ap.id`,
      )
      .bind(JSON.stringify(lote))
      .all<FilaApto>();
    // C-EQUIPO-SIN-N-MAS-1: la racha de todos a la vez, en una sola tanda (antes, una lectura por persona,
    // una detrás de otra).
    const juntas = agrupador(db);
    const rachas = await Promise.all(results.map((f) => rachaSinRespuesta(juntas, f.id, umbral)));
    for (const [i, f] of results.entries()) {
      const base = { conductorId: f.id, zonaId: f.zona };
      // Lo desconectamos por no responder y todavía no respondió ninguna oferta después: sigue ahí.
      const racha = rachas.at(i);
      if (racha) salida.push({ ...base, motivo: 'ofertas_sin_respuesta', desde: racha.desde });
      else if (f.desconectado_sin_respuesta && !Number(f.respondio_despues))
        salida.push({
          ...base,
          motivo: 'ofertas_sin_respuesta',
          desde: f.desconectado_sin_respuesta,
        });
      if (!Number(f.avisos))
        salida.push({
          ...base,
          motivo: 'sin_avisos',
          desde: f.ultimo_aparato ?? f.aprobado_en ?? '',
        });
      if (!f.ubicacion_en)
        salida.push({ ...base, motivo: 'nunca_conectado', desde: f.aprobado_en ?? '' });
      else if (
        Date.parse(`${f.ubicacion_en.replace(' ', 'T')}Z`) <
        Date.now() - DIAS_SIN_CONECTARSE * 86_400_000
      )
        salida.push({ ...base, motivo: 'sin_conectarse', desde: f.ubicacion_en });
    }
  }
  if (aptosDados) return salida;
  // C-TRABADAS-FOTO-Y-OTRO: quién tiene hoy el vehículo sin la foto (nadie de estos se da por «puede
  // trabajar» sin preguntarlo).
  const conFoto = new Set(sinFotos.map((v) => v.conductorId));
  // Solo los que tienen algún motivo pasan por la regla única (el viaje trabado no la necesita).
  const conMotivo = [
    ...new Set(salida.filter((t) => !sinRegla(t.motivo)).map((t) => t.conductorId)),
  ];
  // C-TRABADAS-POR-TANDAS (16 dic 2026, base saturada): la regla cara (unas 430 filas por conductor)
  // se pedía cada hora para todos los que tienen motivo, aunque ya estuvieran en la lista: unas 44.000
  // filas por vuelta, y la de las 16:23 tardó 19,8 s en plena racha de «overloaded». Ahora: el que
  // no está en la lista abierta se revisa siempre (lo nuevo aparece en la hora); los ya listados se
  // repasan por tandas, una sexta parte cada hora (cada uno al menos cada seis horas), y mientras no
  // les toque siguen como estaban. Si pierde su motivo (datos baratos), sale de la lista en la hora.
  // C-TRABADAS-FOTO-Y-OTRO (26 dic 2026): «ya está en la lista» solo vale como «puede trabajar» si está
  // por un motivo que pasó por la regla. Quien está por la foto del vehículo es justo quien NO puede:
  // antes se daba por apto fuera de su tanda y ganaba «sin avisos» o «nunca se ha conectado» (54 casos
  // falsos en el número del menú). Ahora a los de la foto se les pregunta solo en su tanda, y mientras
  // tanto no ganan nada. Si ya puede trabajar, el motivo de la foto se cierra ahí mismo.
  const { results: listados } = await db
    .prepare(
      `SELECT conductor_id AS id, MAX(motivo NOT IN (SELECT value FROM json_each(?))) AS por_regla,
              MAX(motivo = 'vehiculo_sin_fotos') AS por_foto
         FROM cuentas_trabadas WHERE resuelta_en IS NULL GROUP BY conductor_id LIMIT 3000`,
    )
    .bind(JSON.stringify(MOTIVOS_TRABADA.filter(sinRegla)))
    .all<{ id: string; por_regla: number; por_foto: number }>();
  const porRegla = new Set(listados.filter((l) => Number(l.por_regla)).map((l) => l.id));
  const tanda = ahora.getUTCHours() % TANDAS_REGLA_TRABADAS;
  const leToca = (id: string) => tandaDeConductor(id) === tanda;
  const esperan = conMotivo.filter((id) => !conFoto.has(id) && porRegla.has(id) && !leToca(id));
  const sinEspera = new Set(esperan);
  // Los de la foto que ya estaban en la lista, en su tanda (los nuevos acaban de pasar por la regla) y
  // solo con la identidad aprobada: los demás no pueden ganar otro motivo, y preguntarlo es gasto.
  const aprobados = new Set(aptos);
  const fotoPorVer = listados
    .filter((l) => Number(l.por_foto) && conFoto.has(l.id) && aprobados.has(l.id) && leToca(l.id))
    .map((l) => l.id);
  const pueden = new Set([
    ...esperan,
    ...[
      ...(
        await veredictosTrabajo(db, [
          ...conMotivo.filter((id) => !conFoto.has(id) && !sinEspera.has(id)),
          ...fotoPorVer,
        ])
      ).entries(),
    ]
      .filter(([, v]) => v.servicios.length)
      .map(([id]) => id),
  ]);
  return salida.filter((t) =>
    t.motivo === 'vehiculo_sin_fotos'
      ? !pueden.has(t.conductorId)
      : sinRegla(t.motivo) || pueden.has(t.conductorId),
  );
}

/** C-TRABADAS-POR-TANDAS: en cuántas horas se repasa entera la regla de los ya listados. */
export const TANDAS_REGLA_TRABADAS = 6;

/** La tanda fija de cada conductor (por su id), de 0 a TANDAS_REGLA_TRABADAS - 1. */
export function tandaDeConductor(id: string): number {
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) % 1_000_003;
  return n % TANDAS_REGLA_TRABADAS;
}

/** Los conductores con la identidad aprobada (la misma base de `quienesPuedenTrabajar`). */
async function aprobadosConductores(db: D1Database): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT k.usuario_id AS id FROM kyc k JOIN usuarios u ON u.id = k.usuario_id
        WHERE k.estado = 'aprobado' AND u.rol = 'repartidor'`,
    )
    .all<{ id: string }>();
  return results.map((r) => r.id);
}

const dia = (d = new Date()) => d.toISOString().slice(0, 10);

/**
 * El canario de cada hora: guarda la lista (abre lo nuevo, cierra lo resuelto: solo escribe lo que
 * cambió) y avisa de lo nuevo al equipo por correo y al Gerente de Zona en su app. Una alerta por
 * conductor y día.
 */
export async function revisarCuentasTrabadas(
  env: Env | undefined,
  db: D1Database,
  detectadas?: Trabada[],
): Promise<{ abiertas: number; nuevas: number; resueltas: number; alertados: number }> {
  const ahora = detectadas ?? (await detectarTrabadas(db));
  const { results: abiertas } = await db
    .prepare(
      'SELECT id, conductor_id, motivo FROM cuentas_trabadas WHERE resuelta_en IS NULL LIMIT 2000',
    )
    .all<{ id: string; conductor_id: string; motivo: string }>();
  const llave = (c: string, m: string) => `${c}|${m}`;
  const hoy = new Set(ahora.map((t) => llave(t.conductorId, t.motivo)));
  const antes = new Map(abiertas.map((a) => [llave(a.conductor_id, a.motivo), a.id]));
  const resueltas = [...antes.entries()].filter(([k]) => !hoy.has(k)).map(([, id]) => id);
  for (let i = 0; i < resueltas.length; i += 50) {
    const lote = resueltas.slice(i, i + 50);
    await db
      .prepare(
        `UPDATE cuentas_trabadas SET resuelta_en = datetime('now')
          WHERE resuelta_en IS NULL AND id IN (SELECT value FROM json_each(?))`,
      )
      .bind(JSON.stringify(lote))
      .run();
  }
  const nuevas = ahora.filter((t) => !antes.has(llave(t.conductorId, t.motivo)));
  for (const t of nuevas)
    await db
      .prepare(
        `INSERT OR IGNORE INTO cuentas_trabadas (id, conductor_id, motivo, zona_id, desde, referencia)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        nuevoId(),
        t.conductorId,
        t.motivo,
        t.zonaId,
        t.desde || new Date().toISOString().slice(0, 19).replace('T', ' '),
        t.referencia ?? null,
      )
      .run();
  // Una alerta por conductor y día, solo por lo NUEVO. C-VEHICULO-SIN-FOTOS: quien todavía no puede
  // trabajar no dispara la alerta (son decenas a la vez y ya tienen su lista en el panel).
  const porAlertar: Trabada[] = [];
  const alertables = nuevas.filter((t) => !MOTIVOS_TRABADA_SIN_PODER_TRABAJAR.includes(t.motivo));
  for (const id of new Set(alertables.map((t) => t.conductorId))) {
    const r = await db
      .prepare('INSERT OR IGNORE INTO cuentas_trabadas_alertas (conductor_id, dia) VALUES (?, ?)')
      .bind(id, dia())
      .run();
    if (Number(r.meta?.changes ?? 0))
      porAlertar.push(...alertables.filter((t) => t.conductorId === id));
  }
  if (env && porAlertar.length) await alertar(env, db, porAlertar);
  return {
    abiertas: ahora.length,
    nuevas: nuevas.length,
    resueltas: resueltas.length,
    alertados: new Set(porAlertar.map((t) => t.conductorId)).size,
  };
}

export const MOTIVO_EN_PALABRAS = MOTIVO_TRABADA;

async function alertar(env: Env, db: D1Database, lista: Trabada[]) {
  const ids = [...new Set(lista.map((t) => t.conductorId))];
  const { results: gente } = await db
    .prepare(
      `SELECT u.id, u.nombre, COALESCE(z.nombre, '') AS zona FROM usuarios u
         LEFT JOIN repartidores d ON d.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = COALESCE(d.zona_id, u.zona_id)
        WHERE u.id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(ids))
    .all<{ id: string; nombre: string; zona: string }>();
  const de = new Map(gente.map((g) => [g.id, g]));
  const lineas = ids.map((id) => {
    const g = de.get(id);
    const motivos = lista
      .filter((t) => t.conductorId === id)
      .map((t) => MOTIVO_EN_PALABRAS[t.motivo].es)
      .join('; ');
    return `- ${g?.nombre ?? id} (${g?.zona || 'sin ciudad'}): ${motivos}.`;
  });
  const asunto = `Cuentas trabadas: ${ids.length} conductor${ids.length === 1 ? '' : 'es'} nuevo${ids.length === 1 ? '' : 's'}`;
  const texto = `${lineas.join('\n')}\n\nLa lista completa, con la acción que arregla cada caso, está en el panel: Operación → Cuentas trabadas.`;
  for (const para of await correosEquipo(env, 'verificaciones').catch(() => []))
    await enviarCorreo(env, { de: 'avisos', para, asunto, texto, prioridad: 'momento' }).catch(
      (e: unknown) => console.error('cuentas trabadas: correo al equipo', e),
    );
  // El Gerente de Zona de cada ciudad, en su app: cuántos de su zona quedaron trabados.
  const porZona = new Map<string, number>();
  for (const t of lista.filter((x) => x.zonaId))
    porZona.set(t.zonaId as string, (porZona.get(t.zonaId as string) ?? 0) + 1);
  for (const [zona] of porZona) {
    const n = new Set(lista.filter((t) => t.zonaId === zona).map((t) => t.conductorId)).size;
    const { results: gerentes } = await db
      .prepare('SELECT usuario_id FROM gerentes_zona WHERE zona_id = ? AND fin_en IS NULL')
      .bind(zona)
      .all<{ usuario_id: string }>();
    for (const g of gerentes)
      await notificar(env, db, { id: g.usuario_id, app: 'repartidor' }, (i) => ({
        titulo: i === 'en' ? 'Drivers who can’t work' : 'Conductores que no pueden trabajar',
        cuerpo:
          i === 'en'
            ? `${n} driver${n === 1 ? '' : 's'} on your team can’t work right now. See who and why in your panel.`
            : `${n} conductor${n === 1 ? '' : 'es'} de tu equipo no puede${n === 1 ? '' : 'n'} trabajar ahora. Mira quién y por qué en tu panel.`,
        datos: { tipo: 'cuentas_trabadas' },
      })).catch((e: unknown) => console.error('cuentas trabadas: aviso al Gerente', String(e)));
  }
}

// ───────────────────────── 3. Lectura para los paneles ─────────────────────────

export type CuentaTrabada = {
  conductorId: string;
  nombre: string;
  codigo: string | null;
  zonaId: string | null;
  zona: string;
  conectado: boolean;
  motivos: { motivo: MotivoTrabada; desde: string; referencia: string | null }[];
  /** El primero de sus motivos (el más viejo). */
  desde: string;
  /** C-TRABADAS-AUTO: en qué va su caso (avisado, en espera, necesita a una persona). */
  caso: CasoTrabada;
};

/** La lista abierta (solo lee). `zonas` limita a esas ciudades (el Gerente de Zona). */
export async function listarCuentasTrabadas(
  db: D1Database,
  filtro: { zonas?: readonly string[]; sql?: string; valores?: unknown[] } = {},
): Promise<CuentaTrabada[]> {
  const porZona = filtro.zonas ? ' AND t.zona_id IN (SELECT value FROM json_each(?))' : '';
  const { results } = await db
    .prepare(
      `SELECT t.conductor_id, t.motivo, t.desde, t.referencia, t.zona_id,
              u.nombre, d.codigo, COALESCE(d.conectado, 0) AS conectado, COALESCE(z.nombre, '') AS zona,
              s.estado AS caso_estado, s.avisos AS caso_avisos, s.via AS caso_via, s.porque AS caso_porque,
              s.ultimo_aviso_en AS caso_ultimo
         FROM cuentas_trabadas t JOIN usuarios u ON u.id = t.conductor_id
         LEFT JOIN repartidores d ON d.usuario_id = t.conductor_id
         LEFT JOIN zonas z ON z.id = t.zona_id
         LEFT JOIN trabadas_seguimiento s ON s.conductor_id = t.conductor_id AND s.cerrado_en IS NULL
        WHERE t.resuelta_en IS NULL${porZona}${filtro.sql ?? ''}
        ORDER BY t.desde LIMIT 1000`,
    )
    .bind(...(filtro.zonas ? [JSON.stringify(filtro.zonas)] : []), ...(filtro.valores ?? []))
    .all<{
      conductor_id: string;
      motivo: MotivoTrabada;
      desde: string;
      referencia: string | null;
      zona_id: string | null;
      nombre: string;
      codigo: string | null;
      conectado: number;
      zona: string;
      caso_estado: CasoTrabada['estado'] | null;
      caso_avisos: number | null;
      caso_via: CasoTrabada['via'];
      caso_porque: CasoTrabada['porque'];
      caso_ultimo: string | null;
    }>();
  const por = new Map<string, CuentaTrabada>();
  for (const r of results) {
    const c =
      por.get(r.conductor_id) ??
      ({
        conductorId: r.conductor_id,
        nombre: r.nombre,
        codigo: r.codigo,
        zonaId: r.zona_id,
        zona: r.zona,
        conectado: Boolean(r.conectado),
        motivos: [],
        desde: r.desde,
        caso: r.caso_estado
          ? {
              estado: r.caso_estado,
              avisos: Number(r.caso_avisos ?? 0),
              via: r.caso_via,
              porque: r.caso_porque,
              ultimoAvisoEn: r.caso_ultimo,
            }
          : CASO_EN_FILA,
      } satisfies CuentaTrabada);
    c.motivos.push({ motivo: r.motivo, desde: r.desde, referencia: r.referencia });
    if (r.desde < c.desde) c.desde = r.desde;
    por.set(r.conductor_id, c);
  }
  const rango = (m: MotivoTrabada) => MOTIVOS_TRABADA.indexOf(m);
  return [...por.values()]
    .map((c) => ({ ...c, motivos: c.motivos.sort((a, b) => rango(a.motivo) - rango(b.motivo)) }))
    .sort(
      (a, b) =>
        // C-TRABADAS-AUTO: lo que necesita a una persona, arriba (es lo único que el equipo mira).
        Number(b.caso.estado === 'necesita_persona') -
          Number(a.caso.estado === 'necesita_persona') ||
        rango(a.motivos[0]?.motivo ?? 'sin_conectarse') -
          rango(b.motivos[0]?.motivo ?? 'sin_conectarse') ||
        a.desde.localeCompare(b.desde),
    );
}

/** El número del menú (C-TRABADAS-AUTO): SOLO los que necesitan a una persona (una lectura de conteo). */
export async function contarCuentasTrabadas(
  db: D1Database,
  filtro: { sql?: string; valores?: unknown[] } = {},
): Promise<number> {
  const f = await db
    .prepare(
      `SELECT COUNT(DISTINCT t.conductor_id) AS n FROM cuentas_trabadas t
        WHERE t.resuelta_en IS NULL AND ${SQL_TRABADA_NECESITA_PERSONA}${filtro.sql ?? ''}`,
    )
    .bind(...(filtro.valores ?? []))
    .first<{ n: number }>();
  return Number(f?.n ?? 0);
}

/**
 * Vuelve a mirar a UN conductor ahora (el botón «Volver a revisar» y después de cada acción): cierra
 * lo que ya no lo traba y abre lo que sí. Sin alertas (las da el canario de cada hora).
 */
export async function revisarConductor(
  db: D1Database,
  conductorId: string,
): Promise<MotivoTrabada[]> {
  const apto = (await veredictoTrabajo(db, conductorId)).servicios.length > 0;
  const hoy = (
    await detectarTrabadas(db, apto ? [conductorId] : [], new Date(), conductorId)
  ).filter((t) => t.conductorId === conductorId);
  const { results: abiertas } = await db
    .prepare(
      'SELECT id, motivo FROM cuentas_trabadas WHERE conductor_id = ? AND resuelta_en IS NULL',
    )
    .bind(conductorId)
    .all<{ id: string; motivo: string }>();
  const siguen = new Set(hoy.map((t) => t.motivo as string));
  for (const a of abiertas.filter((x) => !siguen.has(x.motivo)))
    await db
      .prepare(
        "UPDATE cuentas_trabadas SET resuelta_en = datetime('now') WHERE id = ? AND resuelta_en IS NULL",
      )
      .bind(a.id)
      .run();
  const habia = new Set(abiertas.map((a) => a.motivo));
  for (const t of hoy.filter((x) => !habia.has(x.motivo)))
    await db
      .prepare(
        `INSERT OR IGNORE INTO cuentas_trabadas (id, conductor_id, motivo, zona_id, desde, referencia)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        nuevoId(),
        t.conductorId,
        t.motivo,
        t.zonaId,
        t.desde || new Date().toISOString().slice(0, 19).replace('T', ' '),
        t.referencia ?? null,
      )
      .run();
  // C-TRABADAS-AUTO: si ya no lo traba nada, su caso se cierra ahora (sin esperar a la hora).
  await cerrarCasoSiDestrabado(db, conductorId);
  return hoy.map((t) => t.motivo);
}

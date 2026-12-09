import { correosEquipo } from './avisosEquipo';
import { nuevoId } from './cripto';
import { enviarCorreo } from './correo';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { quienesPuedenTrabajar, veredictoTrabajo } from './puedeTrabajar';
import {
  DIAS_SIN_CONECTARSE,
  HORAS_VIAJE_TRABADO,
  MOTIVOS_TRABADA,
  MOTIVO_TRABADA,
  type MotivoTrabada,
} from '@tumbite/compartido';
import { rachaSinRespuesta } from './ofertasSinRespuesta';

export { OFERTAS_SIN_RESPUESTA_SEGUIDAS, desconectarSinRespuesta } from './ofertasSinRespuesta';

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
): Promise<Trabada[]> {
  const aptos = aptosDados ?? (JSON.parse(await quienesPuedenTrabajar(db)) as string[]);
  const salida: Trabada[] = [];
  // Un viaje a medias de horas: cualquier conductor (aunque hoy no «pueda trabajar»).
  const { results: viajes } = await db
    .prepare(
      `SELECT o.conductor_id AS id, o.id AS ref, o.zona_id AS zona, MIN(o.actualizado_en) AS desde
         FROM operaciones o JOIN usuarios u ON u.id = o.conductor_id AND u.es_prueba = 0
        WHERE o.estado_general IN ('asignada', 'en_curso') AND o.conductor_id IS NOT NULL
          AND o.actualizado_en < datetime('now', ?)
        GROUP BY o.conductor_id LIMIT 200`,
    )
    .bind(`-${HORAS_VIAJE_TRABADO} hours`)
    .all<{ id: string; ref: string; zona: string | null; desde: string }>();
  for (const v of viajes)
    salida.push({
      conductorId: v.id,
      motivo: 'viaje_trabado',
      zonaId: v.zona,
      desde: v.desde,
      referencia: v.ref,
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
    for (const f of results) {
      const base = { conductorId: f.id, zonaId: f.zona };
      // Lo desconectamos por no responder y todavía no respondió ninguna oferta después: sigue ahí.
      const racha = await rachaSinRespuesta(db, f.id);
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
  return salida;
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
  // Una alerta por conductor y día, solo por lo NUEVO.
  const porAlertar: Trabada[] = [];
  for (const id of new Set(nuevas.map((t) => t.conductorId))) {
    const r = await db
      .prepare('INSERT OR IGNORE INTO cuentas_trabadas_alertas (conductor_id, dia) VALUES (?, ?)')
      .bind(id, dia())
      .run();
    if (Number(r.meta?.changes ?? 0))
      porAlertar.push(...nuevas.filter((t) => t.conductorId === id));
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
    await enviarCorreo(env, { de: 'avisos', para, asunto, texto }).catch((e: unknown) =>
      console.error('cuentas trabadas: correo al equipo', e),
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
  /** Solo para el Gerente de Zona (su WhatsApp con el mensaje listo): el celular, con su «+». */
  telefono?: string | null;
};

/**
 * La lista abierta (solo lee). `zonas` limita a esas ciudades (el Gerente de Zona) y, solo con ellas,
 * `conTelefono` suma el celular de cada uno: el Gerente le escribe desde su WhatsApp. El superadmin no
 * lo recibe aquí: lo pide aparte, con su permiso de datos personales.
 */
export async function listarCuentasTrabadas(
  db: D1Database,
  filtro: {
    zonas?: readonly string[];
    sql?: string;
    valores?: unknown[];
    conTelefono?: boolean;
  } = {},
): Promise<CuentaTrabada[]> {
  // Sin zonas no hay lista de Gerente: nunca una lista vacía de filtro que deje ver todo.
  if (filtro.zonas && filtro.zonas.length === 0) return [];
  const conTelefono = Boolean(filtro.conTelefono && filtro.zonas);
  const porZona = filtro.zonas ? ' AND t.zona_id IN (SELECT value FROM json_each(?))' : '';
  const { results } = await db
    .prepare(
      `SELECT t.conductor_id, t.motivo, t.desde, t.referencia, t.zona_id,
              u.nombre, d.codigo, COALESCE(d.conectado, 0) AS conectado, COALESCE(z.nombre, '') AS zona,
              u.telefono_canonico AS tel
         FROM cuentas_trabadas t JOIN usuarios u ON u.id = t.conductor_id
         LEFT JOIN repartidores d ON d.usuario_id = t.conductor_id
         LEFT JOIN zonas z ON z.id = t.zona_id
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
      tel: string | null;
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
        ...(conTelefono
          ? { telefono: (r.tel ?? '').replace(/\D/g, '').length >= 8 ? `+${r.tel}` : null }
          : {}),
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
        rango(a.motivos[0]?.motivo ?? 'sin_conectarse') -
          rango(b.motivos[0]?.motivo ?? 'sin_conectarse') || a.desde.localeCompare(b.desde),
    );
}

/** El número del menú: conductores con algo abierto (una lectura de conteo). */
export async function contarCuentasTrabadas(
  db: D1Database,
  filtro: { sql?: string; valores?: unknown[] } = {},
): Promise<number> {
  const f = await db
    .prepare(
      `SELECT COUNT(DISTINCT t.conductor_id) AS n FROM cuentas_trabadas t
        WHERE t.resuelta_en IS NULL${filtro.sql ?? ''}`,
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
  const hoy = (await detectarTrabadas(db, apto ? [conductorId] : [])).filter(
    (t) => t.conductorId === conductorId,
  );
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
  return hoy.map((t) => t.motivo);
}

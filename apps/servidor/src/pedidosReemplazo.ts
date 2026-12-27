import type { Env } from './env';
import { nuevoId } from './cripto';
import { notificar } from './notificaciones';
import { PREFIJO_CUENTA_GERENCIA } from './cuentaSistemaGerente';

/**
 * C-PEDIR-NO-QUITA-VERDE (30 nov 2026, EMERGENCIA de Victor VE-TUC-000008, orden de Richard por
 * Gerencia) — todos los países. «Pedir de nuevo» UNA foto o documento de un conductor NO le quita el
 * permiso de trabajar:
 * - queda un pedido de reemplazo con su plazo (7 días por defecto, configurable en `config`);
 * - mientras corre el plazo no lo bloquea nada;
 * - al vencer sin la foto nueva, el reloj pone un bloqueo (`conductor_bloqueos`, el mismo que lee el
 *   reparto) y se le avisa;
 * - si el equipo marca «bloquear hasta que lo mande» (por ejemplo, una cédula falsa), el bloqueo va
 *   en el momento;
 * - al subir lo pedido, el pedido se cierra y su bloqueo se levanta solo. La foto nueva entra sola a
 *   la revisión que ya estaba (el vehículo no vuelve a «enviar a revisión»).
 */
export const CLAVE_DIAS_REEMPLAZO = 'verificacion:reemplazo_dias';
export const DIAS_REEMPLAZO_DE_FABRICA = 7;
/** El robot del reloj: cuántos pedidos vencidos atiende por vuelta (cada uno, 3 escrituras y un aviso). */
export const LOTE_VENCIDOS = 25;
/** Quién figura como autor del bloqueo automático (el que pidió la foto). */
const MOTIVO_BLOQUEO = (clave: string) => `pedido_reemplazo:${clave}`;

/**
 * Qué cumple cada pedido: los pasos del asistente de fotos, los documentos del vehículo, las piezas de
 * la verificación de identidad (`selfie`) y los papeles del perfil (las dos licencias).
 * C-PEDIDO-SE-CIERRA: toda ruta por la que el conductor sube algo, o el equipo lo aprueba, pasa por
 * `cumplirPedidos` con el nombre de lo subido; aquí se decide qué pedido cierra.
 */
export const CUMPLE_PEDIDO: Readonly<Record<string, readonly string[]>> = {
  cedula: ['doc_frente', 'doc_reverso'],
  cara: ['cara', 'selfie'],
  licencia: ['licencia_frente', 'licencia_reverso', 'licencia_moto', 'licencia_conducir'],
  seguro: ['seguro'],
  foto_frente: ['foto_frente'],
  foto_placa: ['foto_placa'],
  foto_interior: ['foto_interior'],
  foto_equipo_frio: ['foto_equipo_frio'],
  permiso_sanitario: ['permiso_sanitario'],
  registro: ['registro'],
  vehiculo: ['foto_frente', 'foto_placa', 'vehiculo'],
};

/**
 * C-PEDIDO-SE-SUBE: lo que se sube desde la pantalla del vehículo. El seguro también: ahí se puede tomar
 * la foto o subir el archivo (la póliza suele ser un PDF o una imagen que mandó la aseguradora), y el
 * asistente de la cédula solo acepta la cámara y lo deja de último.
 */
const NO_ES_DE_VEHICULO: readonly string[] = ['cedula', 'cara', 'licencia'];
export const esPiezaDeVehiculo = (clave: string): boolean =>
  Object.hasOwn(CUMPLE_PEDIDO, clave) && !NO_ES_DE_VEHICULO.includes(clave);
/**
 * A dónde lleva tocar el aviso de lo pedido. `papeles` abre el asistente de la cédula, la cara y la
 * licencia; lo del vehículo lleva otro tipo: la app ya instalada se queda en el inicio, donde lo primero
 * es la tarjeta con su botón, y la nueva abre directo esa foto.
 */
export const datosDelPedido = (clave: string) => ({
  tipo: esPiezaDeVehiculo(clave) ? 'papeles_vehiculo' : 'papeles',
  documento: clave,
});

/**
 * C-PEDIDO-SE-CIERRA: quién NO cierra un pedido al aprobar. El robot de verificación y el motor
 * automático de identidad aprueban lo que ya había; lo que el equipo pidió de nuevo solo lo cierra
 * el conductor al subirlo o una PERSONA del equipo al aprobarlo.
 */
export const APRUEBAN_SIN_MIRAR: readonly string[] = ['robot-verificacion', 'motor'];
const SIN_MIRAR_SQL = APRUEBAN_SIN_MIRAR.map((x) => `'${x}'`).join(', ');

/**
 * C-ROBOT-NO-PAUSA (25 dic 2026, EMERGENCIA, orden de Richard por Gerencia: «no puede estar suspendida
 * solo porque una foto no le gustó a la IA») — todos los países. Lo que pide de nuevo el robot o el
 * motor automático NUNCA pausa a un conductor: ni al pedirlo ni al vencer el plazo. Queda como aviso
 * al conductor y como «Pedido de nuevo» a la vista del equipo. Solo pausa lo que pidió una PERSONA
 * (al vencer su plazo, o en el momento con «bloquear hasta que lo mande»).
 * Caso: VE-ELV-000177, camión de mudanza aprobado; la lectura automática dudó de la foto del cajón de
 * carga, el pedido venció y el conductor quedó sin recibir viajes en todos los servicios.
 */
export const pideSinMirar = (actorId: string | null | undefined): boolean =>
  APRUEBAN_SIN_MIRAR.includes(actorId ?? '');
/**
 * C-PEDIDO-LO-RESUELVE-EL-EQUIPO: la pausa inmediata que puso el equipo de Divoox («bloquear hasta que
 * lo mande», por algo grave) no la toca la cuenta de un Gerente, por ningún camino: ni quitándola, ni
 * aprobando, ni volviendo a pedir sin bloqueo.
 */
const esCuentaDeGerencia = (id: string | null | undefined): boolean =>
  (id ?? '').startsWith(PREFIJO_CUENTA_GERENCIA);
const RESERVADO_AL_EQUIPO_SQL = `(bloquear_ya = 1 AND COALESCE(creado_por, '') NOT LIKE '${PREFIJO_CUENTA_GERENCIA}%')`;
export const pausaReservadaAlEquipo = (
  p: { creadoPor: string; bloquearYa: boolean },
  actorId: string,
): boolean => esCuentaDeGerencia(actorId) && p.bloquearYa && !esCuentaDeGerencia(p.creadoPor);

/**
 * Cómo está lo de fondo de un pedido abierto: `revision` (hay algo esperando que el equipo decida),
 * `aprobado` (lo de antes sigue aprobado) u `otro` (rechazado o sin nada). De ahí salen los botones.
 */
const fondoEn = (estado: string) => `(CASE
  WHEN p.clave IN ('cedula', 'cara') THEN EXISTS (SELECT 1 FROM kyc k
        WHERE k.usuario_id = p.conductor_id AND k.estado = '${estado}')
  WHEN p.clave = 'licencia' THEN EXISTS (SELECT 1 FROM conductor_documentos c
        WHERE c.conductor_id = p.conductor_id AND c.estado = '${estado}'
          AND c.tipo IN ('licencia_moto', 'licencia_conducir'))
  WHEN p.clave = 'vehiculo' THEN EXISTS (SELECT 1 FROM vehiculos v
        WHERE v.conductor_id = p.conductor_id
          AND v.estado = '${estado === 'pendiente' ? 'en_revision' : estado}')
  ELSE EXISTS (SELECT 1 FROM vehiculos v CROSS JOIN vehiculo_documentos d ON d.vehiculo_id = v.id
        WHERE v.conductor_id = p.conductor_id AND v.estado NOT IN ('retirado', 'suspendido')
          AND d.tipo = p.clave AND d.estado = '${estado}')
  END)`;
const FONDO_SQL = `(CASE WHEN ${fondoEn('pendiente')} THEN 'revision'
  WHEN ${fondoEn('rechazado')} THEN 'otro'
  WHEN ${fondoEn('aprobado')} THEN 'aprobado' ELSE 'otro' END)`;
export type FondoPedido = 'revision' | 'aprobado' | 'otro';

/** Cuántas pausas del robot levanta el reloj en una vuelta (cada una, una escritura). */
export const LOTE_PAUSAS_ROBOT = 25;

/** Los pedidos que cumple subir este paso o este documento. */
export function pedidosQueCumple(subido: string): string[] {
  return Object.entries(CUMPLE_PEDIDO)
    .filter(([, pasos]) => pasos.includes(subido))
    .map(([clave]) => clave);
}

/** El plazo vigente en días (1 a 30; sin valor o inválido, 7). */
export async function diasReemplazo(db: D1Database): Promise<number> {
  const fila = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_DIAS_REEMPLAZO)
    .first<{ valor: string }>();
  const n = Number(fila?.valor);
  return Number.isInteger(n) && n >= 1 && n <= 30 ? n : DIAS_REEMPLAZO_DE_FABRICA;
}

export async function guardarDiasReemplazo(db: D1Database, dias: number) {
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(CLAVE_DIAS_REEMPLAZO, String(dias))
    .run();
}

/**
 * Abre (o renueva) el pedido de esa pieza. Si `bloquear`, el bloqueo va ya. Devuelve el vencimiento.
 * Un pedido abierto de la misma pieza se reemplaza por el nuevo (no se acumulan dos).
 */
export async function abrirPedido(
  db: D1Database,
  p: { conductorId: string; clave: string; motivo: string; bloquear: boolean; actorId: string },
): Promise<{ venceEn: string; dias: number; bloqueado: boolean }> {
  const dias = await diasReemplazo(db);
  const id = nuevoId();
  // C-ROBOT-NO-PAUSA: el robot no pausa a nadie aunque lo pida.
  const bloquear = p.bloquear && !pideSinMirar(p.actorId);
  const bloqueoId = bloquear ? nuevoId() : null;
  const venceEn = new Date(Date.now() + dias * 86_400_000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
  await db.batch([
    // El pedido anterior de la misma pieza se cierra (y su bloqueo se levanta): manda el nuevo.
    db
      .prepare(
        `UPDATE conductor_bloqueos SET levantado_en = datetime('now'), levantado_por = ?
          WHERE levantado_en IS NULL AND id IN (SELECT bloqueo_id FROM pedidos_reemplazo
            WHERE conductor_id = ? AND clave = ? AND resuelto_en IS NULL AND bloqueo_id IS NOT NULL)`,
      )
      .bind(p.actorId, p.conductorId, p.clave),
    db
      .prepare(
        "UPDATE pedidos_reemplazo SET resuelto_en = datetime('now') WHERE conductor_id = ? AND clave = ? AND resuelto_en IS NULL",
      )
      .bind(p.conductorId, p.clave),
    ...(bloqueoId
      ? [
          db
            .prepare(
              'INSERT INTO conductor_bloqueos (id, conductor_id, servicio_id, motivo, creado_por) VALUES (?, ?, NULL, ?, ?)',
            )
            .bind(bloqueoId, p.conductorId, MOTIVO_BLOQUEO(p.clave), p.actorId),
        ]
      : []),
    db
      .prepare(
        `INSERT INTO pedidos_reemplazo (id, conductor_id, clave, motivo, vence_en, bloquear_ya, bloqueo_id, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, p.conductorId, p.clave, p.motivo, venceEn, bloquear ? 1 : 0, bloqueoId, p.actorId),
  ]);
  return { venceEn, dias, bloqueado: bloquear };
}

/**
 * El conductor subió un paso o un documento: se cierran los pedidos que cumple y se levantan sus
 * bloqueos. Devuelve cuántos cerró. Barato si no tiene pedidos abiertos (una lectura por índice).
 */
export async function cumplirPedidos(
  db: D1Database,
  conductorId: string,
  subido: string,
  por?: string,
  /** C-REPETIR-CON-PEDIDO: solo estos pedidos (los que ya estaban abiertos cuando llegó la foto). */
  solo?: readonly string[],
): Promise<number> {
  const claves = pedidosQueCumple(subido);
  if (!claves.length || solo?.length === 0) return 0;
  const marcas = claves.map(() => '?').join(',');
  // La aprobación de un Gerente no cierra el pedido con pausa inmediata que puso el equipo de Divoox.
  const reservado = esCuentaDeGerencia(por) ? `AND NOT ${RESERVADO_AL_EQUIPO_SQL}` : '';
  const abiertos = await db
    .prepare(
      `SELECT id, bloqueo_id, clave FROM pedidos_reemplazo
        WHERE conductor_id = ? AND resuelto_en IS NULL AND clave IN (${marcas}) ${reservado}`,
    )
    .bind(conductorId, ...claves)
    .all<{ id: string; bloqueo_id: string | null; clave: string }>();
  const results = abiertos.results.filter((r) => !solo || solo.includes(r.id));
  if (!results.length) return 0;
  // Si lo cerró una aprobación, la foto del asistente marcada «repetir» vuelve a valer.
  if (por)
    await restaurarFotosPedidas(
      db,
      conductorId,
      results.map((r) => r.clave),
    );
  await db.batch(results.flatMap((r) => cierre(db, r)));
  return results.length;
}

/**
 * C-REPETIR-CON-PEDIDO (27 dic 2026) — todos los países. Los pedidos abiertos que cumple lo que acaba de
 * llegar. Se leen ANTES de que la revisión automática mire la foto: si ella la pide otra vez, ese pedido
 * nuevo no lo cierra la misma subida que lo causó.
 */
export async function pedidosPorCumplir(
  db: D1Database,
  conductorId: string,
  subido: string,
): Promise<string[]> {
  const claves = pedidosQueCumple(subido);
  if (!claves.length) return [];
  const { results } = await db
    .prepare(
      `SELECT id FROM pedidos_reemplazo
        WHERE conductor_id = ? AND resuelto_en IS NULL AND clave IN (${claves.map(() => '?').join(',')})`,
    )
    .bind(conductorId, ...claves)
    .all<{ id: string }>();
  return results.map((r) => r.id);
}

/** Los pasos del asistente que se marcan «repetir» al pedir de nuevo cada documento. */
export const PASOS_DE_PEDIDO: Readonly<Record<string, readonly string[]>> = {
  cedula: ['doc_frente', 'doc_reverso'],
  cara: ['cara'],
  licencia: ['licencia_frente', 'licencia_reverso'],
  seguro: ['seguro'],
};

/**
 * Cuando una persona da por bueno lo pedido (con «Aprobar» o con «Aprobar esta foto»), la foto del
 * asistente que se había marcado «repetir» vuelve a «vigente», si no llegó otra en su lugar. Sin esto
 * la tarjeta seguía «pedido» y Driver seguía pidiendo repetirla. Solo escribe si hay alguna.
 */
export async function restaurarFotosPedidas(
  db: D1Database,
  conductorId: string,
  claves: readonly string[],
): Promise<void> {
  const porClave = new Map(Object.entries(PASOS_DE_PEDIDO));
  const pasos = [...new Set(claves.flatMap((c) => porClave.get(c) ?? []))];
  if (!pasos.length) return;
  const marcas = pasos.map(() => '?').join(',');
  const hay = await db
    .prepare(
      `SELECT 1 AS x FROM verificacion_fotos WHERE conductor_id = ? AND estado = 'repetir'
        AND paso IN (${marcas}) LIMIT 1`,
    )
    .bind(conductorId, ...pasos)
    .first();
  if (!hay) return;
  await db
    .prepare(
      `UPDATE verificacion_fotos SET estado = 'vigente', motivo = '' WHERE conductor_id = ?
        AND estado = 'repetir' AND paso IN (${marcas})
        AND NOT EXISTS (SELECT 1 FROM verificacion_fotos g
                         WHERE g.conductor_id = verificacion_fotos.conductor_id
                           AND g.paso = verificacion_fotos.paso AND g.estado = 'vigente')`,
    )
    .bind(conductorId, ...pasos)
    .run();
}

/**
 * Alguien aprobó un documento: cierra lo pedido de nuevo solo si quien aprobó es una persona. Una
 * aprobación del robot o del motor no cierra nada (nadie miró lo que el equipo pidió).
 */
export async function cumplirPorAprobacion(
  db: D1Database,
  conductorId: string,
  aprobado: string,
  por: string,
): Promise<number> {
  if (APRUEBAN_SIN_MIRAR.includes(por)) return 0;
  return cumplirPedidos(db, conductorId, aprobado, por);
}

/** Queda escrito quién dio por buena la foto vigente de esos pasos. */
export const anotarMirada = (
  db: D1Database,
  conductorId: string,
  pasos: readonly string[],
  por: string,
) =>
  db
    .prepare(
      `UPDATE verificacion_fotos SET decision = 'aprobado', decidido_por = ?, decidido_en = datetime('now')
        WHERE conductor_id = ? AND estado = 'vigente' AND paso IN (${pasos.map(() => '?').join(',')})`,
    )
    .bind(por, conductorId, ...pasos);

/**
 * C-PEDIDO-LO-RESUELVE-EL-EQUIPO: una PERSONA mira la foto que ya está y la da por buena. Cierra el
 * pedido abierto de esa clave y levanta su pausa. Devuelve si había pedido. Nunca para el robot.
 */
export async function aprobarLoPedido(
  db: D1Database,
  conductorId: string,
  clave: string,
  por: string,
): Promise<boolean> {
  if (pideSinMirar(por)) return false;
  const r = await db
    .prepare(
      'SELECT id, bloqueo_id FROM pedidos_reemplazo WHERE conductor_id = ? AND clave = ? AND resuelto_en IS NULL',
    )
    .bind(conductorId, clave)
    .first<{ id: string; bloqueo_id: string | null }>();
  if (!r) return false;
  await restaurarFotosPedidas(db, conductorId, [clave]);
  const pasos = new Map(Object.entries(PASOS_DE_PEDIDO)).get(clave) ?? [];
  await db.batch([
    // C-PEDIDO-SE-SUBE: una persona la miró; no vuelve a la cola como «llegó y nadie la vio».
    ...(pasos.length ? [anotarMirada(db, conductorId, pasos, por)] : []),
    db
      .prepare(
        "UPDATE pedidos_reemplazo SET resuelto_en = datetime('now') WHERE id = ? AND resuelto_en IS NULL",
      )
      .bind(r.id),
    ...(r.bloqueo_id
      ? [
          db
            .prepare(
              "UPDATE conductor_bloqueos SET levantado_en = datetime('now'), levantado_por = ? WHERE id = ? AND levantado_en IS NULL",
            )
            .bind(por, r.bloqueo_id),
        ]
      : []),
  ]);
  return true;
}

/**
 * C-PEDIDO-LO-RESUELVE-EL-EQUIPO: una persona quita la pausa de un pedido y lo deja abierto (el
 * conductor todavía tiene que mandarlo, pero vuelve a trabajar). El pedido no vuelve a pausar solo:
 * conserva su `bloqueo_id`, y el reloj solo pausa los que nunca tuvieron uno. Devuelve si había pausa.
 */
export async function quitarPausaDelPedido(
  db: D1Database,
  conductorId: string,
  clave: string,
  por: string,
): Promise<boolean> {
  const r = await db
    .prepare(
      `SELECT b.id FROM pedidos_reemplazo p
         JOIN conductor_bloqueos b ON b.id = p.bloqueo_id AND b.levantado_en IS NULL
        WHERE p.conductor_id = ? AND p.clave = ? AND p.resuelto_en IS NULL`,
    )
    .bind(conductorId, clave)
    .first<{ id: string }>();
  if (!r) return false;
  await db
    .prepare(
      "UPDATE conductor_bloqueos SET levantado_en = datetime('now'), levantado_por = ? WHERE id = ? AND levantado_en IS NULL",
    )
    .bind(por, r.id)
    .run();
  return true;
}

/** Las escrituras que cierran un pedido y levantan su pausa, si la tenía. */
function cierre(db: D1Database, r: { id: string; bloqueo_id: string | null }) {
  return [
    db
      .prepare(
        "UPDATE pedidos_reemplazo SET resuelto_en = datetime('now') WHERE id = ? AND resuelto_en IS NULL",
      )
      .bind(r.id),
    ...(r.bloqueo_id
      ? [
          db
            .prepare(
              "UPDATE conductor_bloqueos SET levantado_en = datetime('now') WHERE id = ? AND levantado_en IS NULL",
            )
            .bind(r.bloqueo_id),
        ]
      : []),
  ];
}

/**
 * C-PEDIDO-SE-CIERRA: el pedido ya está cumplido aunque nadie lo cerró. Es más estricto que «subió
 * algo»: la pieza pedida llegó DESPUÉS del pedido (foto vigente del asistente, documento del vehículo
 * o licencia del perfil en revisión o aprobados), o el equipo aprobó la identidad después de pedirla.
 * Una aprobación solo cuenta si la hizo una persona (no el robot ni el motor automático).
 * Lo rechazado, lo que volvió a «repetir» y un envío de identidad sin decidir no cuentan. Tampoco la
 * foto vieja que el sistema copia o relee con fecha de hoy: solo la que el conductor subió por el
 * asistente (`verificacion/…`) y que no existía antes.
 */
/**
 * La aprobación que cuenta para dar un pedido por cumplido: la de una persona (no el robot ni el
 * motor), y nunca la de una cuenta de Gerente cuando el pedido es la pausa inmediata del equipo.
 */
const aproboQuienPuede = (col: string) =>
  `(COALESCE(${col}, '') NOT IN (${SIN_MIRAR_SQL})
    AND NOT (COALESCE(${col}, '') LIKE '${PREFIJO_CUENTA_GERENCIA}%' AND p.bloquear_ya = 1
             AND COALESCE(p.creado_por, '') NOT LIKE '${PREFIJO_CUENTA_GERENCIA}%'))`;
const PEDIDO_YA_CUMPLIDO = `(
  EXISTS (SELECT 1 FROM verificacion_fotos f WHERE f.conductor_id = p.conductor_id
           AND f.estado = 'vigente' AND f.creado_en > p.creado_en
           AND f.clave LIKE 'verificacion/%'
           AND NOT EXISTS (SELECT 1 FROM verificacion_fotos g WHERE g.conductor_id = f.conductor_id
                            AND g.clave = f.clave AND g.creado_en < f.creado_en)
           AND ((p.clave = 'cedula' AND f.paso IN ('doc_frente', 'doc_reverso'))
             OR (p.clave = 'cara' AND f.paso = 'cara')
             OR (p.clave = 'licencia' AND f.paso IN ('licencia_frente', 'licencia_reverso'))
             OR (p.clave = 'seguro' AND f.paso = 'seguro')))
  OR EXISTS (SELECT 1 FROM vehiculos v CROSS JOIN vehiculo_documentos d ON d.vehiculo_id = v.id
              WHERE v.conductor_id = p.conductor_id AND d.estado IN ('pendiente', 'aprobado')
                AND (d.tipo = p.clave OR (p.clave = 'vehiculo' AND d.tipo IN ('foto_frente', 'foto_placa')))
                AND (d.creado_en > p.creado_en OR (d.estado = 'aprobado' AND d.revisado_en > p.creado_en
                     AND ${aproboQuienPuede('d.revisado_por')})))
  OR (p.clave = 'licencia' AND EXISTS (SELECT 1 FROM conductor_documentos c
              WHERE c.conductor_id = p.conductor_id AND c.estado IN ('pendiente', 'aprobado')
                AND c.tipo IN ('licencia_moto', 'licencia_conducir')
                AND (c.creado_en > p.creado_en OR (c.estado = 'aprobado' AND c.revisado_en > p.creado_en
                     AND ${aproboQuienPuede('c.revisado_por')}))))
  OR (p.clave IN ('cedula', 'cara') AND EXISTS (SELECT 1 FROM kyc k
              WHERE k.usuario_id = p.conductor_id AND k.estado = 'aprobado'
                AND k.revisado_en > p.creado_en
                AND ${aproboQuienPuede('k.revisado_por')})))`;
/** Cuántos pedidos ya cumplidos cierra el reloj en una vuelta. */
export const LOTE_CUMPLIDOS = 50;

/**
 * La red de seguridad del reloj: cierra (y levanta la pausa de) los pedidos que ya están cumplidos y
 * que ninguna ruta cerró. Así nadie queda en pausa por un pedido que ya atendió, tampoco los de antes
 * de este arreglo. Solo escribe cuando encuentra alguno. Devuelve cuántas filas escribió.
 */
export async function cerrarPedidosCumplidos(db: D1Database): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.bloqueo_id FROM pedidos_reemplazo p
        WHERE p.resuelto_en IS NULL AND ${PEDIDO_YA_CUMPLIDO}
        ORDER BY p.creado_en LIMIT ${LOTE_CUMPLIDOS}`,
    )
    .all<{ id: string; bloqueo_id: string | null }>();
  if (!results.length) return 0;
  await db.batch(results.flatMap((r) => cierre(db, r)));
  return results.reduce((n, r) => n + (r.bloqueo_id ? 2 : 1), 0);
}

/** Los pedidos abiertos de un conductor (para la ficha del panel y la de Driver). */
export async function pedidosAbiertos(db: D1Database, conductorId: string) {
  const { results } = await db
    .prepare(
      `SELECT p.clave, p.motivo, p.vence_en, p.bloquear_ya, p.creado_por, ${FONDO_SQL} AS fondo,
              (b.id IS NOT NULL AND b.levantado_en IS NULL) AS bloquea
         FROM pedidos_reemplazo p LEFT JOIN conductor_bloqueos b ON b.id = p.bloqueo_id
        WHERE p.conductor_id = ? AND p.resuelto_en IS NULL ORDER BY p.vence_en`,
    )
    .bind(conductorId)
    .all<{
      clave: string;
      motivo: string;
      vence_en: string;
      bloquear_ya: number;
      creado_por: string | null;
      fondo: FondoPedido;
      bloquea: number;
    }>();
  return results.map((r) => ({
    clave: r.clave,
    motivo: r.motivo,
    venceEn: r.vence_en,
    bloquea: Number(r.bloquea) === 1,
    fondo: r.fondo,
    creadoPor: r.creado_por ?? '',
    bloquearYa: Number(r.bloquear_ya) === 1,
  }));
}

/**
 * C-ROBOT-NO-PAUSA: levanta las pausas que nacieron de un pedido del robot o del motor (las de antes
 * de este candado, o cualquiera que vuelva a aparecer). El pedido sigue abierto, a la vista del equipo
 * y del conductor; solo se va la pausa. Solo escribe cuando encuentra alguna, de a LOTE_PAUSAS_ROBOT.
 * Devuelve cuántas filas escribió.
 */
export async function levantarPausasDelRobot(db: D1Database): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT b.id, p.creado_por FROM pedidos_reemplazo p
         JOIN conductor_bloqueos b ON b.id = p.bloqueo_id AND b.levantado_en IS NULL
        WHERE p.resuelto_en IS NULL AND p.creado_por IN (${SIN_MIRAR_SQL})
        ORDER BY b.desde LIMIT ${LOTE_PAUSAS_ROBOT}`,
    )
    .all<{ id: string; creado_por: string }>();
  if (!results.length) return 0;
  await db.batch(
    results.map((r) =>
      db
        .prepare(
          "UPDATE conductor_bloqueos SET levantado_en = datetime('now'), levantado_por = ? WHERE id = ? AND levantado_en IS NULL",
        )
        .bind(r.creado_por, r.id),
    ),
  );
  return results.length;
}

/**
 * El reloj (cada hora): los pedidos vencidos sin reemplazo pasan a bloquear, con su aviso. De a
 * LOTE_VENCIDOS. Devuelve cuántas filas escribió.
 */
export async function vencerPedidos(env: Env, db: D1Database): Promise<number> {
  // C-PEDIDO-SE-CIERRA: primero se cierra lo ya cumplido; a ese no se le pausa por plazo vencido.
  const cerradas = await cerrarPedidosCumplidos(db);
  // C-ROBOT-NO-PAUSA: y se levanta toda pausa que venga de un pedido del robot.
  // C-PEDIDO-SE-SUBE (abajo, en la consulta): sin un vehículo que acepte documentos no hay dónde subirlo:
  // el plazo no lo pausa.
  const levantadas = await levantarPausasDelRobot(db);
  const { results } = await db
    .prepare(
      `SELECT id, conductor_id, clave, creado_por FROM pedidos_reemplazo
        WHERE resuelto_en IS NULL AND bloqueo_id IS NULL AND vence_en <= datetime('now')
          AND COALESCE(creado_por, '') NOT IN (${SIN_MIRAR_SQL})
          AND (clave IN ('cedula', 'cara', 'licencia') OR EXISTS (SELECT 1 FROM vehiculos v
               WHERE v.conductor_id = pedidos_reemplazo.conductor_id
                 AND v.estado NOT IN ('retirado', 'suspendido')))
        ORDER BY vence_en LIMIT ${LOTE_VENCIDOS}`,
    )
    .all<{ id: string; conductor_id: string; clave: string; creado_por: string | null }>();
  let escritas = cerradas + levantadas;
  for (const r of results) {
    const bloqueoId = nuevoId();
    await db.batch([
      db
        .prepare(
          `INSERT INTO conductor_bloqueos (id, conductor_id, servicio_id, motivo, creado_por)
           SELECT ?, ?, NULL, ?, COALESCE(?, (SELECT id FROM usuarios WHERE rol = 'admin' ORDER BY creado_en LIMIT 1))`,
        )
        .bind(bloqueoId, r.conductor_id, MOTIVO_BLOQUEO(r.clave), r.creado_por),
      db
        .prepare('UPDATE pedidos_reemplazo SET bloqueo_id = ? WHERE id = ? AND bloqueo_id IS NULL')
        .bind(bloqueoId, r.id),
    ]);
    escritas += 2;
    await notificar(env, db, { id: r.conductor_id, app: 'repartidor' }, (i) =>
      i === 'en'
        ? {
            titulo: 'You are paused until you send it',
            cuerpo:
              'The time to send what we asked for again is over. Send it in Divoox Driver and you can work again right away.',
            datos: datosDelPedido(r.clave),
          }
        : {
            titulo: 'Quedaste en pausa hasta que lo mandes',
            cuerpo:
              'Se cumplió el plazo para mandar lo que te pedimos de nuevo. Envíalo en Divoox Driver y vuelves a trabajar al momento.',
            datos: datosDelPedido(r.clave),
          },
    ).catch((e: unknown) => console.error('pedido de reemplazo vencido: aviso', String(e)));
  }
  return escritas;
}

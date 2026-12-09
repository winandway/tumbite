import { VERSION_TERMINOS } from '@tumbite/compartido';
import type { Env } from './env';
import { asignarCiudadElegida } from './ciudadConductor';
import { hashClave, nuevoId, nuevoToken } from './cripto';
import { TelefonoInvalido, telefonoParaGuardar } from './cuentaPais';
import { sentenciaTerminosPapel } from './cuentaUnica';
import { marcarGerenteOficial } from './equipoAutomatico';
import { guardarError } from './errores';
import { PREFIJO_ESPERA_PEDIDA } from './esperaPedida';
import { nombrarGerente } from './gerentesZona';
import { REGALOS_DE_FABRICA } from './regalosCiudadNueva';
import { DOMINIO_CORREO_ALTA } from './recuperarCodigo';
import { cuentaConCelular } from './rutas/altaEquipo';
import { telefonoE164 } from './sms';
import { ALTA_REPARTIDOR } from './zonaConductor';

/**
 * C-ZONA-VALENCIA (6 dic 2026, Richard por Gerencia) — todos los países, por zona. El PASO ÚNICO que
 * activa una zona abierta por guion el día que su Gerente de Zona tiene celular:
 *
 * 1. pone su contacto de pánico (`zonas.responsable_nombre` y `responsable_telefono`): desde ese momento
 *    la zona recibe conductores (C-ZONA-SIN-PANICO-SIN-CONDUCTORES);
 * 2. busca la cuenta de ese celular o, si no existe, la crea (conductor, sin clave conocida: entra con
 *    el código que le llega al celular, como las altas del equipo);
 * 3. lo nombra Gerente de Zona (su equipo, su código y su fila, con `nombrarGerente`) y lo marca como el
 *    Gerente OFICIAL de la zona (`gerente_oficial:<zona>`): todo conductor de la zona sin código entra a
 *    su equipo, también los que estaban esperando su ciudad;
 * 4. enciende los cupos de regalo de campaña de la zona (C-CUPOS-REGALO-ZONA) y el regalo de bienvenida
 *    de los negocios, si la apertura los dejó listos;
 * 5. pide el paso de los que esperan su ciudad (`espera_pedida:<zona>`) y deja su fila en la auditoría.
 *
 * El guion lo pide escribiendo `config.zona_activar:<zona>` = {"nombre","telefono"}; el reloj lo atiende
 * en su vuelta del minuto con las mismas piezas del servidor y borra la clave al terminar. Repetirlo no
 * duplica nada: la cuenta, el equipo y el cargo se buscan antes de crearse.
 */
export const PREFIJO_ZONA_ACTIVAR = 'zona_activar:';
export const ACTOR_ZONAS = 'robot-zonas';

export type PedidoActivar = { nombre: string; telefono: string };

export type ResultadoActivar = {
  zonaId: string;
  usuarioId: string;
  cuentaNueva: boolean;
  gerenteId: string;
  equipoId: string;
  codigo: string;
};

/** Activa la zona con su Gerente (el paso único). Lanza si el celular o la zona no sirven. */
export async function activarZona(
  env: Env,
  db: D1Database,
  zonaId: string,
  p: PedidoActivar,
): Promise<ResultadoActivar> {
  const zona = await db
    .prepare('SELECT id, nombre, pais FROM zonas WHERE id = ? AND activa = 1')
    .bind(zonaId)
    .first<{ id: string; nombre: string; pais: string }>();
  if (!zona) throw new Error(`la zona ${zonaId} no existe o no está activa`);
  const nombre = p.nombre.trim();
  if (nombre.length < 3) throw new Error('falta el nombre del Gerente');
  let tel: { telefono: string | null; canonico: string | null };
  try {
    tel = telefonoParaGuardar(p.telefono, zona.pais.toUpperCase());
  } catch (e) {
    if (e instanceof TelefonoInvalido)
      throw new Error(`celular inválido (${e.motivo})`, { cause: e });
    throw e;
  }
  const e164 = telefonoE164(tel.telefono);
  if (!tel.canonico || !tel.telefono || !e164) throw new Error('celular inválido');

  // La cuenta del robot que firma (como los demás robots: admin, apagada, sin clave).
  await db
    .prepare(
      `INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash, activo, es_prueba)
       VALUES (?, 'robot.zonas@divoox.invalid', 'Divoox (zonas)', 'admin', '-', 0, 0)`,
    )
    .bind(ACTOR_ZONAS)
    .run();

  // 1. El contacto de pánico: con él, la zona recibe conductores.
  await db
    .prepare('UPDATE zonas SET responsable_nombre = ?, responsable_telefono = ? WHERE id = ?')
    .bind(nombre, e164, zona.id)
    .run();

  // 2. La cuenta de ese celular (o una nueva de conductor).
  const ya = await cuentaConCelular(db, tel.canonico);
  let usuarioId = ya?.id ?? '';
  const cuentaNueva = !ya;
  if (!ya) {
    usuarioId = nuevoId();
    const correo = `${tel.canonico}@${DOMINIO_CORREO_ALTA}`;
    await db.batch([
      db
        .prepare(
          `INSERT INTO usuarios (id, correo, nombre, telefono, rol, idioma, clave_hash, correo_canonico,
             telefono_canonico, zona_id, alta_equipo_por)
           VALUES (?, ?, ?, ?, 'repartidor', 'es', ?, ?, ?, ?, ?)`,
        )
        .bind(
          usuarioId,
          correo,
          nombre,
          tel.telefono,
          await hashClave(nuevoToken()),
          correo,
          tel.canonico,
          zona.id,
          ACTOR_ZONAS,
        ),
      db
        .prepare('INSERT OR IGNORE INTO terminos_aceptados (usuario_id, version) VALUES (?, ?)')
        .bind(usuarioId, VERSION_TERMINOS),
      sentenciaTerminosPapel(db, usuarioId, 'repartidor'),
      db.prepare(ALTA_REPARTIDOR).bind(usuarioId),
    ]);
    await asignarCiudadElegida(env, db, usuarioId, zona.id);
  } else if (ya.rol === 'repartidor') {
    // Su cuenta ya existía en otra ciudad o en espera: su ciudad es la que va a dirigir.
    await asignarCiudadElegida(env, db, usuarioId, zona.id);
  }

  // 3. Gerente de Zona (si todavía no lo es) y Gerente oficial de la zona.
  let g = await db
    .prepare(
      'SELECT id, equipo_id FROM gerentes_zona WHERE usuario_id = ? AND zona_id = ? AND fin_en IS NULL',
    )
    .bind(usuarioId, zona.id)
    .first<{ id: string; equipo_id: string }>();
  if (!g) {
    await nombrarGerente(env, db, { usuarioId, zonaId: zona.id, actorId: ACTOR_ZONAS });
    g = await db
      .prepare(
        'SELECT id, equipo_id FROM gerentes_zona WHERE usuario_id = ? AND zona_id = ? AND fin_en IS NULL',
      )
      .bind(usuarioId, zona.id)
      .first<{ id: string; equipo_id: string }>();
  }
  if (!g) throw new Error('el nombramiento no quedó guardado');
  await marcarGerenteOficial(env, db, g.id, ACTOR_ZONAS);

  // 4 y 5. Cupos de campaña y regalo de los negocios encendidos; paso de los que esperan; auditoría.
  const equipo = await db
    .prepare('SELECT codigo FROM equipos WHERE id = ?')
    .bind(g.equipo_id)
    .first<{ codigo: string }>();
  await db.batch([
    db
      .prepare(
        `UPDATE campana_cupos SET encendido = 1, actualizado_por = ?, actualizado_en = datetime('now')
          WHERE zona_id = ? AND encendido = 0`,
      )
      .bind(ACTOR_ZONAS, zona.id),
    db
      .prepare(
        "UPDATE regalo_comercio_nuevo SET activo = 1, encendido_en = COALESCE(encendido_en, datetime('now')), actualizado_por = ? WHERE zona_id = ? AND activo = 0",
      )
      .bind(ACTOR_ZONAS, zona.id),
    // C-REGALO-CONDUCTOR-SIEMPRE (8 dic 2026, Richard: «el regalo de 5 USD al conductor nuevo sigue
    // siempre, en todas las ciudades»). La zona abierta por guion no pasaba por los regalos de fábrica y
    // quedaba sin regalo de arranque (Valencia). Al activarse nace con el de las ciudades que ya lo dan
    // (mismo monto, presupuesto, tope y vigencia de la última encendida en su moneda; si no hay, el de
    // fábrica). Solo se crea si falta: uno que el equipo ya configuró o apagó no se toca. En la zona con
    // cupos de campaña, esos van primero (los paga el Gerente: C-CUPOS-REGALO-ZONA).
    db
      .prepare(
        `WITH m AS (SELECT g.monto, g.presupuesto, g.tope_diario, g.vigencia_dias
                      FROM regalo_conductor_nuevo g JOIN zonas zm ON zm.id = g.zona_id
                     WHERE g.activo = 1 AND g.zona_id <> ?2 AND zm.moneda = 'USD'
                     ORDER BY g.actualizado_en DESC LIMIT 1)
         INSERT OR IGNORE INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo, actualizado_por,
                                                       tope_diario, vigencia_dias, encendido_en)
         SELECT z.id, COALESCE((SELECT monto FROM m), ?3), COALESCE((SELECT presupuesto FROM m), ?4), 1, ?1,
                COALESCE((SELECT tope_diario FROM m), ?5), COALESCE((SELECT vigencia_dias FROM m), ?6),
                datetime('now')
           FROM zonas z WHERE z.id = ?2 AND z.moneda = 'USD'`,
      )
      .bind(
        ACTOR_ZONAS,
        zona.id,
        REGALOS_DE_FABRICA.monto,
        REGALOS_DE_FABRICA.conductor.presupuesto,
        REGALOS_DE_FABRICA.conductor.topeDiario,
        REGALOS_DE_FABRICA.vigenciaDias,
      ),
    db
      .prepare('INSERT OR IGNORE INTO config (clave, valor) VALUES (?, ?)')
      .bind(`${PREFIJO_ESPERA_PEDIDA}${zona.id}`, ''),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'zona.activar', ?, NULL, ?)`,
      )
      .bind(
        ACTOR_ZONAS,
        `zona:${zona.id}`,
        JSON.stringify({ usuarioId, cuentaNueva, gerenteId: g.id, equipoId: g.equipo_id }),
      ),
  ]);
  return {
    zonaId: zona.id,
    usuarioId,
    cuentaNueva,
    gerenteId: g.id,
    equipoId: g.equipo_id,
    codigo: equipo?.codigo ?? '',
  };
}

/**
 * La vuelta del reloj (cada minuto): atiende las activaciones que pidió un guion. Sin pedidos, una sola
 * lectura por el índice de la llave. Un pedido que falla queda con su error en la auditoría y en el
 * registro de errores, y se borra (el guion lo muestra; repetirlo es volver a correr el guion).
 */
export async function activacionesPedidas(env: Env, db: D1Database) {
  const { results } = await db
    .prepare(
      'SELECT clave, valor FROM config WHERE clave >= ?1 AND clave < ?2 ORDER BY clave LIMIT 2',
    )
    .bind(PREFIJO_ZONA_ACTIVAR, `${PREFIJO_ZONA_ACTIVAR.slice(0, -1)};`)
    .all<{ clave: string; valor: string }>();
  const hechas: (ResultadoActivar | { zonaId: string; error: string })[] = [];
  for (const f of results) {
    const zonaId = f.clave.slice(PREFIJO_ZONA_ACTIVAR.length);
    try {
      const p = JSON.parse(f.valor) as Partial<PedidoActivar>;
      const r = await activarZona(env, db, zonaId, {
        nombre: String(p.nombre ?? ''),
        telefono: String(p.telefono ?? ''),
      });
      hechas.push(r);
    } catch (e) {
      console.error('zona: no se pudo activar', zonaId, e);
      await guardarError(db, 'ZONA', `zona-activar/${zonaId}`, e).catch(() => undefined);
      await db
        .prepare(
          `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
           VALUES (?, 'zona.activar_fallo', ?, NULL, ?)`,
        )
        .bind(ACTOR_ZONAS, `zona:${zonaId}`, JSON.stringify({ error: String(e) }))
        .run();
      hechas.push({ zonaId, error: String(e) });
    }
    await db.prepare('DELETE FROM config WHERE clave = ?').bind(f.clave).run();
  }
  return hechas;
}

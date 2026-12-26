import { acreditarBienvenida } from './saldoRegalos';
import { bonosDeVarios, darRegaloConductorNuevo } from './saldoConductores';
import { listosParaTrabajar } from './activacion';
import { veredictosTrabajo } from './puedeTrabajar';
import type { Env } from './env';
import { darRegaloComercioNuevo } from './regaloComercio';
import { alerta } from './regalosDivoox';
import { nuevoId } from './cripto';

/**
 * C-CANARIO-REGALOS (29 nov 2026, orden de Richard antes de la campaña «crea tu cuenta y recibe 5 $»)
 * — todos los países. Una vez al día, en cada ciudad con un regalo encendido, el servidor crea una
 * cuenta de PRUEBA por papel (cliente, conductor, negocio), le pide su regalo por la MISMA pieza que
 * usan las cuentas reales y anota si llegó (`canario_regalos`). Si no llegó, deja la alerta
 * `canario_regalo_fallo` (campana del equipo) y la tarea de Gerencia la lee cada mañana.
 *
 * Las cuentas son `es_prueba = 1` (no gastan el presupuesto ni cuentan en métricas), sin avisos
 * (no se manda nada a nadie), con correo `@prueba.invalid` y un celular imposible (prefijo 0400), y
 * quedan apagadas al terminar. Corre en la vuelta de cada hora, pero solo la primera del día escribe.
 */

type Fila = { zona_id: string; rol: 'cliente' | 'repartidor' | 'restaurante'; monto: number };

const hoy = () => new Date().toISOString().slice(0, 10);

export async function canarioRegalos(db: D1Database, o: { forzar?: boolean } = {}) {
  const dia = hoy();
  if (
    !o.forzar &&
    (await db.prepare('SELECT 1 FROM canario_regalos WHERE dia = ? LIMIT 1').bind(dia).first())
  )
    return { dia, corrio: false, filas: [] as Array<Fila & { resultado: string }> };
  const { results: reglas } = await db
    .prepare(
      `SELECT zona_id, 'cliente' AS rol, monto FROM saldo_reglas_regalo WHERE tipo = 'bienvenida' AND encendida = 1
       UNION ALL SELECT zona_id, 'repartidor', monto FROM regalo_conductor_nuevo WHERE activo = 1
       UNION ALL SELECT zona_id, 'restaurante', monto FROM regalo_comercio_nuevo WHERE activo = 1
       LIMIT 60`,
    )
    .all<Fila>();
  const filas: Array<Fila & { resultado: string }> = [];
  for (const r of reglas) {
    let resultado: string;
    let dado = 0;
    const id = nuevoId();
    try {
      const tel = `58400${String((crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % 10_000_000).padStart(7, '0')}`;
      const rolCuenta = r.rol;
      await db
        .prepare(
          `INSERT INTO usuarios (id, correo, nombre, telefono, telefono_canonico, rol, idioma, clave_hash, zona_id, es_prueba, telefono_verificado_en)
           VALUES (?, ?, ?, ?, ?, ?, 'es', 'canario-sin-clave', ?, 1, datetime('now'))`,
        )
        .bind(
          id,
          `canario.${rolCuenta}.${r.zona_id.toLowerCase()}.${dia}.${id.slice(0, 8)}@prueba.invalid`,
          'Soporte prueba canario',
          `+${tel}`,
          tel,
          rolCuenta,
          r.zona_id,
        )
        .run();
      if (r.rol === 'cliente') {
        const x = await acreditarBienvenida(undefined, db, {
          clienteId: id,
          zonaId: r.zona_id,
          aparato: null,
        });
        const l = await db
          .prepare(
            "SELECT COALESCE(SUM(monto_inicial), 0) AS s FROM saldo_cliente_lotes WHERE cliente_id = ? AND origen = 'bienvenida'",
          )
          .bind(id)
          .first<{ s: number }>();
        dado = Number(l?.s ?? 0);
        resultado = x === 'acreditada' && dado === Number(r.monto) ? 'ok' : `fallo:${x}`;
      } else if (r.rol === 'repartidor') {
        dado = await darRegaloConductorNuevo(db, id);
        resultado = dado === Number(r.monto) ? 'ok' : 'fallo:sin_regalo';
      } else {
        const rid = nuevoId();
        await db
          .prepare(
            `INSERT INTO restaurantes (id, dueno_id, nombre, descripcion_es, descripcion_en, categoria, telefono, direccion, estado, abierto, zona_id)
             VALUES (?, ?, 'Soporte prueba canario', '', '', 'otros', ?, 'Prueba', 'aprobado', 0, ?)`,
          )
          .bind(rid, id, `+${tel}`, r.zona_id)
          .run();
        dado = await darRegaloComercioNuevo(undefined, db, rid);
        resultado = dado === Number(r.monto) ? 'ok' : 'fallo:sin_regalo';
        await db.prepare("UPDATE restaurantes SET estado = 'pausado' WHERE id = ?").bind(rid).run();
      }
    } catch (e) {
      resultado = `fallo:${String(e).slice(0, 120)}`;
    }
    await db.batch([
      db.prepare('UPDATE usuarios SET activo = 0 WHERE id = ?').bind(id),
      db
        .prepare(
          `INSERT OR REPLACE INTO canario_regalos (dia, zona_id, rol, resultado, monto, cuenta_id) VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(dia, r.zona_id, r.rol, resultado, dado, id),
    ]);
    if (resultado !== 'ok')
      await alerta(db, {
        tipo: 'canario_regalo_fallo',
        detalle: `El robot de regalos no recibió el regalo de ${r.rol === 'cliente' ? 'cliente nuevo' : r.rol === 'repartidor' ? 'conductor nuevo' : 'negocio nuevo'} en ${r.zona_id}: ${resultado}.`,
      }).catch((e: unknown) => console.error('canario regalos: alerta', e));
    filas.push({ ...r, resultado });
  }
  return { dia, corrio: true, filas };
}

/**
 * C-BONO-CONDUCTOR-CANARIO (8 dic 2026, Richard: «eso es sagrado… nunca va a parar»): ocho conductores
 * de Guayana quedaron con «5 USD pendiente» porque habían recibido sus 5 $ como cliente (causa:
 * 323e7d0b6e del 7 dic, C-PRESUPUESTO-CIUDAD-PROPIO). Ese robot de arriba solo prueba cuentas NUEVAS:
 * no veía a las reales. Este mira cada hora a los conductores REALES con la identidad aprobada hace más
 * de una hora, sin su bono, cuya ficha dice «pendiente» (la MISMA lectura del panel, `bonosDeVarios`) y
 * que ya podrían trabajar si tuvieran saldo (la MISMA barra del reparto). Esos son los que el sistema
 * debió pagar y no pagó: deja una alerta por conductor y día.
 *
 * C-REGALO-LO-ENTREGA-EL-ROBOT (26 dic 2026, Richard: «los conductores que crearon su cuenta por
 * primera vez y su cuenta esté trancada, la regla es que se destrabe y si es porque tiene que meter el
 * saldo, que se le ponga saldo») — todos los países. Antes solo avisaba: un conductor de Caracas tuvo
 * ocho avisos en dos semanas y nadie le dio su regalo, porque el regalo solo se entrega al aprobar un
 * servicio o al conectarse y a él lo aprobó un camino que no lo entrega. Ahora, antes de avisar, se lo
 * ENTREGA por el camino normal (`darRegaloConductorNuevo`): la misma regla, el mismo monto, el
 * presupuesto y el tope del día de su ciudad, una vez en la vida (índice único). Nunca a mano ni fuera
 * de la regla. Solo queda la alerta para quien el camino normal no pudo pagar: ese sí lo mira una persona.
 */
/**
 * C-RELOJ-LIVIANO (15 dic 2026, emergencia de la base saturada): la barra de un conductor lee unas
 * 2.800 filas en producción. Este canario la armaba para los 60 candidatos de cada hora (unas 166.000
 * filas y 37 segundos por vuelta) aunque casi todos siguen igual hora tras hora. Ahora cada hora mira
 * como mucho `MAX_BARRAS_CANARIO_BONO` barras: los candidatos se reparten en turnos fijos (ordenados
 * por id) y cada hora le toca a uno; con pocos candidatos (10 o menos) se miran todos, siempre. Quien
 * ya tiene su alerta del día no gasta su barra.
 */
export const MAX_BARRAS_CANARIO_BONO = 10;
/** Cuántos candidatos se les lee el bono cada hora (un bloque) y cuántos se traen como mucho. */
export const BLOQUE_CANARIO_BONO = 60;
export const MAX_CANDIDATOS_CANARIO_BONO = 1_200;

/** Los candidatos que le tocan a esta hora (todos cuando caben en un turno). */
export function turnoCanarioBono<T extends { id: string }>(lista: readonly T[], hora: number): T[] {
  const orden = [...lista].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const turnos = Math.max(1, Math.ceil(orden.length / MAX_BARRAS_CANARIO_BONO));
  const t = ((hora % turnos) + turnos) % turnos;
  return orden.slice(t * MAX_BARRAS_CANARIO_BONO, (t + 1) * MAX_BARRAS_CANARIO_BONO);
}

export async function canarioBonoPendiente(
  db: D1Database,
  env?: Env,
  ahora: Date = new Date(),
): Promise<string[]> {
  const { results: todos } = await db
    .prepare(
      // Por el índice `kyc_estado` (estado, enviado_en): solo las enviadas en los últimos 30 días.
      // El bono es para cuentas nuevas; recorrer a todos los aprobados costaba lecturas cada hora.
      `SELECT u.id, u.nombre FROM kyc k JOIN usuarios u ON u.id = k.usuario_id
        WHERE k.estado = 'aprobado' AND k.enviado_en >= datetime('now', '-30 days')
          AND COALESCE(k.revisado_en, k.enviado_en) <= datetime('now', '-1 hour')
          AND u.rol = 'repartidor' AND u.activo = 1 AND COALESCE(u.es_prueba, 0) = 0
          AND NOT EXISTS (SELECT 1 FROM cargas_saldo_conductor c WHERE c.conductor_id = u.id AND c.tipo = 'regalo_nuevo')
          -- C-FLOTA-REGIMEN: en una flota el regalo no le toca (no es un bono atascado).
          AND NOT EXISTS (SELECT 1 FROM flota_socio f WHERE f.usuario_id = u.id)
        ORDER BY u.id LIMIT ${MAX_CANDIDATOS_CANARIO_BONO}`,
    )
    .all<{ id: string; nombre: string }>();
  if (!todos.length) return [];
  // C-REGALO-LO-ENTREGA-EL-ROBOT: antes eran «los primeros 60» sin orden, y quien no califica (cuenta
  // anterior al encendido, ya lo cobró como cliente) ocupaba su lugar hasta 30 días: con más de 60, un
  // conductor al que sí le toca podía no mirarse nunca. Ahora van en orden fijo y por bloques de 60
  // que rotan cada hora: nadie queda fuera, y cada hora se sigue leyendo el bono de 60 como mucho.
  const hora = Math.floor(ahora.getTime() / 3_600_000);
  const bloques = Math.max(1, Math.ceil(todos.length / BLOQUE_CANARIO_BONO));
  const results = todos.slice(
    (hora % bloques) * BLOQUE_CANARIO_BONO,
    ((hora % bloques) + 1) * BLOQUE_CANARIO_BONO,
  );
  const bonos = await bonosDeVarios(
    db,
    results.map((r) => r.id),
  );
  const pendientes = results.filter((r) => {
    const b = bonos.get(r.id);
    return b?.estado === 'pendiente' && b.motivo !== 'tope_del_dia';
  });
  if (!pendientes.length) return [];
  // Una alerta por conductor y día: los que ya la tienen no gastan su barra (una sola lectura, por
  // el índice de fecha de las alertas).
  const { results: yaAvisados } = await db
    .prepare(
      `SELECT conductor_id FROM alertas_regalo
        WHERE creado_en > datetime('now', '-1 day') AND tipo = 'bono_conductor_atascado'
          AND conductor_id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(pendientes.map((r) => r.id)))
    .all<{ conductor_id: string }>();
  const ya = new Set(yaAvisados.map((f) => f.conductor_id));
  const turno = turnoCanarioBono(
    pendientes.filter((r) => !ya.has(r.id)),
    // Dentro del bloque, el turno avanza una vez por cada vuelta completa de los bloques.
    Math.floor(hora / bloques),
  );
  const atascados: string[] = [];
  // C-CANARIO-BONO-SIN-BARRA (16 dic 2026, base saturada): de la barra solo hacen falta «listo» y
  // «listo sin saldo». Salen de la misma pieza que usa la barra (`listosDe`), para los del turno a la
  // vez, sin armar la barra entera de cada uno (unas 2.800 filas por conductor: 20.160 filas y 12,7 s
  // en la vuelta de las 21:40 UTC). Si la lectura falla, esta hora no avisa de nadie (como antes, cuando
  // fallaba la barra de cada uno).
  const listos = await listosParaTrabajar(
    db,
    turno.map((r) => r.id),
  ).catch(() => null);
  if (!listos) return atascados;
  // C-REGALO-LO-ENTREGA-EL-ROBOT: quien no sale «listo» puede ser apto en un servicio sin haber
  // encendido ninguno (nunca se conectó): a ese también se le debió entregar al aprobarlo. Una lectura
  // más, solo para los del turno que no salieron listos; la misma regla única (`veredictosTrabajo`).
  const sinListo = turno
    .filter((r) => {
      const b = listos.get(r.id);
      return !b || !(b.listo || b.listoSinSaldo);
    })
    .map((r) => r.id);
  const aptos = sinListo.length
    ? await veredictosTrabajo(db, sinListo).catch((e: unknown) => {
        // Sin esta lectura, quien nunca encendió un servicio espera a la vuelta siguiente: que se vea.
        console.error('canario bono conductor: no se pudo leer quién es apto', e);
        return null;
      })
    : null;
  for (const r of turno) {
    const barra = listos.get(r.id);
    const apto = (aptos?.get(r.id)?.aptos.length ?? 0) > 0;
    // Sin eso (le falta el vehículo, un papel) no es un bono atascado.
    if (!(barra?.listo || barra?.listoSinSaldo || apto)) continue;
    // Primero se le entrega por el camino normal; si le llegó, no hay nada atascado que avisar.
    const dado = await darRegaloConductorNuevo(db, r.id, env).catch((e: unknown) => {
      console.error('canario bono conductor: entrega del regalo', e);
      return 0;
    });
    if (dado > 0) {
      console.warn(`canario bono conductor: regalo de arranque entregado a ${r.id} (${dado})`);
      continue;
    }
    // Si otro camino se lo entregó en este mismo momento (ya no está «pendiente»), no hay aviso que dar.
    const sigue = (await bonosDeVarios(db, [r.id]).catch(() => null))?.get(r.id);
    if (sigue && sigue.estado !== 'pendiente') continue;
    atascados.push(r.id);
    await alerta(db, {
      tipo: 'bono_conductor_atascado',
      conductorId: r.id,
      detalle: `${r.nombre} tiene la identidad aprobada hace más de una hora, ya puede trabajar y su bono de bienvenida sigue pendiente.`,
    }).catch((e: unknown) => console.error('canario bono conductor: alerta', e));
  }
  return atascados;
}

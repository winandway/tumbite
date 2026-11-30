import { acreditarBienvenida } from './saldoRegalos';
import { darRegaloConductorNuevo } from './saldoConductores';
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

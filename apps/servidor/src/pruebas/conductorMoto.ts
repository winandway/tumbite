import type { mundo } from './ayuda';

type Mundo = ReturnType<typeof mundo>;
let seq = 0;
const id = (p: string) => `${p}-${++seq}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * Un Motodriver con todo en regla (vehículo aprobado, documentos vigentes, habilitado,
 * conectado y ubicado en `donde`), para las pruebas de viajes de punta a punta. Los requisitos de
 * Moto se quitan de ESA base de prueba: aquí se prueba el viaje, no el alta del conductor.
 */
export async function conductorDeMoto(
  m: Mundo,
  donde: { lat: number; lng: number },
  zona = 'US-FL-MIAMI',
  servicio: 'moto' | 'carro' | 'envios' | 'carga' | 'motocarga' | 'motocarro' = 'moto',
) {
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  const c = await m.cuenta('repartidor', 'Conductor Moto');
  const admin = await m.cuenta('admin', 'Soporte Revisión');
  const v = id('veh');
  await q('DELETE FROM servicio_requisitos WHERE servicio_id = ?', servicio);
  await q(
    "INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES (?, 1, ?, ?, datetime('now'), ?) ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, lat = excluded.lat, lng = excluded.lng, ubicacion_en = excluded.ubicacion_en",
    c.id,
    donde.lat,
    donde.lng,
    zona,
  );
  await q(
    "INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, anio, plazas, estado) VALUES (?, ?, ?, ?, ?, 'Negro', ?, 'FL', 2022, ?, 'aprobado')",
    v,
    c.id,
    servicio === 'carro' || servicio === 'carga' ? 'carro' : 'moto',
    servicio === 'carro' || servicio === 'carga' ? 'Toyota' : 'Yamaha',
    servicio === 'carro' || servicio === 'carga' ? 'Corolla' : 'NMAX',
    `M${seq}${Math.floor(Math.random() * 1e6)}`,
    servicio === 'carro' || servicio === 'carga' ? 4 : 1,
  );
  // C-SEGURO-UNICO: un solo seguro.
  for (const t of ['registro', 'seguro'])
    await q(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, vence_en) VALUES (?, ?, ?, 'doc', 'aprobado', datetime('now', '+1 year'))",
      id('doc'),
      v,
      t,
    );
  await q('UPDATE repartidores SET vehiculo_activo_id = ? WHERE usuario_id = ?', v, c.id);
  await q(
    "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en) VALUES (?, ?, 'aprobada', ?, datetime('now'))",
    c.id,
    servicio,
    admin.id,
  );
  await q(
    'INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES (?, ?, 1)',
    c.id,
    servicio,
  );
  /** Un paso del conductor con su clave de idempotencia (la app manda una nueva por acción). */
  let n = 0;
  const paso = async (operacion: string, nombre: string, cuerpo: unknown = {}) => {
    // C-VIAJE-DESTINO: la prueba simula el recorrido (recogida al llegar y al empezar; destino al
    // terminar). Directo en la base, porque el antirrobo rechaza un salto entre los dos puntos.
    const punto = async () => {
      const v = await m.DB.prepare(
        nombre === 'terminar'
          ? 'SELECT destino_lat AS lat, destino_lng AS lng FROM viajes WHERE operacion_id = ?'
          : 'SELECT origen_lat AS lat, origen_lng AS lng FROM viajes WHERE operacion_id = ?',
      )
        .bind(operacion)
        .first<{ lat: number; lng: number }>();
      if (v)
        await m.DB.prepare(
          "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
        )
          .bind(v.lat, v.lng, c.id)
          .run();
    };
    if (nombre === 'llegue' || nombre === 'iniciar' || nombre === 'terminar') await punto();
    n++;
    const r = await m.crudo(`/datos/conductor/operaciones/${operacion}/${nombre}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${c.token}`,
        'content-type': 'application/json',
        'idempotency-key': `clave-${nombre}-${n}-conductor`,
      },
      body: JSON.stringify(cuerpo),
    });
    // C-RADIO-OFERTA-PRECIO: terminó en el destino; vuelve a donde nació, donde las pruebas piden el
    // siguiente viaje (sin esto, el siguiente viaje corto queda fuera de su radio y no le llega).
    if (nombre === 'terminar' && r.ok)
      await q(
        "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
        donde.lat,
        donde.lng,
        c.id,
      );
    return r.status;
  };
  return { ...c, vehiculo: v, paso };
}

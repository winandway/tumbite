import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import {
  OFERTAS_SIN_RESPUESTA_SEGUIDAS,
  desconectarSinRespuesta,
  detectarTrabadas,
  listarCuentasTrabadas,
  revisarConductor,
  revisarCuentasTrabadas,
} from './cuentasTrabadas';
import type { Env } from './env';
import { repartirOperaciones } from './operaciones';
import { seguirTrabadas } from './trabadasAuto';

/**
 * C-CUENTAS-TRABADAS y C-OFERTAS-SIN-RESPUESTA (8 dic 2026, emergencia de Fabián en Guayana) — todos
 * los países. Salía «Puede trabajar», estaba «conectado» mandando su ubicación, y siete ofertas
 * seguidas vencieron sin que su app sonara. Nadie lo veía hasta que reclamó.
 */
type M = ReturnType<typeof mundo>;
const ZONA = 'US-FL-MIAMI';
let n = 0;
const id = (p: string) => `${p}-${++n}-${Math.random().toString(36).slice(2, 8)}`;

async function q(m: M, sql: string, ...v: unknown[]) {
  return m.DB.prepare(sql)
    .bind(...v)
    .run();
}

async function conductor(m: M, opciones: { ubicacion?: string | null; aparato?: boolean } = {}) {
  const c = await m.cuenta('repartidor', 'Conductor Prueba');
  const v = id('veh');
  const ubicacion =
    opciones.ubicacion === undefined
      ? "datetime('now')"
      : opciones.ubicacion === null
        ? 'NULL'
        : `datetime('now', '${opciones.ubicacion}')`;
  await q(
    m,
    `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES (?, 1, 25.77, -80.19, ${ubicacion}, ?)
     ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, ubicacion_en = excluded.ubicacion_en, zona_id = excluded.zona_id`,
    c.id,
    ZONA,
  );
  await q(
    m,
    "INSERT INTO vehiculos (id, conductor_id, tipo, placa, placa_estado, anio, estado) VALUES (?, ?, 'carro', ?, 'FL', 2022, 'aprobado')",
    v,
    c.id,
    `P${n}${Math.floor(Math.random() * 1e6)}`,
  );
  if (opciones.aparato !== false)
    await q(
      m,
      "INSERT INTO dispositivos (token, usuario_id, plataforma, activo, app) VALUES (?, ?, 'android', 1, 'repartidor')",
      `ExponentPushToken[${id('t')}]`,
      c.id,
    );
  return { id: c.id, vehiculo: v };
}

/** Una oferta de viaje que el conductor ya tuvo que decidir, hace `min` minutos. */
async function oferta(
  m: M,
  c: { id: string; vehiculo: string },
  estado: 'vencida' | 'aceptada' | 'rechazada' | 'retirada' | 'ofrecida',
  min: number,
) {
  const cliente = await m.cuenta('cliente', 'Pasajero Prueba');
  const op = id('op');
  await q(
    m,
    "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES (?, 'carro', 'viaje_pasajero', ?, ?, 'buscando')",
    op,
    cliente.id,
    ZONA,
  );
  await q(
    m,
    `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, creada_en, expira_en, respondida_en)
     VALUES (?, ?, ?, ?, datetime('now', ?), datetime('now', ?), ${estado === 'ofrecida' ? 'NULL' : "datetime('now', ?)"})`,
    ...[
      op,
      c.id,
      c.vehiculo,
      estado,
      `-${min + 1} minutes`,
      estado === 'ofrecida' ? '-1 seconds' : `-${min} minutes`,
    ],
    ...(estado === 'ofrecida' ? [] : [`-${min} minutes`]),
  );
  return op;
}

const conectado = async (m: M, conductorId: string) =>
  (
    await m.DB.prepare('SELECT conectado FROM repartidores WHERE usuario_id = ?')
      .bind(conductorId)
      .first<{ conectado: number }>()
  )?.conectado;

describe('C-OFERTAS-SIN-RESPUESTA: 3 ofertas seguidas sin respuesta lo desconectan', () => {
  it('como Fabián: 3 vencidas seguidas → desconectado, avisado y con su marca', async () => {
    const m = mundo();
    const c = await conductor(m);
    for (const min of [30, 20, 10]) await oferta(m, c, 'vencida', min);

    expect(await desconectarSinRespuesta({ DB: m.DB } as never, m.DB, [c.id])).toEqual([c.id]);
    expect(await conectado(m, c.id)).toBe(0);
    const aviso = await m.DB.prepare(
      "SELECT titulo_es, cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'desconectado_sin_respuesta'",
    )
      .bind(c.id)
      .first<{ titulo_es: string; cuerpo_es: string }>();
    expect(aviso?.titulo_es).toBe('Te desconectamos');
    expect(aviso?.cuerpo_es).toMatch(/No respondiste 3 ofertas seguidas/);

    // Se vuelve a conectar: la racha empieza de cero (las 3 viejas ya no cuentan).
    await q(m, 'UPDATE repartidores SET conectado = 1 WHERE usuario_id = ?', c.id);
    await oferta(m, c, 'vencida', 0);
    expect(await desconectarSinRespuesta(undefined, m.DB, [c.id])).toEqual([]);
    expect(await conectado(m, c.id)).toBe(1);
  });

  it('C-REPARTO-SIN-ESPERAS: no cuenta la que le quedaba más lejos que el tope del viaje ni la que no le avisamos por un fallo nuestro; sin permiso de avisos sí cuenta', async () => {
    const m = mundo();
    // Un viaje de 2 km en Carro: su tope normal son 4 km. Dos vencidas de cerca y una a 6 km: no hay racha.
    const lejos = await conductor(m);
    const marcar = (op: string, sql: string, ...v: unknown[]) =>
      q(m, `UPDATE ofertas_operacion SET ${sql} WHERE operacion_id = ?`, ...v, op);
    await q(
      m,
      `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo, espera_gratis_s,
         por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento, tope_dinamico_pb, redondeo, activa)
       VALUES ('t-corto', 'carro', ?, 'USD', 200, 100, 20, 500, 300, 10, 120, 300, 300, 10000, 1, 0)`,
      ZONA,
    );
    const corto = async (op: string) => {
      const cot = id('q');
      await q(
        m,
        `INSERT INTO cotizaciones_viaje (id, cliente_id, servicio_id, zona_id, tarifa_id, origen_lat, origen_lng,
           origen_direccion, destino_lat, destino_lng, destino_direccion, distancia_m, duracion_s, desglose_json,
           tarifa_json, total, moneda, vence_en)
         SELECT ?, cliente_id, 'carro', zona_id, 't-corto', 25.77, -80.19, 'A', 25.78, -80.19, 'B', 2000, 300, '{}',
                '{}', 500, 'USD', datetime('now') FROM operaciones WHERE id = ?`,
        cot,
        op,
      );
      await q(
        m,
        `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion,
           destino_lat, destino_lng, destino_direccion, pin_recogida, cotizacion_id)
         VALUES (?, 'buscando', 'cliente', 'k', 25.77, -80.19, 'A', 25.78, -80.19, 'B', '8642', ?)`,
        op,
        cot,
      );
    };
    for (const [min, km] of [
      [30, 1],
      [20, 6],
      [10, 2],
    ] as const) {
      const op = await oferta(m, lejos, 'vencida', min);
      await corto(op);
      await marcar(op, 'km = ?', km);
    }
    // Tres vencidas, pero el aviso de una no salió del servidor y la app no la mostró.
    const sinAviso = await conductor(m);
    for (const min of [30, 20, 10]) {
      const op = await oferta(m, sinAviso, 'vencida', min);
      if (min === 20) await marcar(op, "aviso_estado = 'no_enviado'");
    }
    // Igual, pero la app sí la mostró: se enteró y no respondió. Cuenta.
    const laVio = await conductor(m);
    for (const min of [30, 20, 10]) {
      const op = await oferta(m, laVio, 'vencida', min);
      if (min === 20) await marcar(op, "aviso_estado = 'no_enviado', vista_en = datetime('now')");
    }
    // Y la lejana no tapa una racha de verdad: tres de cerca con una lejana en medio.
    const racha = await conductor(m);
    for (const [min, km] of [
      [40, 1],
      [30, 1],
      [20, 6],
      [10, 1],
    ] as const) {
      const op = await oferta(m, racha, 'vencida', min);
      await corto(op);
      await marcar(op, 'km = ?', km);
    }
    // Sin permiso de avisos o sin aparato registrado: eso es suyo, y cuenta como siempre. Veinte
    // vencidas seguidas así lo desconectan (C-OFERTAS-SIN-RESPUESTA se queda entero).
    const sinPermiso = await conductor(m);
    for (let i = 20; i >= 1; i--) {
      const op = await oferta(m, sinPermiso, 'vencida', i);
      await marcar(op, "aviso_estado = 'sin_telefono'");
    }
    // Muchas lejanas seguidas tampoco tapan una racha: una de cerca, trece lejanas y dos de cerca.
    // Y si una de esas dos de cerca fue respondida, no hay racha.
    const lejanasEnMedio = async (antes: 'vencida' | 'aceptada') => {
      const c = await conductor(m);
      const filas: [number, number, 'vencida' | 'aceptada'][] = [
        [60, 1, 'vencida'],
        [59, 1, antes],
        ...Array.from({ length: 13 }, (_, i): [number, number, 'vencida'] => [
          50 - i,
          6,
          'vencida',
        ]),
        [5, 1, 'vencida'],
      ];
      for (const [min, km, estado] of filas) {
        const op = await oferta(m, c, estado, min);
        await corto(op);
        await marcar(op, 'km = ?', km);
      }
      return c;
    };
    const tapada = await lejanasEnMedio('vencida');
    const respondioAntes = await lejanasEnMedio('aceptada');
    expect(
      await desconectarSinRespuesta(undefined, m.DB, [
        lejos.id,
        sinAviso.id,
        laVio.id,
        racha.id,
        sinPermiso.id,
        tapada.id,
        respondioAntes.id,
      ]),
    ).toEqual([laVio.id, racha.id, sinPermiso.id, tapada.id]);
  });

  it('una respuesta en medio corta la racha; las retiradas no cuentan; con trabajo no se toca', async () => {
    const m = mundo();
    const respondio = await conductor(m);
    await oferta(m, respondio, 'vencida', 40);
    await oferta(m, respondio, 'vencida', 30);
    await oferta(m, respondio, 'rechazada', 20);
    await oferta(m, respondio, 'vencida', 10);
    await oferta(m, respondio, 'retirada', 5);
    const pocas = await conductor(m);
    await oferta(m, pocas, 'vencida', 10);
    await oferta(m, pocas, 'vencida', 5);
    const ocupado = await conductor(m);
    for (const min of [30, 20, 10]) await oferta(m, ocupado, 'vencida', min);
    await q(
      m,
      "INSERT INTO conductor_ocupacion (conductor_id, tipo, pedidos) VALUES (?, 'comida', 1)",
      ocupado.id,
    );

    expect(
      await desconectarSinRespuesta(undefined, m.DB, [respondio.id, pocas.id, ocupado.id]),
    ).toEqual([]);
    for (const x of [respondio, pocas, ocupado]) expect(await conectado(m, x.id)).toBe(1);
  });

  it('el reparto lo hace solo al vencer la tercera oferta', async () => {
    const m = mundo();
    const c = await conductor(m);
    await oferta(m, c, 'vencida', 20);
    await oferta(m, c, 'vencida', 10);
    // La tercera vence ahora (expira hace un segundo y sigue «ofrecida»).
    await oferta(m, c, 'ofrecida', 0);
    await repartirOperaciones(undefined, m.DB, (async () => new Response('{}')) as never);
    expect(await conectado(m, c.id)).toBe(0);
    expect(OFERTAS_SIN_RESPUESTA_SEGUIDAS).toBe(3);
  });
});

describe('C-CUENTAS-TRABADAS: la lista con el motivo exacto, desde cuándo y su alerta', () => {
  it('detecta cada motivo y no toca al que trabaja bien', async () => {
    const m = mundo();
    const bien = await conductor(m);
    const sinAvisos = await conductor(m, { aparato: false });
    const nunca = await conductor(m, { ubicacion: null });
    const ausente = await conductor(m, { ubicacion: '-5 days' });
    const ciego = await conductor(m);
    for (const min of [30, 20, 10]) await oferta(m, ciego, 'vencida', min);
    const todos = [bien, sinAvisos, nunca, ausente, ciego].map((x) => x.id);

    const t = await detectarTrabadas(m.DB, todos);
    const de = (x: { id: string }) =>
      t
        .filter((y) => y.conductorId === x.id)
        .map((y) => y.motivo)
        .sort();
    expect(de(bien)).toEqual([]);
    expect(de(sinAvisos)).toEqual(['sin_avisos']);
    expect(de(nunca)).toEqual(['nunca_conectado']);
    expect(de(ausente)).toEqual(['sin_conectarse']);
    expect(de(ciego)).toEqual(['ofertas_sin_respuesta']);
    // «Desde cuándo»: la primera oferta de la racha.
    const racha = t.find((y) => y.conductorId === ciego.id);
    expect(racha?.desde).toBeTruthy();
  });

  it('el viaje a medias de horas sale aunque el conductor ya no «pueda trabajar»', async () => {
    const m = mundo();
    const c = await conductor(m);
    const op = await oferta(m, c, 'rechazada', 300);
    await q(
      m,
      "UPDATE operaciones SET conductor_id = ?, vehiculo_id = ?, estado_general = 'asignada', ultima_clave = 'prueba-trabado' WHERE id = ?",
      c.id,
      c.vehiculo,
      op,
    );
    await q(
      m,
      "UPDATE operaciones SET actualizado_en = datetime('now', '-4 hours') WHERE id = ?",
      op,
    );
    const t = await detectarTrabadas(m.DB, []);
    expect(t).toEqual([
      expect.objectContaining({ conductorId: c.id, motivo: 'viaje_trabado', referencia: op }),
    ]);
  });

  it('el canario abre lo nuevo, cierra lo resuelto y alerta una vez por conductor y día', async () => {
    const m = mundo();
    const a = await conductor(m, { aparato: false });
    const b = await conductor(m, { ubicacion: null });
    const env = { DB: m.DB } as never;

    const primera = await revisarCuentasTrabadas(
      env,
      m.DB,
      await detectarTrabadas(m.DB, [a.id, b.id]),
    );
    expect(primera).toMatchObject({ nuevas: 2, resueltas: 0, alertados: 2 });
    // Otra hora igual: nada nuevo, ninguna alerta, ninguna escritura de filas.
    const segunda = await revisarCuentasTrabadas(
      env,
      m.DB,
      await detectarTrabadas(m.DB, [a.id, b.id]),
    );
    expect(segunda).toMatchObject({ nuevas: 0, resueltas: 0, alertados: 0 });

    // «a» registra su celular: se cierra sola.
    await q(
      m,
      "INSERT INTO dispositivos (token, usuario_id, plataforma, activo, app) VALUES ('ExponentPushToken[nuevo]', ?, 'android', 1, 'repartidor')",
      a.id,
    );
    const tercera = await revisarCuentasTrabadas(
      env,
      m.DB,
      await detectarTrabadas(m.DB, [a.id, b.id]),
    );
    expect(tercera).toMatchObject({ resueltas: 1 });

    const lista = await listarCuentasTrabadas(m.DB);
    expect(lista.map((x) => x.conductorId)).toEqual([b.id]);
    expect(lista[0]?.motivos.map((x) => x.motivo)).toEqual(['nunca_conectado']);
    // El Gerente de otra ciudad no lo ve.
    expect(await listarCuentasTrabadas(m.DB, { zonas: ['VE-BOL-GUAYANA'] })).toEqual([]);
    expect((await listarCuentasTrabadas(m.DB, { zonas: [ZONA] })).length).toBe(1);
  });

  it('«Volver a revisar» a uno solo cierra lo que ya no lo traba', async () => {
    const m = mundo();
    const c = await conductor(m, { aparato: false });
    await revisarCuentasTrabadas(undefined, m.DB, await detectarTrabadas(m.DB, [c.id]));
    expect((await listarCuentasTrabadas(m.DB)).length).toBe(1);
    // Sin «puede trabajar» (cuenta de prueba sin papeles): la revisión de uno lo saca de la lista.
    expect(await revisarConductor(m.DB, c.id)).toEqual([]);
    expect(await listarCuentasTrabadas(m.DB)).toEqual([]);
  });
});

describe('C-CUENTAS-TRABADAS: el número del menú, la lista del equipo y la del Gerente', () => {
  it('el menú cuenta las trabadas (rojo si una hace esperar pasajeros) y solo lo ve el equipo', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    const sinAvisos = await conductor(m, { aparato: false });
    await revisarCuentasTrabadas(undefined, m.DB, await detectarTrabadas(m.DB, [sinAvisos.id]));
    // C-TRABADAS-AUTO: el menú cuenta SOLO lo que necesita a una persona. Sin celular confirmado por
    // WhatsApp y sin la app con avisos no hay por dónde avisarle solo: pasa a una persona de una vez.
    const env = { DB: m.DB, ...m.extra } as unknown as Env;
    const seguir = (horas = 0) =>
      seguirTrabadas(env, m.DB, { ahora: new Date(Date.now() + horas * 3_600_000) });
    await seguir();
    const menu = async () =>
      ((await m.llamar('GET', '/datos/panel/avisos', undefined, admin.token)).datos.menu ?? []) as {
        clave: string;
        cantidad: number;
        tono: string;
      }[];
    expect((await menu()).find((x) => x.clave === 'stuck-accounts')).toMatchObject({
      cantidad: 1,
      tono: 'trabajo',
    });
    const ciego = await conductor(m);
    for (const min of [30, 20, 10]) await oferta(m, ciego, 'vencida', min);
    await revisarCuentasTrabadas(
      undefined,
      m.DB,
      await detectarTrabadas(m.DB, [sinAvisos.id, ciego.id]),
    );
    // Las ofertas vencidas solas quedan en observación, sin aviso.
    await seguir();
    expect((await menu()).find((x) => x.clave === 'stuck-accounts')).toMatchObject({ cantidad: 1 });
    // Si la señal persiste 48 horas se revisa sin contactar por suposición.
    await seguir(25);
    await seguir(50);
    expect((await menu()).find((x) => x.clave === 'stuck-accounts')).toMatchObject({
      cantidad: 2,
      tono: 'urgente',
    });

    const lista = await m.llamar('GET', '/datos/admin/cuentas-trabadas', undefined, admin.token);
    expect(lista.estado).toBe(200);
    expect(
      (lista.datos.cuentas as { conductorId: string }[]).map((x) => x.conductorId).sort(),
    ).toEqual([sinAvisos.id, ciego.id].sort());

    // «Desconectarlo» desde el panel: deja de tragarse ofertas y queda en la auditoría.
    const fuera = await m.llamar(
      'POST',
      `/datos/admin/repartidores/${ciego.id}/trabada/desconectar`,
      undefined,
      admin.token,
    );
    expect(fuera.estado).toBe(200);
    expect(await conectado(m, ciego.id)).toBe(0);

    // Quien no es del equipo no ve la lista (el Gerente la ve por /agent/team/stuck, limitada a su
    // ciudad con listarCuentasTrabadas({ zonas }), probado arriba).
    const cualquiera = await m.cuenta('repartidor', 'Otro Conductor');
    const nada = await m.llamar(
      'GET',
      '/datos/admin/cuentas-trabadas',
      undefined,
      cualquiera.token,
    );
    expect(nada.estado).toBe(403);
  });
});

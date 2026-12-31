import { afterEach, describe, expect, it } from 'vitest';
import { usarModeloCamila } from '../camila/modelo';
import { usarTransporteCorreo } from '../correo';
import type { Env } from '../env';
import { escenario } from '../pruebas/casosMundo';
import { EL_VIGIA } from '../pruebas/comidaVe';
import { cerrarViajeSinEmpezar } from '../rutas/cuentasTrabadas';
import { olvidarSegundoFactor } from '../segundoFactor';
import { buscarAfectados, consultar } from './consultas';
import { horaDe } from './hora';

/**
 * C-CASOS-HORA-CIUDAD (31 dic 2026) — todos los países. Lo que Camila le contesta sola a una gerencia sobre
 * una cuenta dice la hora de esa ciudad, no la universal, y no le carga a soporte un viaje que cerró el Gerente.
 */
afterEach(() => {
  usarTransporteCorreo(null);
  usarModeloCamila(null);
  olvidarSegundoFactor();
});
const VIAJE = 'abc123de-viaje';

async function conViaje() {
  const e = await escenario();
  const c = await e.m.conductor('Zafiro Conductora');
  const cliente = await e.m.e.m.cuenta('cliente', 'Pasajero Ejemplo');
  const db = e.m.DB;
  await db.batch([
    db
      .prepare(
        "INSERT INTO vehiculos (id, conductor_id, tipo, placa, estado) VALUES ('ve1', ?, 'moto', 'AB1C', 'aprobado')",
      )
      .bind(c.id),
    db
      .prepare(
        "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, vehiculo_id, zona_id, estado_general, creado_en) VALUES (?, 'moto', 'viaje_pasajero', ?, ?, 've1', ?, 'asignada', '2026-12-29 01:30:00')",
      )
      .bind(VIAJE, cliente.id, c.id, EL_VIGIA.id),
    db
      .prepare(
        `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion,
           destino_lat, destino_lng, destino_direccion, pin_recogida, metodo_pago)
         VALUES (?, 'conductor_llego', 'conductor', 'k', 8.6, -71.6, 'A', 8.7, -71.7, 'B', '1234', 'efectivo')`,
      )
      .bind(VIAJE),
    db.prepare("UPDATE repartidores SET ubicacion_en = '2026-12-29 02:15:00'"),
    db
      .prepare(
        "INSERT INTO dispositivos (token, usuario_id, app, plataforma, version, visto_en) VALUES ('tk', ?, 'repartidor', 'android', '1', '2026-12-29 02:20:00')",
      )
      .bind(c.id),
    db
      .prepare(
        "INSERT INTO retiros_pago_movil (id, conductor_id, zona_id, pais, monto, moneda, banco, cedula, telefono, creado_en) VALUES ('r1', ?, ?, 'VE', 200, 'USD', '0108', 'V12345678', '04140000000', '2026-12-29 01:40:00')",
      )
      .bind(c.id, EL_VIGIA.id),
    db
      .prepare(
        "INSERT INTO pedidos_reemplazo (id, conductor_id, clave, motivo, vence_en) VALUES ('p1', ?, 'licencia', 'Borrosa', '2026-12-29 01:00:00')",
      )
      .bind(c.id),
  ]);
  const [p] = await buscarAfectados(db, 'Zafiro Conductora', { zonas: [EL_VIGIA.id] });
  if (!p) throw new Error('no aparece');
  const dice = async (i: 'es' | 'en') =>
    (await consultar(db, p, ['viajes', 'cuenta', 'retiros', 'identidad'], i))
      .flatMap((h) => h.lineas)
      .join('\n');
  return { e, db, c, dice };
}

describe('C-CASOS-HORA-CIUDAD: la hora de su ciudad y quién cerró el viaje', () => {
  it('el viaje, la señal, la app y el retiro salen con la hora de la ciudad', async () => {
    const { dice } = await conViaje();
    const es = await dice('es');
    expect(es).toMatch(/Viaje ABC123 \(moto\) del 28 dic.*9:30 p/);
    expect(es).toMatch(/última ubicación recibida: 28 dic.*10:15 p/);
    expect(es).toMatch(/vista por última vez el 28 dic.*10:20 p/);
    expect(es).toMatch(/Retiro del 28 dic.*9:40 p/);
    expect(es).toMatch(/Pedido de nuevo: licencia.*vence el 28 dic/);
    const en = await dice('en');
    expect(en).toMatch(/on Dec 28.*9:30/);
    for (const t of [es, en]) expect(t).not.toMatch(/\d{4}-\d\d-\d\d|0[12]:\d\d|\.\./);
  });

  it('en qué va su caso también sale con la hora de la ciudad', async () => {
    const { e, db } = await conViaje();
    await e.abrir();
    await db.prepare("UPDATE casos_soporte SET movido_en = '2026-12-29 01:30:00'").run();
    const r = await e.m.como(e.ana.cookie, 'POST', 'cases/ask', { texto: '¿Cómo va el caso C-1?' });
    const { respuesta } = r.datos as { respuesta: string };
    expect(respuesta).toMatch(/último movimiento: 28 dic.*9:30 p/);
    expect(respuesta).not.toMatch(/universal|\.\./);
  });

  it('el borrador para el equipo lee un solo reloj, el de la ciudad', async () => {
    const { e, db } = await conViaje();
    // Lo de antes en la conversación; la pregunta nueva es la que espera respuesta.
    await db.prepare("UPDATE casos_soporte_publico SET creado_en = '2026-12-29 01:30:00'").run();
    await e.escribe(1, '¿Hay novedades?');
    e.modelo(e.entrega());
    await e.vuelta();
    const visto = e.vistos.at(-1) ?? '';
    expect(visto).toMatch(/28 dic 2026, 9:30.{1,3}p.{1,3}m\.\]/);
    expect(visto).toMatch(/Hoy es \d{1,2} \S+ \d{4}, .{5,14}\(hora de esa ciudad\)/);
    expect(visto).not.toMatch(/hora universal/);
  });

  it('sin la zona horaria de la ciudad dice que es la universal', async () => {
    const { db } = await conViaje();
    expect((await horaDe(db, 'no-existe'))('2026-12-29 01:30:00')).toMatch(/1:30 a.*\(UTC\)$/);
  });

  it.each([
    [true, 'porque el viaje sí se hizo'],
    [false, 'porque estaba trabado'],
  ])('un viaje cerrado a mano no dice que lo cerró soporte (hecho: %s)', async (hecho, motivo) => {
    const { db, c, dice } = await conViaje();
    await cerrarViajeSinEmpezar({ DB: db } as Env, db, {
      operacionId: VIAJE,
      actorId: c.id,
      hecho,
      zonaId: EL_VIGIA.id,
    });
    expect(await dice('es')).toContain(motivo);
    expect(await dice('es')).not.toMatch(/soporte/);
    expect(await dice('en')).not.toMatch(/soporte|support/);
  });
});

import { describe, expect, it } from 'vitest';
import { abrirCaracas, conductorListoVe, escenarioVe, pedirMotoVe } from './pruebas/motoVe';
import {
  AJUSTES_LLAMADO_DE_FABRICA,
  enRojo,
  guardarAjustesLlamado,
  resumenLlamados,
  vueltaLlamadoConectarse,
} from './llamadoConectarse';

/**
 * 0.5b-2 (30 nov 2026) — todos los países. Con la ciudad en rojo (pedidos buscando conductor y pocos
 * libres), se llama a conectarse a quien podría recibirlos y no está conectado: una vez cada tantas
 * horas, nunca a quien lo apagó en su perfil, solo en el horario, y se mide quién se conectó por el
 * aviso. Comprobado en ROJO: sin el tope de horas se le llama en cada vuelta; sin la baja se le llama
 * igual.
 */
const TODO_EL_DIA = { ...AJUSTES_LLAMADO_DE_FABRICA, horaDesde: 0, horaHasta: 24 };

async function escenario() {
  const e = await escenarioVe();
  expect((await abrirCaracas(e)).estado).toBe(201);
  const c = await conductorListoVe(e, 100);
  // Se desconecta: podría recibir moto con solo abrir Driver.
  expect((await c.yo('POST', '/datos/repartidor/conectar', { conectado: false })).estado).toBe(200);
  // Dos pedidos de moto buscando conductor (dos pasajeros) y ningún conductor libre: rojo.
  await pedirMotoVe(e, 'efectivo');
  const otro = await e.m.cuenta('cliente', 'Otra Pasajera');
  await pedirMotoVe({ ...e, cliente: otro }, 'efectivo');
  await guardarAjustesLlamado(e.m.DB, TODO_EL_DIA);
  const llamados = () =>
    e.m.DB.prepare('SELECT * FROM llamados_conectarse WHERE conductor_id = ?')
      .bind(c.rep.id)
      .all<{ conectado_en: string | null }>()
      .then((r) => r.results);
  return { e, c, llamados };
}

describe('0.5b-2 · llamado a conectarse cuando la ciudad está en rojo', () => {
  it('rojo con la misma cuenta de demanda y oferta', () => {
    expect(enRojo(TODO_EL_DIA, 2, 0)).toBe(true);
    expect(enRojo(TODO_EL_DIA, 2, 1)).toBe(true);
    expect(enRojo(TODO_EL_DIA, 3, 2)).toBe(false);
    expect(enRojo(TODO_EL_DIA, 1, 0)).toBe(false);
  });

  it('C-REPARTO-SIN-ESPERAS: si uno de los viajes que esperan es suyo, no se le dice que hay mucha demanda', async () => {
    const { e, c, llamados } = await escenario();
    await e.m.DB.prepare(
      "UPDATE operaciones SET cliente_id = ? WHERE id = (SELECT id FROM operaciones WHERE estado_general = 'buscando' LIMIT 1)",
    )
      .bind(c.rep.id)
      .run();
    const r = await vueltaLlamadoConectarse({} as never, e.m.DB);
    expect(r.zonasEnRojo).toHaveLength(1);
    expect(await llamados()).toHaveLength(0);
  });

  it('llama al conductor desconectado una vez, con su aviso, y no lo repite en la vuelta siguiente', async () => {
    const { e, c, llamados } = await escenario();
    const r = await vueltaLlamadoConectarse({} as never, e.m.DB);
    expect(r.llamados).toBe(1);
    expect(r.zonasEnRojo.length).toBe(1);
    expect((await vueltaLlamadoConectarse({} as never, e.m.DB)).llamados).toBe(0);
    expect(await llamados()).toHaveLength(1);
    const aviso = await e.m.DB.prepare(
      "SELECT titulo_es FROM avisos_enviados WHERE usuario_id = ? AND titulo_es LIKE 'Hay mucha demanda%'",
    )
      .bind(c.rep.id)
      .first();
    expect(aviso).toBeTruthy();
  });

  it('cuenta quién se conectó por el aviso', async () => {
    const { e, c, llamados } = await escenario();
    await vueltaLlamadoConectarse({} as never, e.m.DB);
    expect(
      (
        await c.yo('POST', '/datos/repartidor/conectar', {
          conectado: true,
          lat: 10.4806,
          lng: -66.9036,
        })
      ).estado,
    ).toBe(200);
    expect((await llamados())[0]?.conectado_en).toBeTruthy();
    expect(await resumenLlamados(e.m.DB)).toMatchObject({ hoy: 1, hoyConectados: 1 });
  });

  it('quien lo apaga en su perfil no recibe llamados; fuera del horario tampoco nadie', async () => {
    const { e, c, llamados } = await escenario();
    expect((await c.yo('PUT', '/datos/repartidor/llamados', { recibir: false })).estado).toBe(200);
    expect((await c.yo('GET', '/datos/repartidor/llamados')).datos.recibir).toBe(false);
    expect((await vueltaLlamadoConectarse({} as never, e.m.DB)).llamados).toBe(0);
    await c.yo('PUT', '/datos/repartidor/llamados', { recibir: true });
    await guardarAjustesLlamado(e.m.DB, { ...TODO_EL_DIA, horaDesde: 3, horaHasta: 4 });
    const madrugada = new Date('2026-12-01T12:00:00Z'); // 8 de la mañana en Caracas
    expect((await vueltaLlamadoConectarse({} as never, e.m.DB, madrugada)).llamados).toBe(0);
    expect(await llamados()).toHaveLength(0);
  });
});

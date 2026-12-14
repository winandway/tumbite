import { olvidarPorBase } from './recordarPorBase';
import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas, subirA } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { barraActivacion, regalosAtrasados } from './activacion';
import { faltanDeBarra } from './kycSimple';

/**
 * C-REGALO-AL-APROBAR (10 dic 2026, El Vigía: seis conductores cargados a mano en un día con el regalo
 * encendido). El saldo de arranque llega al quedar aprobado, aunque algún servicio suyo (Comida) ya
 * funcione sin saldo, y la vuelta de cada hora no se tapa con los que todavía no cumplen.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  const e = { m, admin, cliente };
  expect((await abrirCaracas(e)).estado).toBe(201);
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, rep.token);
  expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
  await yo('GET', '/datos/conductor/verificacion');
  await m.DB.prepare(
    "INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en, revisado_en) VALUES (?, 'aprobado', 'kyc/doc', 'kyc/cara', datetime('now', '-2 hours'), datetime('now'))",
  )
    .bind(rep.id)
    .run();
  const v = await yo('POST', '/datos/conductor/vehiculos', {
    tipo: 'moto',
    marca: 'Motos Divoox',
    modelo: 'M150',
    anio: 2023,
    color: 'Negro',
    placa: 'AB123456',
    placaEstado: 'FL',
  });
  const id = v.datos.id as string;
  await subirA(e, `/datos/conductor/vehiculos/${id}/documentos?tipo=registro`, rep.token);
  const aprobarMoto = async () => {
    const cola = await equipo('GET', '/datos/admin/vehiculos?estado=en_revision');
    const fila = cola.datos.vehiculos.find((x: { id: string }) => x.id === id);
    for (const d of fila.documentos)
      await equipo('PUT', `/datos/admin/vehiculos/${id}/documentos/${d.id}`, {
        estado: 'aprobado',
        venceEn: '2030-01-01',
      });
    expect(
      (await equipo('PUT', `/datos/admin/vehiculos/${id}`, { estado: 'aprobado' })).estado,
    ).toBe(200);
  };
  const encender = () =>
    m.DB.prepare(
      `INSERT INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo, tope_diario, encendido_en)
       VALUES (?, 500, 30000, 1, 5000, datetime('now', '-1 day'))`,
    )
      .bind(CCS.id)
      .run();
  const regalo = async () =>
    (
      await m.DB.prepare(
        "SELECT monto FROM cargas_saldo_conductor WHERE conductor_id = ? AND tipo = 'regalo_nuevo'",
      )
        .bind(rep.id)
        .first<{ monto: number }>()
    )?.monto ?? 0;
  /** Comida abierta en su ciudad y aprobada: un servicio que no pide saldo. */
  const conComida = async () => {
    await m.DB.prepare(
      "INSERT OR REPLACE INTO servicios_zona (zona_id, servicio_id, estado) VALUES (?, 'comida', 'disponible')",
    )
      .bind(CCS.id)
      .run();
    await m.DB.prepare(
      "INSERT OR REPLACE INTO habilitaciones (conductor_id, servicio_id, estado) VALUES (?, 'comida', 'aprobada')",
    )
      .bind(rep.id)
      .run();
  };
  return { m, rep, yo, aprobarMoto, encender, regalo, conComida };
}

describe('C-REGALO-AL-APROBAR', () => {
  it('con un servicio que no pide saldo (Comida), al aprobarlo también recibe su saldo', async () => {
    const s = await escenario();
    await s.conComida();
    await s.encender();
    await s.aprobarMoto();
    expect(await s.regalo()).toBe(500);
  });

  it('el tope del día de la ciudad se respeta: lleno, espera; con cupo, entra', async () => {
    const s = await escenario();
    await s.conComida();
    await s.encender();
    await s.m.DB.prepare('UPDATE regalo_conductor_nuevo SET tope_diario = 100 WHERE zona_id = ?')
      .bind(CCS.id)
      .run();
    await s.aprobarMoto();
    expect(await s.regalo()).toBe(0);
  });

  it('con el regalo apagado en su ciudad no se entrega nada', async () => {
    const s = await escenario();
    await s.conComida();
    await s.encender();
    await s.m.DB.prepare('UPDATE regalo_conductor_nuevo SET activo = 0 WHERE zona_id = ?')
      .bind(CCS.id)
      .run();
    await s.aprobarMoto();
    expect(await regalosAtrasados(undefined, s.m.DB)).toEqual([]);
    expect(await s.regalo()).toBe(0);
  });

  it('la vuelta de cada hora no se tapa con 25 cuentas anteriores que todavía no cumplen', async () => {
    const s = await escenario();
    await s.aprobarMoto();
    await s.encender();
    await s.m.DB.prepare(
      "UPDATE regalo_conductor_nuevo SET encendido_en = datetime('now', '-3 days') WHERE zona_id = ?",
    )
      .bind(CCS.id)
      .run();
    for (let i = 0; i < 25; i++)
      await s.m.DB.batch([
        s.m.DB.prepare(
          "INSERT INTO usuarios (id, correo, nombre, rol, idioma, clave_hash, zona_id, creado_en) VALUES (?1, ?1 || '@ejemplo.com', 'Conductor de relleno', 'repartidor', 'es', 'sin-clave', ?2, datetime('now', '-2 days'))",
        ).bind(`relleno-${i}`, CCS.id),
        s.m.DB.prepare('INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?)').bind(
          `relleno-${i}`,
          CCS.id,
        ),
      ]);
    expect((await barraActivacion(s.m.DB, s.rep.id)).listo).toBe(false);
    expect(await regalosAtrasados(undefined, s.m.DB)).toEqual([s.rep.id]);
    expect(await s.regalo()).toBe(500);
  });

  it('mientras le falte otra cosa y su regalo lo espere, no se le manda a recargar saldo', async () => {
    const s = await escenario();
    await s.encender();
    await s.m.DB.prepare(
      "UPDATE regalo_conductor_nuevo SET encendido_en = datetime('now', '-2 days') WHERE zona_id = ?",
    )
      .bind(CCS.id)
      .run();
    const claves = async () =>
      faltanDeBarra(await barraActivacion(s.m.DB, s.rep.id)).map((f) => f.clave);
    expect(await claves()).toContain('vehiculo_aprobado');
    expect(await claves()).not.toContain('saldo');
    // Sin regalo en su ciudad, el saldo se sigue pidiendo.
    await s.m.DB.prepare('UPDATE regalo_conductor_nuevo SET activo = 0').run();
    // C-REGALO-POR-DAR-RECORDADO: «Te falta» lo ve pasado el minuto que se recuerda lo de la ciudad.
    olvidarPorBase(s.m.DB);
    expect(await claves()).toContain('saldo');
  });
});

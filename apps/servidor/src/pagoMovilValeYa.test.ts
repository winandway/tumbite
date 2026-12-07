import { describe, expect, it } from 'vitest';
import { abrirCaracas, cargarPagoMovilVe, conductorListoVe, escenarioVe } from './pruebas/motoVe';
import { cuentaVigente } from './internacional/cuentasCobro';
import { conductoresConPagoMovil } from './operaciones';

/**
 * C-PAGO-MOVIL-VALE-YA (6 dic 2026, emergencia en Venezuela) — todos los países con pago a celular.
 * La espera de 24 h protege contra el robo de la cuenta: solo cuando se REEMPLAZA una cuenta que ya
 * valía. La primera cuenta (o la que reemplaza una pendiente que nunca valió) vale al instante. Las
 * pendientes viejas sin ninguna vigente antes también valen, sin tocar la base a mano.
 */
const CUENTA = {
  clave: 'clave-segura-1',
  tipo: 'pago_movil',
  banco: 'Banco de pruebas',
  titular: 'Conductor Caracas',
  identificador: '0412-0000000 · V-00000000',
};

async function listo() {
  const e = await escenarioVe();
  expect((await abrirCaracas(e)).estado).toBe(201);
  const c = await conductorListoVe(e, 1000);
  const claves = async () =>
    ((await c.yo('GET', '/datos/conductor/que-te-falta')).datos.faltas as { clave: string }[]).map(
      (f) => f.clave,
    );
  const recibe = async () =>
    (await conductoresConPagoMovil(e.m.DB, [c.rep.id], 'VE')).has(c.rep.id);
  return { e, c, claves, recibe };
}

describe('C-PAGO-MOVIL-VALE-YA', () => {
  it('la primera cuenta vale al instante: sin «sin_pago_movil» y el cliente ya puede pagarle', async () => {
    const { c, claves, recibe } = await listo();
    expect(await claves()).toContain('sin_pago_movil');
    const r = await c.yo('POST', '/datos/repartidor/cuentas-cobro', CUENTA);
    expect(r.estado).toBe(201);
    expect(r.datos.cuenta.vigente).toBe(true);
    const k = await claves();
    expect(k).not.toContain('sin_pago_movil');
    expect(k).not.toContain('pago_movil_en_revision');
    expect(await recibe()).toBe(true);
    // Guardarla otra vez (reemplaza una que ya vale) sí espera: pero la de antes nunca se pierde por
    // volver a guardar una pendiente.
  });

  it('guardar de nuevo sobre una pendiente que nunca valió también vale ya', async () => {
    const { e, c, recibe } = await listo();
    // Una pendiente vieja (como las de producción): nunca llegó a valer.
    await e.m.DB.prepare(
      `INSERT INTO cuentas_cobro (id, usuario_id, pais, moneda, tipo, banco, titular, identificador, activa, activa_desde)
       VALUES ('cc-vieja', ?, 'VE', 'VES', 'pago_movil', 'B', 'Conductor Caracas', '04120000000', 1, datetime('now', '+20 hours'))`,
    )
      .bind(c.rep.id)
      .run();
    const r = await c.yo('POST', '/datos/repartidor/cuentas-cobro', CUENTA);
    expect(r.datos.cuenta.vigente).toBe(true);
    expect(await recibe()).toBe(true);
  });

  it('una pendiente vieja sin ninguna vigente antes cuenta como vigente (sin escribir a mano)', async () => {
    const { e, c, claves, recibe } = await listo();
    const pais = await e.m.DB.prepare(
      'SELECT z.pais, z.moneda FROM repartidores d JOIN zonas z ON z.id = d.zona_id WHERE d.usuario_id = ?',
    )
      .bind(c.rep.id)
      .first<{ pais: string; moneda: string }>();
    // Guardada tres veces con la regla vieja: dos desactivadas (nunca valieron) y la última pendiente.
    await e.m.DB.batch([
      e.m.DB.prepare(
        `INSERT INTO cuentas_cobro (id, usuario_id, pais, moneda, tipo, banco, titular, identificador, activa, activa_desde, creado_en)
         VALUES ('cc-1', ?1, ?2, ?3, 'pago_movil', 'B', 'Conductor Caracas', '04120000001', 0, datetime('now', '+22 hours'), datetime('now', '-2 hours'))`,
      ).bind(c.rep.id, pais!.pais, pais!.moneda),
      e.m.DB.prepare(
        `INSERT INTO cuentas_cobro_historial (id, cuenta_id, usuario_id, cambio, creado_en)
         VALUES ('h-1', 'cc-1', ?1, 'desactivada por una cuenta nueva', datetime('now', '-1 hours'))`,
      ).bind(c.rep.id),
      e.m.DB.prepare(
        `INSERT INTO cuentas_cobro (id, usuario_id, pais, moneda, tipo, banco, titular, identificador, activa, activa_desde, creado_en)
         VALUES ('cc-2', ?1, ?2, ?3, 'pago_movil', 'B', 'Conductor Caracas', '04120000002', 1, datetime('now', '+23 hours'), datetime('now', '-1 hours'))`,
      ).bind(c.rep.id, pais!.pais, pais!.moneda),
    ]);
    expect(await claves()).not.toContain('sin_pago_movil');
    expect(await claves()).not.toContain('pago_movil_en_revision');
    expect(await recibe()).toBe(true);
    expect((await cuentaVigente(e.m.DB, c.rep.id, pais!.pais, pais!.moneda))?.id).toBe('cc-2');
    const lista = await c.yo('GET', '/datos/repartidor/cuentas-cobro');
    expect(lista.datos.cuentas.find((x: { id: string }) => x.id === 'cc-2').vigente).toBe(true);
  });

  it('reemplazar una cuenta que ya valía sigue esperando 24 h, y Driver dice «en revisión», nunca «solo efectivo»', async () => {
    const { c, claves, recibe } = await listo();
    await cargarPagoMovilVe(c);
    expect(await recibe()).toBe(true);
    const r = await c.yo('POST', '/datos/repartidor/cuentas-cobro', {
      ...CUENTA,
      identificador: '0414-1111111 · V-00000000',
    });
    expect(r.estado).toBe(201);
    expect(r.datos.cuenta.vigente).toBe(false);
    expect(await recibe()).toBe(false);
    const k = await claves();
    expect(k).toContain('pago_movil_en_revision');
    expect(k).not.toContain('sin_pago_movil');
  });
});

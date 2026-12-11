import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { avisosSuperadmin } from './campana';
import { encenderRegalosDeFabrica } from './regalosCiudadNueva';
import { avisarRegalosAl80, decidirTope, type EstadoPrograma } from './topeRegalosZona';

/**
 * C-REGALOS-TOPE-ZONA (9 dic 2026, orden de Richard por Gerencia, tras los 5 USD de Guayana) — todos
 * los países, por zona. Encender o subir un regalo de zona lo firma SOLO el dueño, con su motivo en la
 * auditoría; una zona en dólares no pasa de 100 USD de presupuesto ni de 25 USD al día sin esa firma;
 * al 80 % gastado avisa la campana; las ciudades nuevas y la activación de una zona ya no encienden
 * regalos solas. Comprobado en rojo: sin la compuerta en las rutas, el admin común enciende el regalo
 * del conductor con 300 USD y la prueba lo nombra.
 */

const Z = 'PR-TOPE-ZONA';
const ZB = 'PR-TOPE-VES';

async function preparar() {
  const m = mundo();
  for (const [id, moneda] of [
    [Z, 'USD'],
    [ZB, 'VES'],
  ])
    await m.DB.prepare(
      'INSERT INTO zonas (id, nombre, pais, moneda, lat, lng, radio_km, activa) VALUES (?, ?, ?, ?, 8.6, -71.6, 20, 1)',
    )
      .bind(id, `Ciudad ${id}`, 'VE', moneda)
      .run();
  const comun = await m.cuenta('admin', 'Soporte equipo');
  const dueno = await m.cuenta('admin', 'Soporte dueño');
  await m.hacerDueno(dueno.id);
  const conductor = (token: string, d: Record<string, unknown>, zona = Z) =>
    m.llamar(
      'PUT',
      `/datos/admin/regalo-conductor-nuevo/${zona}`,
      { monto: 500, presupuesto: 2000, topeDiario: 500, vigenciaDias: 30, activo: true, ...d },
      token,
    );
  const cliente = (token: string, d: Record<string, unknown>) =>
    m.llamar(
      'PUT',
      '/datos/admin/saldo-regalos/reglas',
      {
        tipo: 'bienvenida',
        zonaId: Z,
        monto: 500,
        vigenciaDias: 30,
        encendida: true,
        presupuesto: 2000,
        topeDiario: 500,
        ...d,
      },
      token,
    );
  const activo = async () =>
    Number(
      (
        await m.DB.prepare('SELECT activo FROM regalo_conductor_nuevo WHERE zona_id = ?')
          .bind(Z)
          .first<{ activo: number }>()
      )?.activo ?? 0,
    );
  return { m, comun, dueno, conductor, cliente, activo };
}

const usd = (o: Partial<EstadoPrograma> = {}): EstadoPrograma => ({
  activo: true,
  monto: 500,
  presupuesto: 2000,
  diario: 500,
  moneda: 'USD',
  ...o,
});

describe('C-REGALOS-TOPE-ZONA: la regla', () => {
  it('encender pide firma; apagar o dejarlo igual, no', () => {
    expect(decidirTope(null, usd(), []).motivos).toEqual(['enciende']);
    expect(decidirTope(usd({ activo: false }), usd(), []).firma).toBe(true);
    expect(decidirTope(usd(), usd({ activo: false }), []).firma).toBe(false);
    expect(decidirTope(usd(), usd(), []).firma).toBe(false);
    expect(decidirTope(usd(), usd({ presupuesto: 1000, diario: 200 }), []).firma).toBe(false);
  });

  it('subir el presupuesto, el tope del día o el monto pide firma; quitar el tope del día cuenta como subirlo', () => {
    expect(decidirTope(usd(), usd({ presupuesto: 3000 }), []).motivos).toEqual([
      'sube_presupuesto',
    ]);
    expect(decidirTope(usd(), usd({ diario: 600 }), []).motivos).toEqual(['sube_diario']);
    expect(decidirTope(usd(), usd({ diario: null }), []).motivos).toEqual(['sube_diario']);
    expect(decidirTope(usd(), usd({ monto: 600 }), []).motivos).toEqual(['sube_monto']);
  });

  it('la zona en dólares no pasa de 100 USD ni de 25 USD al día, sumando sus programas encendidos', () => {
    const otros = [
      usd({ presupuesto: 9000, diario: 2000 }),
      usd({ activo: false, presupuesto: 99999 }),
    ];
    // Sin cambio propio, pero la suma pasa: firma.
    expect(decidirTope(usd(), usd(), otros).motivos).toEqual(['zona_presupuesto']);
    expect(
      decidirTope(usd({ presupuesto: 1000 }), usd({ presupuesto: 1000, diario: 600 }), otros)
        .motivos,
    ).toEqual(['sube_diario', 'zona_diario']);
    // Justo en el tope: no pide firma.
    expect(decidirTope(usd(), usd({ presupuesto: 1000, diario: 500 }), otros).firma).toBe(false);
    // Una zona en bolívares no suma contra el tope en dólares (solo cuenta encender y subir).
    expect(
      decidirTope(usd({ moneda: 'VES' }), usd({ moneda: 'VES', presupuesto: 9_999_999 }), [])
        .motivos,
    ).toEqual(['sube_presupuesto']);
  });
});

describe('C-REGALOS-TOPE-ZONA: las rutas', () => {
  it('el admin común NO enciende el regalo del conductor: 403 y nada se guarda', async () => {
    const p = await preparar();
    const r = await p.conductor(p.comun.token, { presupuesto: 30000, topeDiario: 5000 });
    expect(r.estado, JSON.stringify(r.datos)).toBe(403);
    expect(r.datos.codigo).toBe('firma_dueno');
    expect(await p.activo()).toBe(0);
  });

  it('el dueño firma con su motivo y queda en la auditoría con su nombre', async () => {
    const p = await preparar();
    const sin = await p.conductor(p.dueno.token, {});
    expect(sin.estado).toBe(422);
    expect(sin.datos.codigo).toBe('motivo_dueno');
    expect(await p.activo()).toBe(0);
    const con = await p.conductor(p.dueno.token, { motivo: 'Apertura de la campaña de diciembre' });
    expect(con.estado, JSON.stringify(con.datos)).toBe(200);
    expect(await p.activo()).toBe(1);
    const a = await p.m.DB.prepare(
      "SELECT a.actor_id, a.despues_json, u.nombre FROM auditoria_admin a JOIN usuarios u ON u.id = a.actor_id WHERE a.accion = 'regalo_tope_firma'",
    ).first<{ actor_id: string; despues_json: string; nombre: string }>();
    expect(a?.actor_id).toBe(p.dueno.id);
    expect(a?.nombre).toBe('Soporte dueño');
    expect(JSON.parse(a?.despues_json ?? '{}')).toMatchObject({
      programa: 'conductor_nuevo',
      zonaId: Z,
      motivo: 'Apertura de la campaña de diciembre',
      motivos: ['enciende'],
    });
  });

  it('apagar o bajar lo hace cualquiera del equipo, sin firma', async () => {
    const p = await preparar();
    expect((await p.conductor(p.dueno.token, { motivo: 'Campaña de prueba' })).estado).toBe(200);
    expect((await p.conductor(p.comun.token, { presupuesto: 1000 })).estado).toBe(200);
    expect((await p.conductor(p.comun.token, { activo: false })).estado).toBe(200);
    expect(await p.activo()).toBe(0);
  });

  it('la regla de bienvenida del cliente lleva la misma compuerta, y suma con el conductor contra el tope de la zona', async () => {
    const p = await preparar();
    expect((await p.cliente(p.comun.token, {})).estado).toBe(403);
    expect((await p.cliente(p.dueno.token, { motivo: 'Bienvenida de clientes' })).estado).toBe(200);
    expect(
      (await p.conductor(p.dueno.token, { presupuesto: 8000, motivo: 'Conductores' })).estado,
    ).toBe(200);
    // 20 + 80 = 100 USD: en el tope. Subir el cliente a 30 USD ya pasa y pide firma.
    const r = await p.cliente(p.comun.token, { presupuesto: 2000, topeDiario: 500 });
    expect(r.estado).toBe(200);
    expect((await p.cliente(p.comun.token, { presupuesto: 3000 })).estado).toBe(403);
  });

  it('los cupos de campaña y el regalo de los negocios también la llevan', async () => {
    const p = await preparar();
    const cupo = await p.m.llamar(
      'PUT',
      `/datos/admin/campana-cupos/${Z}/clientes`,
      { monto: 500, cupo: 10, vigenciaDias: 30, encendido: true },
      p.comun.token,
    );
    expect(cupo.estado).toBe(403);
    const com = await p.m.llamar(
      'PUT',
      `/datos/admin/regalo-comercio-nuevo/${Z}`,
      { monto: 500, presupuesto: 1000, topeDiario: 500, vigenciaDias: 30, activo: true },
      p.comun.token,
    );
    expect(com.estado).toBe(403);
  });

  it('el panel ve los programas de la zona con lo gastado y si quien mira es el dueño', async () => {
    const p = await preparar();
    await p.conductor(p.dueno.token, { motivo: 'Campaña de prueba' });
    const r = await p.m.llamar('GET', '/datos/admin/regalos-zona', undefined, p.comun.token);
    expect(r.estado).toBe(200);
    expect(r.datos.dueno).toBe(false);
    expect(r.datos.tope).toEqual({ moneda: 'USD', presupuesto: 10000, diario: 2500 });
    expect(r.datos.programas).toContainEqual(
      expect.objectContaining({ programa: 'conductor_nuevo', zonaId: Z, activo: true, gastado: 0 }),
    );
    const d = await p.m.llamar('GET', '/datos/admin/regalos-zona', undefined, p.dueno.token);
    expect(d.datos.dueno).toBe(true);
  });
});

describe('C-REGALOS-TOPE-ZONA: nada se enciende solo, y la campana avisa al 80 %', () => {
  it('una ciudad nueva nace con sus regalos preparados pero APAGADOS y dentro del tope', async () => {
    const p = await preparar();
    // La excepción escrita es Venezuela (C-REGALO-VENEZUELA); en los demás países sigue la regla.
    await p.m.DB.prepare("UPDATE zonas SET pais = 'PR' WHERE id = ?").bind(Z).run();
    await encenderRegalosDeFabrica({ REGALOS_CIUDAD_NUEVA: '1' }, p.m.DB, Z, null);
    const fila = await p.m.DB.prepare(
      `SELECT (SELECT SUM(encendida) FROM saldo_reglas_regalo WHERE zona_id = ?1) +
              (SELECT SUM(activo) FROM regalo_conductor_nuevo WHERE zona_id = ?1) +
              (SELECT SUM(activo) FROM regalo_comercio_nuevo WHERE zona_id = ?1) AS encendidos,
              (SELECT SUM(presupuesto) FROM saldo_reglas_regalo WHERE zona_id = ?1) +
              (SELECT SUM(presupuesto) FROM regalo_conductor_nuevo WHERE zona_id = ?1) +
              (SELECT SUM(presupuesto) FROM regalo_comercio_nuevo WHERE zona_id = ?1) AS total`,
    )
      .bind(Z)
      .first<{ encendidos: number; total: number }>();
    expect(fila).toEqual({ encendidos: 0, total: 10000 });
  });

  it('al 80 % gastado deja UN aviso en la campana del superadmin', async () => {
    const p = await preparar();
    await p.conductor(p.dueno.token, { presupuesto: 1000, motivo: 'Campaña de prueba' });
    const repartidor = await p.m.cuenta('repartidor', 'Conductor prueba');
    await p.m.DB.prepare(
      `INSERT INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo, autor_id)
       VALUES ('c1', ?, ?, 'VE', 'USD', 800, 'regalo_nuevo', 'Regalo de arranque de Divoox', ?)`,
    )
      .bind(repartidor.id, Z, p.dueno.id)
      .run();
    expect(await avisarRegalosAl80(p.m.DB)).toBe(1);
    expect(await avisarRegalosAl80(p.m.DB)).toBe(0);
    const avisos = await avisosSuperadmin(p.m.DB, null);
    expect(avisos.filter((a) => a.tipo === 'regalo')).toHaveLength(1);
  });
});

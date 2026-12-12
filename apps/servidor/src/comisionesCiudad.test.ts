import { describe, expect, it } from 'vitest';
import {
  type ClaveComision,
  type PoliticaFinanciera,
  comisionQueRige,
  politicasQueReemplaza,
  porcentajeAPb,
  prioridadNueva,
  grupoComision,
  revisionDelMercado,
} from '@tumbite/compartido';
import { comisionDelComercio } from './comisionComercio';
import { ciudadesSinComision, saludComisionComercios } from './saludComisionComercios';
import { comisionConductor } from './finanzas/conductor';
import { reglaComisionRestaurante } from './internacional/pagoComida';
import { mundoPago } from './pruebas/pagoComidaVe';

/**
 * C-COMISIONES-POR-CIUDAD (11 dic 2026, Richard): «Comisiones por ciudad» escribe las MISMAS reglas
 * que cobran, por las rutas de siempre. Lo que la pantalla dice que rige es lo que se cobra.
 */
const NOTA = 'Revisión legal de prueba de las comisiones';
const ZONA = 'VE-MER-ELVIGIA';
type Listada = PoliticaFinanciera & { revisionLegalNota: string };

async function mundo() {
  // Sin la regla en 0 % del mundo de comida: aquí se prueba qué rige cuando no hay ninguna.
  const w = await mundoPago(true, { sinReglaComercio: true });
  const { m, admin } = w.e;
  const leer = async () => {
    const r = await m.llamar('GET', '/datos/admin/finanzas/politicas', undefined, admin.token);
    return r.datos as unknown as { politicas: Listada[]; ahora: string };
  };
  const crear = (
    servicio: string,
    tipoCuenta: string,
    ciudad: string | null,
    pb: number,
    prioridad = 0,
  ) =>
    m.llamar(
      'POST',
      '/datos/admin/finanzas/politicas',
      {
        nombre: `Comisión de prueba ${servicio}`,
        servicio,
        tipoCuenta,
        pais: 'VE',
        ciudad,
        modalidad: 'prepago',
        moneda: 'USD',
        regla: { tipo: 'porcentaje', pb },
        prioridad,
        motivo: 'Orden de prueba',
        revisionLegalAprobada: true,
        revisionLegalNota: NOTA,
      },
      admin.token,
    );
  /** Lo mismo que hace la pantalla al tocar «Guardar». */
  async function guardar(clave: ClaveComision, ciudad: string | null, pb: number | null) {
    const { politicas, ahora } = await leer();
    const d = { clave, pais: 'VE', ciudad, moneda: 'USD', en: ahora };
    const anteriores = politicasQueReemplaza(politicas, d);
    if (pb !== null) {
      const g = grupoComision(clave);
      const r = await crear(g.servicio, g.tipoCuenta, ciudad, pb, prioridadNueva(anteriores, d));
      expect(r.estado).toBe(201);
    }
    for (const p of anteriores) {
      const r = await m.llamar(
        'POST',
        `/datos/admin/finanzas/politicas/${p.id}/cerrar`,
        { motivo: 'Cambio desde Comisiones por ciudad' },
        admin.token,
      );
      expect(r.estado).toBe(200);
    }
  }
  const rige = async (clave: ClaveComision, ciudad: string | null) => {
    const { politicas, ahora } = await leer();
    return comisionQueRige(politicas, { clave, pais: 'VE', ciudad, moneda: 'USD', en: ahora });
  };
  const cobraMoto = async (ciudad: string) =>
    (
      await comisionConductor(m.DB, {
        servicio: 'ride',
        pais: 'VE',
        ciudad,
        moneda: 'USD',
        valor: 1000,
      })
    )?.monto;
  const cobraComercio = async () =>
    (await reglaComisionRestaurante(m.DB, { pais: 'VE', moneda: 'USD', rid: w.r.rid }))?.regla;
  return { w, m, leer, crear, guardar, rige, cobraMoto, cobraComercio };
}

describe('C-COMISIONES-POR-CIUDAD', () => {
  it('conductores: general del país, propia de la ciudad y volver al general', async () => {
    const x = await mundo();
    await x.guardar('moto', null, 1500);
    expect(await x.rige('moto', ZONA)).toMatchObject({ origen: 'general', pb: 1500 });
    expect(await x.cobraMoto(ZONA)).toBe(150);
    await x.guardar('moto', ZONA, 1000);
    expect(await x.rige('moto', ZONA)).toMatchObject({ origen: 'propia', pb: 1000 });
    expect(await x.cobraMoto(ZONA)).toBe(100);
    // Cambiar el general no toca la ciudad que tiene la suya.
    await x.guardar('moto', null, 1200);
    expect(await x.cobraMoto(ZONA)).toBe(100);
    expect(await x.cobraMoto('VE-BOL-GUAYANA')).toBe(120);
    await x.guardar('moto', ZONA, null);
    expect(await x.rige('moto', ZONA)).toMatchObject({ origen: 'general', pb: 1200 });
    expect(await x.cobraMoto(ZONA)).toBe(120);
  });

  it('comercios: el general fijo del país lo hereda la ciudad sin regla propia', async () => {
    const x = await mundo();
    // El cobro encendido del país (la palanca de comida): automática 10 % y 13 %.
    expect((await x.crear('food', 'restaurante', null, 1000)).estado).toBe(201);
    expect((await x.rige('comercios', ZONA)).origen).toBe('automatica');
    expect(await x.cobraComercio()).toMatchObject({ pb: 1000 });

    await x.guardar('comercios', null, 1500);
    expect(await x.rige('comercios', ZONA)).toMatchObject({ origen: 'general', pb: 1500 });
    expect(await x.cobraComercio()).toMatchObject({ pb: 1500 });
    expect(await comisionDelComercio(x.m.DB, x.w.r.rid)).toMatchObject({
      etapa: 'fija',
      pb: 1500,
    });

    await x.guardar('comercios', ZONA, 1100);
    expect(await x.rige('comercios', ZONA)).toMatchObject({ origen: 'propia', pb: 1100 });
    expect(await x.cobraComercio()).toMatchObject({ pb: 1100 });

    await x.guardar('comercios', ZONA, null);
    expect(await x.cobraComercio()).toMatchObject({ pb: 1500 });

    // Volver a la automática: el cobro del país sigue encendido.
    await x.guardar('comercios', null, null);
    expect((await x.rige('comercios', ZONA)).origen).toBe('automatica');
    expect(await x.cobraComercio()).toMatchObject({ pb: 1000 });
  });

  it('C-COMISION-VE-POR-DEFECTO: una ciudad nueva de Venezuela sin regla cobra el 15 %; Guayana sigue igual', async () => {
    const x = await mundo();
    // Una ciudad que se abre hoy, sin ninguna regla de comercios (ni suya ni del país).
    await x.m.DB.prepare(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, lat, lng, activa) VALUES ('VE-PRUEBA-NUEVA', 'Ciudad nueva', 'VE', 'USD', 10.1, -67.9, 1)`,
    ).run();
    const aZona = (zona: string) =>
      x.m.DB.prepare('UPDATE restaurantes SET zona_id = ? WHERE id = ?')
        .bind(zona, x.w.r.rid)
        .run();
    await aZona('VE-PRUEBA-NUEVA');
    expect(await x.rige('comercios', 'VE-PRUEBA-NUEVA')).toMatchObject({
      origen: 'general',
      pb: 1500,
    });
    expect(await x.cobraComercio()).toMatchObject({ tipo: 'porcentaje', pb: 1500 });
    expect(await comisionDelComercio(x.m.DB, x.w.r.rid)).toMatchObject({ etapa: 'fija', pb: 1500 });

    // Guayana se deja exactamente como está: sin regla de comercios, no se cobra.
    await aZona('VE-BOL-GUAYANA');
    expect((await x.rige('comercios', 'VE-BOL-GUAYANA')).origen).toBe('ninguna');
    expect(await x.cobraComercio()).toBeUndefined();

    // Lo que Richard pone en Configuración siempre gana al valor por defecto.
    await aZona('VE-PRUEBA-NUEVA');
    await x.guardar('comercios', 'VE-PRUEBA-NUEVA', 1100);
    expect(await x.cobraComercio()).toMatchObject({ pb: 1100 });
  });

  it('C-COMISION-VE-POR-DEFECTO: el canario avisa si una ciudad con comercios queda sin comisión', async () => {
    const x = await mundo();
    // El comercio está en Guayana: se deja sin comisión a propósito, no es un aviso.
    await x.m.DB.prepare('UPDATE restaurantes SET zona_id = ? WHERE id = ?')
      .bind('VE-BOL-GUAYANA', x.w.r.rid)
      .run();
    expect(await ciudadesSinComision(x.m.DB)).toEqual([]);
    expect(await saludComisionComercios(x.m.DB)).toBe('ok');
    // Una regla en 0 % en una ciudad abierta la deja sin comisión: rojo, con la ciudad dicha.
    await x.guardar('comercios', ZONA, null);
    expect((await x.crear('food', 'restaurante', ZONA, 0)).estado).toBe(201);
    expect(await ciudadesSinComision(x.m.DB)).toContain(ZONA);
    expect(await saludComisionComercios(x.m.DB)).toBe('error');
    // Es un aviso de operación: se ve en rojo y avisa al equipo, sin poner el sitio en 503. Un 0 %
    // puesto a propósito (la palanca de Comida, o los guiones de pruebas) no tumba la salud.
    const { PIEZAS_DE_OPERACION } = await import('./aprobadosNoElegibles');
    expect(PIEZAS_DE_OPERACION.has('comisionComercios')).toBe(true);
    const salud = await x.m.llamar('GET', '/datos/salud');
    const piezas = (salud.datos as { piezas: Record<string, string> }).piezas;
    expect(piezas.comisionComercios).toBe('error');
  });

  it('un país sin revisión legal propia no se puede cambiar desde la pantalla', async () => {
    const x = await mundo();
    await x.guardar('moto', null, 1500);
    const { politicas, ahora } = await x.leer();
    expect(revisionDelMercado(politicas, { clave: 'carro', pais: 'VE', en: ahora })).toBeTruthy();
    expect(revisionDelMercado(politicas, { clave: 'moto', pais: 'US', en: ahora })).toBeNull();
  });

  it('el porcentaje escrito: coma o punto, entre 0 y 50', () => {
    expect(porcentajeAPb('15')).toBe(1500);
    expect(porcentajeAPb(' 12,5 % ')).toBe(1250);
    for (const mal of ['', '0', '51', '100', '-3', 'quince', '1.234'])
      expect(porcentajeAPb(mal), mal).toBeNull();
  });
});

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
  const w = await mundoPago();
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

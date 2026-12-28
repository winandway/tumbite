import { describe, expect, it } from 'vitest';
import {
  FRASE_PAGO_DESDE_FUERA,
  MOMENTOS_PAGO,
  type MomentoPago,
  equivalenteLocal,
  pagoQueToca,
  partesDePago,
  textoCuandoPaga,
} from '@tumbite/compartido';
import { CARGA, type Camionero, type Escena, MANANA, escena, paso } from '../pruebas/camiones';
import type { Env } from '../env';
import { cargarPagoMovilVe } from '../pruebas/motoVe';
import { pasadaCamiones } from './pasada';

/**
 * C-CAMIONES-CUANDO-PAGA (26 dic 2026, Richard: «Sí, que lo diga») — Venezuela. El conductor dice en el
 * acuerdo cuándo se le paga; el cliente lo ve con su monto antes de aceptar, y los datos de pago salen en
 * ese momento, nunca antes. Divoox no cobra ni guarda ese dinero.
 */
const dias = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const sql = (s: Escena, texto: string, ...v: (string | number)[]) =>
  s.m.DB.prepare(texto)
    .bind(...v)
    .run();

async function flete(cuandoPaga?: MomentoPago, precio = 4_001) {
  const s = await escena();
  await s.encender();
  const ana = await s.camionero('Ana Camionera');
  await cargarPagoMovilVe(ana);
  const carga = await s.publicar();
  await ana.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio });
  const p = await ana.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, {
    queLleva: CARGA.queLleva,
    recoger: CARGA.recoger,
    entregar: CARGA.entregar,
    dia: MANANA,
    precio,
    ...(cuandoPaga ? { cuandoPaga } : {}),
  });
  expect(p.estado, JSON.stringify(p.datos)).toBe(201);
  const acuerdo = p.datos.acuerdo.id as string;
  const chat = await s.yo('GET', `/datos/camiones/cargas/${carga}/chat/${ana.id}`);
  const vivo = async () =>
    (await s.yo('GET', '/datos/camiones/contratos/vivo')).datos.contratos?.[0];
  const pague = (parte?: string) =>
    s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/pague`, parte ? { parte } : {});
  const aceptar = () => s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/aceptar`);
  const avisos = async (id: string) =>
    (
      await s.m.DB.prepare(
        'SELECT titulo_es, cuerpo_es FROM avisos_enviados WHERE usuario_id = ? ORDER BY id',
      )
        .bind(id)
        .all<{ titulo_es: string; cuerpo_es: string }>()
    ).results.map((r) => `${r.titulo_es} · ${r.cuerpo_es}`);
  return { s, ana, carga, acuerdo, enElChat: chat.datos.acuerdo, vivo, pague, aceptar, avisos };
}
type Flete = Awaited<ReturnType<typeof flete>>;
const avanzar = async (ana: Camionero, acuerdo: string, ...pasos: string[]) => {
  for (const p of pasos) {
    const r = await paso(ana, acuerdo, p);
    expect(r.estado, `${p}: ${JSON.stringify(r.datos)}`).toBe(200);
  }
};
const sinEntregar = async (f: Flete) =>
  (await pasadaCamiones({ DB: f.s.m.DB } as Env, f.s.m.DB))?.sinEntregar ?? 0;
const cobradaEn = async (f: Flete) =>
  (await f.s.m.DB.prepare('SELECT paso, comision_estado FROM camiones_acuerdos').first<{
    paso: string;
    comision_estado: string;
  }>())!;

describe('C-CAMIONES-CUANDO-PAGA · los montos', () => {
  it('las partes suman siempre el precio exacto, en centavos enteros', () => {
    for (const precio of [1, 2, 99, 4_001, 18_000, 99_999_999])
      for (const cuando of MOMENTOS_PAGO) {
        const { carga, entrega } = partesDePago(cuando, precio);
        expect(carga + entrega).toBe(precio);
        expect([Number.isInteger(carga), Number.isInteger(entrega)]).toEqual([true, true]);
      }
    const a = { precio: 18_000, moneda: 'USD' };
    const dice = (cuandoPaga: MomentoPago) => textoCuandoPaga({ ...a, cuandoPaga }, 'es');
    expect(MOMENTOS_PAGO.map(dice)).toEqual([
      '$180.00 al cargar',
      '$90.00 al cargar y $90.00 al entregar',
      '$180.00 al entregar',
    ]);
    expect(textoCuandoPaga({ ...a, cuandoPaga: 'mitad' }, 'en')).toBe(
      '$90.00 at pickup and $90.00 on delivery',
    );
  });

  it('antes de recoger la carga no toca pagar nada, tampoco «al cargar»', () => {
    const base = {
      estado: 'aceptado' as const,
      precio: 100,
      pagoCarga: { avisado: false, confirmado: false },
      pagoAvisado: false,
    };
    for (const cuandoPaga of MOMENTOS_PAGO)
      expect(pagoQueToca({ ...base, cuandoPaga, paso: 'contratado' }, 'cliente')).toBeNull();
  });
});

describe('C-CAMIONES-BOLIVARES · lo que se paga, en bolívares', () => {
  const ponerTasa = (f: Flete, dia: string, creada = '+0 days') =>
    sql(
      f.s,
      "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa, creado_en) VALUES ('VE', date('now', '-4 hours', ?), 'bcv', 365.5, datetime('now', ?))",
      dia,
      creada,
    );

  it('sale con lo que toca pagar, con la tasa oficial y su fecha, y el precio no cambia', async () => {
    const f = await flete('mitad');
    await ponerTasa(f, '+0 days');
    await f.aceptar();
    expect((await f.vivo()).enMano).toBeNull();
    await avanzar(f.ana, f.acuerdo, 'recogida');
    const { enMano, precio, moneda } = await f.vivo();
    const { carga } = partesDePago('mitad', 4_001);
    expect([precio, moneda]).toEqual([4_001, 'USD']);
    expect(enMano).toMatchObject({
      monto: carga,
      moneda: 'USD',
      sinTasa: false,
      local: { moneda: 'VES', tasa: 365.5, monto: equivalenteLocal(carga, 365.5) },
    });
    expect(enMano.local.fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // Avisó que pagó: ya no le toca pagar nada.
    await f.pague('carga');
    expect((await f.vivo()).enMano).toBeNull();
  });

  it('sin tasa, o con una vieja, lo dice y no da ningún número', async () => {
    const f = await flete('al_cargar');
    await f.aceptar();
    await avanzar(f.ana, f.acuerdo, 'recogida');
    const sin = { monto: 4_001, moneda: 'USD', local: null, sinTasa: true };
    expect((await f.vivo()).enMano).toEqual(sin);
    await ponerTasa(f, '-20 days', '-20 days');
    expect((await f.vivo()).enMano).toEqual(sin);
  });
});

describe('C-CAMIONES-CUANDO-PAGA · el flete', () => {
  it('sin escoger queda al entregar, y el cliente lo ve antes de aceptar', async () => {
    const f = await flete();
    expect(f.enElChat).toMatchObject({ cuandoPaga: 'al_entregar', precio: 4_001 });
    expect((await f.aceptar()).estado).toBe(200);
    await avanzar(f.ana, f.acuerdo, 'recogida', 'en-viaje');
    expect((await f.vivo()).pagoMovil).toBeNull();
    expect((await f.pague('carga')).estado).toBe(409);
    expect((await paso(f.ana, f.acuerdo, 'pago-carga-recibido')).estado).toBe(409);
    await avanzar(f.ana, f.acuerdo, 'entregado');
    expect((await f.vivo()).pagoMovil).not.toBeNull();
  });

  it('un momento inventado no entra', async () => {
    const f = await flete('mitad');
    const r = await f.ana.yo('POST', `/datos/conductor/camiones/cargas/${f.carga}/acuerdo`, {
      queLleva: CARGA.queLleva,
      recoger: CARGA.recoger,
      entregar: CARGA.entregar,
      dia: MANANA,
      precio: 4_001,
      cuandoPaga: 'al_contratar',
    });
    expect(r.estado).toBe(400);
  });

  it('al cargar: los datos salen al recoger, no al contratar, y al entregar no queda nada pendiente', async () => {
    const f = await flete('al_cargar');
    await f.aceptar();
    expect((await f.vivo()).pagoMovil).toBeNull();
    expect((await f.pague('carga')).estado).toBe(409);
    await avanzar(f.ana, f.acuerdo, 'recogida');
    expect((await f.vivo()).pagoMovil).not.toBeNull();
    expect((await f.avisos(f.s.cliente.id)).at(-1)).toContain('$40.01 al conductor');
    expect((await f.pague('entrega')).estado).toBe(409);
    expect((await f.pague('carga')).estado).toBe(200);
    expect((await f.pague('carga')).estado).toBe(200);
    expect(
      (await f.avisos(f.ana.id)).filter((x) => x.includes('dice que ya te pagó $40.01')),
    ).toHaveLength(1);
    await avanzar(f.ana, f.acuerdo, 'pago-carga-recibido');
    expect((await f.vivo()).pagoMovil).toBeNull();
    await avanzar(f.ana, f.acuerdo, 'en-viaje', 'entregado');
    expect(await cobradaEn(f)).toMatchObject({ paso: 'pagado' });
    expect((await f.avisos(f.s.cliente.id)).at(-1)).toContain('no queda nada pendiente');
  });

  it('mitad y mitad: dos pagos y dos confirmaciones, en orden', async () => {
    const f = await flete('mitad');
    await f.aceptar();
    await avanzar(f.ana, f.acuerdo, 'recogida');
    await f.pague('carga');
    await avanzar(f.ana, f.acuerdo, 'en-viaje', 'entregado');
    expect((await f.avisos(f.s.cliente.id)).at(-1)).toContain('Faltan $20.01 por pagar');
    // El segundo no se confirma con el primero en el aire.
    expect((await paso(f.ana, f.acuerdo, 'pago-recibido')).estado).toBe(409);
    await avanzar(f.ana, f.acuerdo, 'pago-carga-recibido');
    expect(await cobradaEn(f)).toMatchObject({ paso: 'entregado' });
    expect((await f.pague('entrega')).estado).toBe(200);
    await avanzar(f.ana, f.acuerdo, 'pago-recibido');
    expect(await cobradaEn(f)).toMatchObject({ paso: 'pagado' });
  });

  it('el conductor que no confirma no traba la entrega, y al confirmar tarde queda pagado', async () => {
    const f = await flete('al_cargar');
    await f.aceptar();
    await avanzar(f.ana, f.acuerdo, 'recogida');
    await f.pague('carga');
    await avanzar(f.ana, f.acuerdo, 'en-viaje', 'entregado');
    expect(await cobradaEn(f)).toMatchObject({ paso: 'entregado' });
    await avanzar(f.ana, f.acuerdo, 'pago-carga-recibido');
    expect(await cobradaEn(f)).toMatchObject({ paso: 'pagado' });
  });

  it('cambiar cuándo se paga pide otro acuerdo: con el flete contratado ya no se toca', async () => {
    const f = await flete('al_entregar');
    await f.aceptar();
    const r = await f.ana.yo('POST', `/datos/conductor/camiones/cargas/${f.carga}/acuerdo`, {
      queLleva: CARGA.queLleva,
      recoger: CARGA.recoger,
      entregar: CARGA.entregar,
      dia: MANANA,
      precio: 4_001,
      cuandoPaga: 'al_cargar',
    });
    expect(r.estado).toBe(409);
    expect((await f.vivo()).cuandoPaga).toBe('al_entregar');
  });

  it('quien contrató desde fuera sabe, también al cargar, que puede pagar un familiar', async () => {
    const f = await flete('al_cargar');
    await f.aceptar();
    await sql(f.s, 'UPDATE camiones_acuerdos SET cliente_fuera = 1');
    await avanzar(f.ana, f.acuerdo, 'recogida');
    expect((await f.avisos(f.s.cliente.id)).at(-1)).toContain(FRASE_PAGO_DESDE_FUERA.es);
  });
});

describe('C-CAMIONES-CUANDO-PAGA · pagó al cargar y no llega', () => {
  it('nadie lo cancela ni se cierra solo: a los tres días se les pregunta y pasa al equipo', async () => {
    const f = await flete('al_cargar');
    await f.aceptar();
    await avanzar(f.ana, f.acuerdo, 'recogida');
    await f.pague('carga');
    for (const yo of [
      () => f.s.yo('POST', `/datos/camiones/acuerdos/${f.acuerdo}/cancelar`, {}),
      () => f.ana.yo('POST', `/datos/conductor/camiones/acuerdos/${f.acuerdo}/cancelar`, {}),
    ])
      expect((await yo()).estado).toBe(409);
    await sql(f.s, 'UPDATE camiones_acuerdos SET dia = ?', dias(2));
    expect(await sinEntregar(f)).toBe(0);
    await sql(f.s, 'UPDATE camiones_acuerdos SET dia = ?', dias(12));
    expect(await sinEntregar(f)).toBe(1);
    expect(await sinEntregar(f)).toBe(0);
    expect((await f.avisos(f.s.cliente.id)).at(-1)).toContain('¿Ya llegó tu carga?');
    expect((await f.avisos(f.ana.id)).at(-1)).toContain('¿Ya entregaste la carga?');
    expect((await f.vivo()).paso).toBe('recogida');
    const lista = (await f.s.equipo('GET', '/datos/admin/camiones')).datos.acuerdos;
    expect(lista[0]).toMatchObject({ id: f.acuerdo, cuandoPaga: 'al_cargar', pagoCargaEn: null });
    expect(lista[0].pagoCargaAvisadoEn).toBeTruthy();
  });

  it('sin pago al cargar, o con el equipo ya en eso, no se avisa', async () => {
    const f = await flete('al_cargar');
    await f.aceptar();
    await avanzar(f.ana, f.acuerdo, 'recogida');
    await sql(f.s, 'UPDATE camiones_acuerdos SET dia = ?', dias(12));
    expect(await sinEntregar(f)).toBe(0);
    await f.pague('carga');
    await f.s.yo('POST', `/datos/camiones/acuerdos/${f.acuerdo}/problema`, {
      texto: 'Pagué y no ha llegado',
    });
    expect(await sinEntregar(f)).toBe(0);
  });

  it('si el equipo lo cancela, a los dos se les dice que ese pago fue entre ellos', async () => {
    const f = await flete('al_cargar');
    await f.aceptar();
    await avanzar(f.ana, f.acuerdo, 'recogida');
    await f.pague('carga');
    const r = await f.s.equipo('POST', `/datos/admin/camiones/acuerdos/${f.acuerdo}/cancelar`, {
      motivo: 'El camión se dañó',
    });
    expect(r.estado).toBe(200);
    for (const id of [f.s.cliente.id, f.ana.id])
      expect((await f.avisos(id)).at(-1)).toContain('Divoox no lo recibió');
    expect(await cobradaEn(f)).not.toMatchObject({ comision_estado: 'cobrada' });
  });
});

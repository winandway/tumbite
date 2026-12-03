import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { contarFilas } from './presupuestoFilas';
import { enviarSms } from './sms';
import {
  TARIFAS_DE_FABRICA,
  type TarifasGastos,
  cuadres,
  fechaEnZona,
  fijosDelRango,
  medianocheEnZona,
  gastosDelRango,
} from './gastos';
import { mercadoMeta } from './gastosTarifasMeta';
import { olvidarCacheMeta, whatsappSegunMeta } from './gastosMeta';

/**
 * C-GASTOS-ENVIOS (2 dic 2026, Richard vía Gerencia; todos los países): «yo quiero ver cuánto estoy
 * gastando… No quiero restricciones con esto». El calculador cuenta cada envío UNA vez desde donde ya
 * está guardado y lo multiplica por la tarifa oficial: WhatsApp por categoría de Meta y país (solo lo
 * entregado), SMS por proveedor y país, y aparte lo que sale gratis. Mirar no escribe nada.
 */
afterEach(() => {
  olvidarCacheMeta();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Mundo = ReturnType<typeof mundo>;
const RANGO = { desde: '2000-01-01 00:00:00', hasta: '2100-01-01 00:00:00' };
const sinFijos: TarifasGastos = { ...TARIFAS_DE_FABRICA, fijos: [] };

async function sembrar(m: Mundo) {
  const u = await m.cuenta('cliente', 'Ana Pérez');
  const v = await m.cuenta('repartidor', 'Luis Gómez');
  await m.DB.batch([
    m.DB.prepare(
      `INSERT INTO sms_enviados (id, usuario_id, tipo, estado, proveedor, referencia, entrega, prefijo_destino) VALUES
        ('w1', ?1, 'codigo_telefono', 'enviado', 'whatsapp_meta', 'r1', 'delivered', '5841'),
        ('w2', ?1, 'codigo_telefono', 'enviado', 'whatsapp_meta', 'r2', 'read', '5841'),
        ('w3', ?1, 'codigo_telefono', 'enviado', 'whatsapp_meta', 'r3', 'sent', '5841'),
        ('w4', ?1, 'codigo_telefono', 'enviado', 'whatsapp_meta', 'r4', 'failed', '5841'),
        ('w5', ?2, 'codigo_telefono', 'enviado', 'whatsapp_meta', 'r5', 'delivered', '1248'),
        ('s1', ?2, 'pedido_listo', 'enviado', 'twilio', 'SM1', NULL, '1248'),
        ('s2', ?1, 'registro_recordatorio', 'enviado', 'smsmasivo', 'X1', NULL, '5841'),
        ('s3', ?1, 'registro_recordatorio', 'error', 'smsmasivo', NULL, NULL, '5841')`,
    ).bind(u.id, v.id),
    m.DB.prepare("UPDATE usuarios SET telefono_canonico = '584141234567' WHERE id = ?").bind(u.id),
    m.DB.prepare(
      `INSERT INTO rezagados_mensajes (id, usuario_id, paso, canal, estado, texto) VALUES
        ('a1', ?1, 'pedido_en_camino', 'whatsapp_aviso', 'entregado', 'Va en camino'),
        ('a2', ?1, 'pedido_entregado', 'whatsapp_aviso', 'fallido', 'Ya llegó')`,
    ).bind(u.id),
    m.DB.prepare(
      `INSERT INTO camila_personas (id, usuario_id, telefono) VALUES ('p1', ?1, '584141234567')`,
    ).bind(u.id),
    m.DB.prepare(
      `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto) VALUES
        ('c1', 'p1', 'whatsapp', 'persona', 'Hola'),
        ('c2', 'p1', 'whatsapp', 'camila', 'Hola, Ana'),
        ('c3', 'p1', 'whatsapp', 'camila', '¿En qué te ayudo?'),
        ('c4', 'p1', 'web', 'camila', 'Esto es del chat de la web')`,
    ),
  ]);
  return { u, v };
}

const linea = (r: Awaited<ReturnType<typeof gastosDelRango>>, categoria: string, donde = '') =>
  r.lineas.find((l) => l.categoria === categoria && (!donde || l.donde === donde));

describe('C-GASTOS-ENVIOS', () => {
  it('el mercado de Meta sale del código de país (el +1 de República Dominicana es Latinoamérica)', () => {
    expect(mercadoMeta('584141234567')).toBe('Rest of Latin America');
    expect(mercadoMeta('12485550100')).toBe('North America');
    expect(mercadoMeta('18095550100')).toBe('Rest of Latin America');
    expect(mercadoMeta('573001234567')).toBe('Colombia');
    expect(mercadoMeta('')).toBe('Other');
  });

  it('WhatsApp se cobra por categoría y país, solo lo ENTREGADO; lo no confirmado se ve aparte', async () => {
    const m = mundo();
    await sembrar(m);
    const r = await gastosDelRango(m.DB, sinFijos, RANGO);
    const ve = linea(r, 'autenticacion', 'Rest of Latin America')!;
    expect(ve.cantidad).toBe(2);
    expect(ve.sinConfirmar).toBe(1);
    expect(ve.tarifaUsd).toBe(0.0113);
    expect(ve.usd).toBe(0.0226);
    const us = linea(r, 'autenticacion', 'North America')!;
    expect(us).toMatchObject({ cantidad: 1, tarifaUsd: 0.0034, usd: 0.0034 });
    expect(linea(r, 'utilidad', 'Rest of Latin America')).toMatchObject({
      cantidad: 1,
      usd: 0.0113,
    });
  });

  it('lo que escriben y las primeras respuestas de servicio del mes son gratis; desde la siguiente se cobran', async () => {
    const m = mundo();
    await sembrar(m);
    const todoGratis = await gastosDelRango(m.DB, sinFijos, RANGO);
    expect(linea(todoGratis, 'recibido')).toMatchObject({ cantidad: 1, usd: 0 });
    expect(linea(todoGratis, 'servicio_gratis')).toMatchObject({ cantidad: 2, usd: 0 });
    expect(linea(todoGratis, 'servicio')).toBeUndefined();
    const unaGratis: TarifasGastos = {
      ...sinFijos,
      whatsapp: { ...sinFijos.whatsapp, servicioGratisMes: 1 },
    };
    const r = await gastosDelRango(m.DB, unaGratis, RANGO);
    expect(linea(r, 'servicio_gratis')?.cantidad).toBe(1);
    expect(linea(r, 'servicio')).toMatchObject({ cantidad: 1, tarifaUsd: 0.0113, usd: 0.0113 });
  });

  it('SMS por proveedor y país; los que no salieron no se cuentan; el total suma todo', async () => {
    const m = mundo();
    await sembrar(m);
    const r = await gastosDelRango(m.DB, sinFijos, RANGO);
    expect(linea(r, 'sms', 'twilio · US')).toMatchObject({ cantidad: 1, tarifaUsd: 0.0123 });
    expect(linea(r, 'sms', 'smsmasivo · VE')).toMatchObject({ cantidad: 1, tarifaUsd: 0.045 });
    expect(r.porCanal.sms).toBe(0.0573);
    expect(r.porCanal.whatsapp).toBe(0.0373);
    expect(r.totalUsd).toBe(0.0946);
  });

  it('el cuadre compara la factura con lo calculado en sus mismos días', async () => {
    const m = mundo();
    await sembrar(m);
    const hoy = fechaEnZona(new Date(), 'America/New_York');
    const [c] = await cuadres(m.DB, {
      ...sinFijos,
      facturas: [
        { id: 'f1', proveedor: 'whatsapp', desde: hoy, hasta: hoy, usd: 0.05, nota: 'Prueba' },
      ],
    });
    expect(c).toMatchObject({ calculadoUsd: 0.0373, diferenciaUsd: 0.0127, sinConfirmar: 1 });
  });

  it('los fijos se reparten por días (al mes y al año); lo de una sola vez no', () => {
    const t: TarifasGastos = {
      ...sinFijos,
      fijos: [
        { id: 'a', nombre: 'Metricool', usd: 25, cada: 'mes' },
        { id: 'b', nombre: 'Apple', usd: 365, cada: 'anio' },
        { id: 'c', nombre: 'Google Play', usd: 25, cada: 'unico' },
      ],
    };
    const dia = fijosDelRango(t, { desde: '2026-12-01 00:00:00', hasta: '2026-12-02 00:00:00' });
    expect(dia).toBeCloseTo(25 / 30.4375 + 1, 4);
  });

  it('cada SMS sigue siendo UNA fila, con el prefijo del destino y nunca el número entero', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ sid: 'SM9' }));
    const m = mundo();
    const u = await m.cuenta('repartidor');
    const env = {
      TWILIO_ACCOUNT_SID: 'AC_prueba',
      TWILIO_AUTH_TOKEN: 'token_prueba_largo',
      TWILIO_FROM: '+18665550100',
    } as unknown as Env;
    expect(
      await enviarSms(env, m.DB, {
        usuarioId: u.id,
        pedidoId: null,
        tipo: 'codigo_telefono',
        telefono: '2485550123',
        texto: 'Tu código de Divoox es 123456',
      }),
    ).toBe(true);
    const filas = await m.DB.prepare(
      'SELECT prefijo_destino FROM sms_enviados WHERE usuario_id = ?',
    )
      .bind(u.id)
      .all<{ prefijo_destino: string }>();
    expect(filas.results).toEqual([{ prefijo_destino: '1248' }]);
  });

  it('«Gastos» es del equipo, mirarla no escribe nada y guardar las tarifas escribe una sola fila', async () => {
    let conteo!: ReturnType<typeof contarFilas>;
    const m = mundo({}, { envolver: (db) => (conteo = contarFilas(db)).db });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const u = await m.cuenta('cliente');
    expect((await m.llamar('GET', '/datos/admin/gastos')).estado).toBe(401);
    expect((await m.llamar('GET', '/datos/admin/gastos', undefined, u.token)).estado).toBe(403);
    await m.sesionLista(admin.token);
    const antes = conteo.cuenta.escritas;
    const r = await m.llamar('GET', '/datos/admin/gastos', undefined, admin.token);
    expect(r.estado).toBe(200);
    expect(Object.keys(r.datos.periodos)).toEqual(['hoy', 'semana', 'mes', 'factura']);
    expect(r.datos.cuadres[0]).toMatchObject({
      usd: 1.19,
      desde: '2026-11-22',
      hasta: '2026-12-01',
    });
    expect(conteo.cuenta.escritas - antes, 'mirar no escribe').toBe(0);
    const nuevas = { ...TARIFAS_DE_FABRICA, correoUsd: 0.001 };
    const g = await m.llamar('PUT', '/datos/admin/gastos/tarifas', nuevas, admin.token);
    expect(g.estado).toBe(200);
    const otra = await m.llamar('GET', '/datos/admin/gastos', undefined, admin.token);
    expect(otra.datos.tarifas.correoUsd).toBe(0.001);
  });

  // C-GASTOS-META-OFICIAL (3 dic 2026): el cuadre de la factura del 22 nov al 1 dic dejaba fuera la
  // noche del 1 dic en América (00:00-05:00 UTC del 2 dic): 13 códigos y 4 avisos que Meta sí cobró.
  it('los días se cortan a la medianoche de la zona de Meta (Nueva York), no a la universal', async () => {
    expect(medianocheEnZona('2026-11-22', 'America/New_York').toISOString()).toBe(
      '2026-11-22T05:00:00.000Z',
    );
    expect(medianocheEnZona('2026-07-01', 'America/New_York').toISOString()).toBe(
      '2026-07-01T04:00:00.000Z',
    );
    const m = mundo();
    const u = await m.cuenta('cliente');
    // La noche del 1 dic en Nueva York (2 dic a las 03:00 UTC): va en la factura del 22 nov al 1 dic.
    await m.DB.prepare(
      `INSERT INTO sms_enviados (id, usuario_id, tipo, estado, proveedor, referencia, entrega, prefijo_destino, creado_en)
       VALUES ('n1', ?, 'codigo_telefono', 'enviado', 'whatsapp_meta', 'rn1', 'delivered', '5841', '2026-12-02 03:00:00')`,
    )
      .bind(u.id)
      .run();
    const [c] = await cuadres(m.DB, {
      ...sinFijos,
      facturas: [
        {
          id: 'f',
          proveedor: 'whatsapp',
          desde: '2026-11-22',
          hasta: '2026-12-01',
          usd: 1,
          nota: '',
        },
      ],
    });
    expect(c?.mensajes).toBe(1);
    expect(c?.calculadoUsd).toBe(0.0113);
  });

  it('lee de Meta lo cobrado por categoría y país, lo guarda 10 minutos y mirar no escribe nada', async () => {
    const pedidos: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      pedidos.push(String(url));
      return Response.json({
        pricing_analytics: {
          data: [
            {
              data_points: [
                {
                  start: 1,
                  pricing_category: 'AUTHENTICATION',
                  pricing_type: 'REGULAR',
                  country: 'VE',
                  volume: 46,
                  cost: 0.5198,
                },
                {
                  start: 2,
                  pricing_category: 'UTILITY',
                  pricing_type: 'REGULAR',
                  country: 'VE',
                  volume: 57,
                  cost: 0.6441,
                },
                {
                  start: 3,
                  pricing_category: 'SERVICE',
                  pricing_type: 'FREE_CUSTOMER_SERVICE',
                  country: 'US',
                  volume: 16,
                  cost: 0,
                },
              ],
            },
          ],
        },
      });
    });
    const env = { META_WHATSAPP_TOKEN: 't', META_WHATSAPP_WABA_ID: 'waba1' } as unknown as Env;
    const desde = new Date('2026-11-22T05:00:00Z');
    const hasta = new Date('2026-12-02T05:00:00Z');
    const r = await whatsappSegunMeta(env, desde, hasta);
    expect(r).toMatchObject({ ok: true, usd: 1.1639, cobrados: 103, gratis: 16 });
    expect(r.ok && r.lineas[0]).toMatchObject({
      categoria: 'utilidad',
      tipo: 'cobrado',
      pais: 'VE',
    });
    expect(pedidos[0]).toContain('/waba1?fields=');
    expect(decodeURIComponent(pedidos[0]!)).toContain(
      `pricing_analytics.start(${desde.getTime() / 1000}).end(${hasta.getTime() / 1000})`,
    );
    // Dentro de los 10 minutos no se le vuelve a pedir a Meta.
    await whatsappSegunMeta(env, desde, hasta);
    expect(pedidos).toHaveLength(1);
    // Sin token o sin cuenta, dice que no hay conexión (y no llama).
    expect(await whatsappSegunMeta({} as Env, desde, hasta)).toEqual({
      ok: false,
      motivo: 'sin_conexion',
    });
    expect(pedidos).toHaveLength(1);

    // La pantalla trae lo de Meta al lado de lo anotado, y mirarla no escribe en la base.
    let conteo!: ReturnType<typeof contarFilas>;
    const m = mundo(
      { META_WHATSAPP_TOKEN: 't', META_WHATSAPP_WABA_ID: 'waba1' },
      { envolver: (db) => (conteo = contarFilas(db)).db },
    );
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    await m.sesionLista(admin.token);
    const antes = conteo.cuenta.escritas;
    const g = await m.llamar('GET', '/datos/admin/gastos', undefined, admin.token);
    expect(g.estado).toBe(200);
    expect(g.datos.periodos.mes.segunMeta).toMatchObject({ ok: true, usd: 1.1639 });
    expect(g.datos.cuadres[0].segunMeta).toMatchObject({ ok: true });
    expect(conteo.cuenta.escritas - antes, 'mirar no escribe').toBe(0);
  });
});

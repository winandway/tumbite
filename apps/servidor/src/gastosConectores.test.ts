import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
// Primero: carga la app entera en su orden (hay módulos que se importan entre sí).
import { mundo } from './pruebas/ayuda';
import {
  CLAVE_TARIFAS_GASTOS,
  TARIFAS_DE_FABRICA,
  esquemaTarifas,
  leerTarifasGastos,
  medianocheEnZona,
} from './gastos';
import { leerProveedores, olvidarLecturas } from './gastosConectores';
import { consultasDeMapas, costoPorTramos, estimarMapas } from './gastosMapas';
import { olvidarCacheMeta } from './gastosMeta';
import { cuentaGoogle } from './pruebas/cuentaGoogle';
import { crearBasePruebas } from './pruebas/d1';

/**
 * C-GASTOS-CONECTADOS (1 ene 2027, Richard: cobros sorpresa; todos los países). Cada proveedor se lee
 * solo y solo se LEE. Lo que no se sabe nunca se muestra como cero. Todas las cifras son inventadas.
 */
const AHORA = new Date('2027-03-10T15:00:00Z');
const LLAVE = 'llave-de-mentira-0000000000000000000000000000000000000000';

afterEach(() => {
  olvidarLecturas();
  olvidarCacheMeta();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Una red de mentira: lo que no está en la lista no contesta. */
function red(respuestas: Record<string, unknown>) {
  const pedidos: { url: string; metodo: string; cuerpo: string }[] = [];
  vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
    const url = String(u);
    pedidos.push({ url, metodo: init?.method ?? 'GET', cuerpo: String(init?.body ?? '') });
    const r = Object.entries(respuestas).find(([parte]) => url.includes(parte))?.[1];
    if (r === undefined) throw new Error('sin red');
    return r instanceof Response ? r.clone() : Response.json(r);
  });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  return pedidos;
}

async function leer(env: Partial<Env>, DB = crearBasePruebas(), ahora = AHORA) {
  const r = await leerProveedores(env as Env, [{ celda: null, db: DB }], TARIFAS_DE_FABRICA, {
    ahora,
  });
  return (id: Parameters<typeof r.get>[0]) => r.get(id)!.lectura;
}

describe('C-GASTOS-CONECTADOS · los conectores', () => {
  it('sin llaves dice «falta permiso», nunca cero, y no sale a internet', async () => {
    const pedidos = red({});
    const de = await leer({});
    for (const id of ['meta_ads', 'whatsapp', 'cloudflare', 'fal', 'elevenlabs', 'expo'] as const)
      expect(de(id), id).toMatchObject({ estado: 'falta_permiso', mesUsd: null });
    expect(pedidos).toEqual([]);
  });

  it('DeepSeek: el saldo lo dice su API y lo usado, los contadores de IA', async () => {
    const DB = crearBasePruebas();
    await DB.prepare(
      "INSERT INTO camila_gasto (dia, llamadas, microdolares) VALUES ('2027-03-02', 3, 1500000), ('2027-02-27', 3, 9000000)",
    ).run();
    red({
      'api.deepseek.com': {
        is_available: true,
        balance_infos: [
          { currency: 'CNY', total_balance: '70.00' },
          { currency: 'USD', total_balance: '12.34' },
        ],
      },
    });
    const de = await leer({ DEEPSEEK_API_KEY: LLAVE }, DB);
    expect(de('deepseek')).toEqual({
      estado: 'ok',
      fuente: 'contador',
      mesUsd: 1.5,
      saldoUsd: 12.34,
    });
  });

  it('Expo: el plan, la próxima factura, lo vencido y nada de un plan cancelado', async () => {
    const plan = { status: 'active', price: 8, nextInvoice: '2027-03-20T00:00:00.000Z' };
    const cuentas = (...x: object[]) => ({
      'api.expo.dev': {
        data: { meActor: { accounts: x.map((subscription) => ({ subscription })) } },
      },
    });
    red(cuentas(plan, { ...plan, status: 'canceled', price: 90 }));
    const de = await leer({ EXPO_FACTURACION_TOKEN: LLAVE });
    expect(de('expo')).toEqual({
      estado: 'ok',
      fuente: 'oficial',
      mesUsd: 8,
      proximo: { fecha: '2027-03-20', usd: 8 },
      pagoRechazado: false,
    });
    olvidarLecturas();
    red(cuentas({ ...plan, status: 'past_due' }));
    const mal = await leer({ EXPO_FACTURACION_TOKEN: LLAVE });
    expect(mal('expo')).toMatchObject({ pagoRechazado: true, debeUsd: 8 });
    olvidarLecturas();
    red({ 'api.expo.dev': { errors: [{ message: 'cuenta 123' }], data: null } });
    const roto = await leer({ EXPO_FACTURACION_TOKEN: LLAVE });
    expect(roto('expo')).toEqual({
      estado: 'error',
      fuente: 'oficial',
      mesUsd: null,
      motivo: 'respuesta ilegible',
    });
  });

  it('ElevenLabs: plan, próximo cobro y pago que no pasó', async () => {
    const base = {
      status: 'active',
      billing_period: 'monthly_period',
      currency: 'usd',
      current_overage: { amount: '1.5', currency: 'usd' },
      next_invoice: { amount_due_cents: 1100, next_payment_attempt_unix: 1_805_000_000 },
      open_invoices: [],
    };
    red({ 'api.elevenlabs.io': base });
    const de = await leer({ ELEVENLABS_API_KEY: LLAVE });
    expect(de('elevenlabs')).toMatchObject({
      estado: 'ok',
      mesUsd: 12.5,
      proximo: { fecha: '2027-03-14', usd: 11 },
      pagoRechazado: false,
    });
    olvidarLecturas();
    red({
      'api.elevenlabs.io': {
        ...base,
        open_invoices: [
          {
            amount_due_cents: 1100,
            next_payment_attempt_unix: 0,
            payment_intent_statusses: ['requires_payment_method'],
          },
        ],
      },
    });
    const mal = await leer({ ELEVENLABS_API_KEY: LLAVE });
    expect(mal('elevenlabs')).toMatchObject({ pagoRechazado: true, debeUsd: 11 });
  });

  it('Meta Ads: el gasto del mes en dólares, lo que se debe en centavos y el pago trabado', async () => {
    const pedidos = red({
      '/act_12345678': {
        balance: '2550',
        amount_spent: '999999',
        currency: 'USD',
        account_status: 3,
        insights: { data: [{ spend: '81.20' }] },
      },
    });
    const de = await leer({ META_ADS_TOKEN: LLAVE, META_ADS_CUENTA: '12345678' });
    expect(de('meta_ads')).toMatchObject({ mesUsd: 81.2, debeUsd: 25.5, pagoRechazado: true });
    // La llave va en la cabecera, nunca en la dirección.
    expect(pedidos.every((p) => !p.url.includes(LLAVE))).toBe(true);
  });

  it('Meta Ads: un mes sin anuncios es cero (con la lista vacía o sin ella), y lo por cobrar no se suma', async () => {
    for (const sin of [{}, { insights: { data: [] } }]) {
      olvidarLecturas();
      red({
        '/act_12345678': { balance: '2550', currency: 'USD', account_status: 1, ...sin },
      });
      const de = await leer({ META_ADS_TOKEN: LLAVE, META_ADS_CUENTA: '12345678' });
      expect(de('meta_ads')).toMatchObject({ estado: 'ok', mesUsd: 0, debeUsd: 25.5 });
    }
  });

  it('Cloudflare: suma sus cuentas; si una no contesta, no muestra la suma de las otras', async () => {
    const [a, b] = ['a'.repeat(32), 'b'.repeat(32)];
    const env = {
      CLOUDFLARE_FACTURACION_TOKEN: LLAVE,
      CLOUDFLARE_FACTURACION_CUENTAS: `${a},${b}`,
    };
    const uso = (n: number) => ({ result: [{ ContractedCost: n, BillingCurrency: 'USD' }] });
    red({ [a]: uso(3.25), [b]: uso(1) });
    expect((await leer(env))('cloudflare')).toMatchObject({ estado: 'ok', mesUsd: 4.25 });
    olvidarLecturas();
    red({ [a]: uso(3.25), [b]: new Response('{}', { status: 403 }) });
    expect((await leer(env))('cloudflare')).toMatchObject({
      estado: 'falta_permiso',
      mesUsd: null,
    });
    // Sin renglones no es un cero comprobado; un renglón en cero sí lo es.
    olvidarLecturas();
    red({ [a]: { result: [] }, [b]: { result: [] } });
    expect((await leer(env))('cloudflare')).toMatchObject({ estado: 'esperando', mesUsd: null });
    olvidarLecturas();
    red({ [a]: uso(0), [b]: uso(0) });
    const cero = (await leer(env))('cloudflare');
    expect(cero).toMatchObject({ estado: 'ok', mesUsd: 0 });
    expect(cero.cuentasSinDato).toBeUndefined();
    olvidarLecturas();
    red({ [a]: uso(3.25), [b]: { result: [] } });
    expect((await leer(env))('cloudflare')).toMatchObject({ mesUsd: 3.25, cuentasSinDato: 1 });
  });

  it('fal: un 403 es «falta permiso»; otra moneda no se suma como dólares', async () => {
    red({ 'api.fal.ai': new Response('{}', { status: 403 }) });
    expect((await leer({ FAL_KEY: LLAVE }))('fal').estado).toBe('falta_permiso');
    olvidarLecturas();
    red({ 'api.fal.ai': { credits: { current_balance: 7, currency: 'EUR' } } });
    expect((await leer({ FAL_KEY: LLAVE }))('fal')).toMatchObject({
      estado: 'error',
      mesUsd: null,
    });
    olvidarLecturas();
    red({ 'api.fal.ai': { credits: { current_balance: 7, currency: 'USD' } } });
    expect((await leer({ FAL_KEY: LLAVE }))('fal')).toMatchObject({ estado: 'ok', saldoUsd: 7 });
  });

  it('Google Cloud: con permiso, lo real y solo lectura; sin él, la estimación dicha como tal', async () => {
    const DB = crearBasePruebas();
    await DB.prepare(
      "INSERT INTO contadores (clave, n) VALUES ('llegada-trafico:2027-03-04', 6000)",
    ).run();
    red({});
    expect((await leer({}, DB))('google_cloud')).toMatchObject({
      estado: 'falta_permiso',
      fuente: 'estimacion',
      mesUsd: 10,
    });
    olvidarLecturas();
    const GOOGLE = { GOOGLE_FACTURACION_CUENTA: await cuentaGoogle() };
    const pedidos = red({
      'oauth2.googleapis.com': { access_token: 'pase' },
      'bigquery.googleapis.com': {
        jobComplete: true,
        rows: [{ f: [{ v: '42.5' }, { v: 'USD' }, { v: '2027-03-02' }, { v: '2027-03-09' }] }],
      },
    });
    const de = await leer(
      {
        ...GOOGLE,
        GOOGLE_FACTURACION_TABLA: 'proyecto-ejemplo.cobros.gcp_billing_export_v1_X',
      },
      DB,
    );
    expect(de('google_cloud')).toMatchObject({ estado: 'ok', fuente: 'oficial', mesUsd: 42.5 });
    // El mes no ha cerrado y Google publica con atraso: se dice hasta dónde llega el dato.
    expect(de('google_cloud').parcial).toEqual({ desde: '2027-03-02', hasta: '2027-03-09' });
    const pase = new URLSearchParams(pedidos.find((p) => p.url.includes('oauth2'))!.cuerpo);
    expect(
      atob(pase.get('assertion')!.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')),
    ).toMatch(/read-only/);
    const consulta = JSON.parse(pedidos.find((p) => p.url.includes('bigquery'))!.cuerpo);
    expect(consulta.queryParameters[0].parameterValue.value).toBe('202703');
    expect(Number(consulta.maximumBytesBilled)).toBeLessThanOrEqual(1e8);
    // Los créditos se suman DENTRO de cada renglón: abrirlos en el FROM repetiría el costo por crédito.
    expect(consulta.query.match(/UNNEST\(credits\)/g)).toHaveLength(1);
    expect(consulta.query).toMatch(/\(SELECT SUM\(c\.amount\) FROM UNNEST\(credits\) c\)/);
  });

  it('Google Cloud encendido y sin su primer dato dice «esperando», no fallo; una tabla que no existe sí es fallo', async () => {
    const GOOGLE = { GOOGLE_FACTURACION_CUENTA: await cuentaGoogle() };
    const TABLA = { GOOGLE_FACTURACION_TABLA: 'proyecto-ejemplo.cobros.gcp_billing_export_v1_X' };
    const pase = { 'oauth2.googleapis.com': { access_token: 'pase' } };
    const vacia = [{ f: [{ v: null }, { v: null }, { v: null }, { v: null }] }];
    // Con la llave puesta y sin tabla todavía: espera, y no pregunta nada a Google.
    const pedidos = red({});
    expect((await leer(GOOGLE))('google_cloud')).toMatchObject({
      estado: 'esperando',
      fuente: 'estimacion',
    });
    expect(pedidos).toEqual([]);
    olvidarLecturas();
    red({ ...pase, 'bigquery.googleapis.com': { jobComplete: true, rows: vacia } });
    const sinFilas = (await leer({ ...GOOGLE, ...TABLA }))('google_cloud');
    expect(sinFilas).toMatchObject({ estado: 'esperando', fuente: 'estimacion' });
    expect(sinFilas.parcial).toBeUndefined();
    olvidarLecturas();
    red({ ...pase, 'bigquery.googleapis.com': new Response('{}', { status: 404 }) });
    expect((await leer({ ...GOOGLE, ...TABLA }))('google_cloud')).toMatchObject({
      estado: 'error',
      fuente: 'estimacion',
    });
  });

  it('un proveedor caído no tumba a los demás, y lo leído se guarda en memoria unos minutos', async () => {
    const pedidos = red({
      'api.deepseek.com': { balance_infos: [{ currency: 'USD', total_balance: '5' }] },
    });
    const env = { DEEPSEEK_API_KEY: LLAVE, ELEVENLABS_API_KEY: LLAVE };
    const DB = crearBasePruebas();
    const de = await leer(env, DB);
    expect(de('elevenlabs')).toMatchObject({ estado: 'error', mesUsd: null });
    expect(de('deepseek').saldoUsd).toBe(5);
    const cuantos = () => pedidos.filter((p) => p.url.includes('deepseek')).length;
    await leer(env, DB, new Date(AHORA.getTime() + 5 * 60_000));
    expect(cuantos()).toBe(1);
    await leer(env, DB, new Date(AHORA.getTime() + 11 * 60_000));
    expect(cuantos()).toBe(2);
  });

  it('los SMS se cuentan por proveedor y día; los de WhatsApp y los fallidos no entran', async () => {
    const m = mundo();
    const { DB } = m;
    const u = await m.cuenta('cliente', 'Ana Pérez');
    await DB.prepare(
      `INSERT INTO sms_enviados (id, usuario_id, tipo, estado, proveedor, prefijo_destino, creado_en) VALUES
        ('1', ?1, 'x', 'enviado', 'smsmasivo', '5841', '2027-03-05 12:00:00'),
        ('2', ?1, 'x', 'enviado', 'smsmasivo', '5841', '2027-03-06 03:00:00'),
        ('3', ?1, 'x', 'error', 'smsmasivo', '5841', '2027-03-06 12:00:00'),
        ('4', ?1, 'x', 'enviado', 'whatsapp_meta', '5841', '2027-03-06 12:00:00'),
        ('5', ?1, 'x', 'enviado', 'twilio', '1248', '2027-03-06 12:00:00')`,
    )
      .bind(u.id)
      .run();
    red({});
    const de = await leer({}, DB);
    // Las 03:00 universales del 6 todavía son el 5 en la zona de la cuenta.
    expect(de('smsmasivo').porDia).toEqual({ '2027-03-05': 0.09 });
    expect(de('twilio').porDia).toEqual({ '2027-03-06': 0.0123 });
  });
});

describe('C-GASTOS-CONECTADOS · la estimación de mapas', () => {
  it('no cobra lo gratis y cada tramo lleva su precio', () => {
    const e = [10, 8, 6, 3, 0.75] as const;
    expect(costoPorTramos(5_000, 5_000, e)).toBe(0);
    expect(costoPorTramos(6_000, 5_000, e)).toBe(10);
    expect(costoPorTramos(101_000, 5_000, e)).toBe(958);
  });

  it('suma la central y los estados, y solo el mes pedido', async () => {
    const [a, b] = [crearBasePruebas(), crearBasePruebas()];
    await a
      .prepare(
        "INSERT INTO contadores (clave, n) VALUES ('rutas-calles:2027-03-01', 9000), ('rutas-mapa:2027-03-31', 2000), ('rutas-calles:2027-02-28', 50000), ('rutas-calles:2027-04-01', 50000)",
      )
      .run();
    await b
      .prepare("INSERT INTO contadores (clave, n) VALUES ('rutas-calles:2027-03-09', 1000)")
      .run();
    const r = estimarMapas(await consultasDeMapas([a, b], '2027-03'));
    expect(r.lineas.find((l) => l.tipo === 'rutas')).toMatchObject({ cantidad: 12_000, usd: 10 });
    expect(r.usd).toBe(10);
  });
});

describe('C-GASTOS-CONECTADOS · nunca más de cuatro números de una tarjeta', () => {
  const con = (fijo: object) =>
    esquemaTarifas.safeParse({
      ...TARIFAS_DE_FABRICA,
      fijos: [{ id: 'x', nombre: 'Servicio', usd: 1, cada: 'mes', ...fijo }],
    }).success;
  it('acepta los últimos cuatro o PayPal; rechaza el número entero en cualquier casilla', () => {
    expect(con({ tarjeta: '0000' })).toBe(true);
    expect(con({ tarjeta: 'PayPal' })).toBe(true);
    expect(con({ tarjeta: '00000' })).toBe(false);
    expect(con({ nombre: 'Visa 4242 4242 4242 4242' })).toBe(false);
    expect(
      esquemaTarifas.safeParse({
        ...TARIFAS_DE_FABRICA,
        proveedores: { fal: { tarjeta: '4242424242424242' } },
      }).success,
    ).toBe(false);
  });
  it('una fecha no es una tarjeta; un número largo junto a una fecha sí se rechaza', () => {
    for (const nombre of [
      'Del 2026-11-22 al 2026-12-01',
      '22-11-2026 01-12-2026',
      '22.11.2026 - 01.12.2026',
      'Meses 2026-11 2026-12 2027-01',
    ])
      expect(con({ nombre }), nombre).toBe(true);
    for (const nombre of ['2026-11-22 4242-4242-4242-4242', '4242.4242.4242.4242 2026-12'])
      expect(con({ nombre }), nombre).toBe(false);
  });
  it('leer no invalida nada: una nota o una tarjeta que hoy no entraría no borra lo demás', async () => {
    const DB = crearBasePruebas();
    const guardadas = {
      ...TARIFAS_DE_FABRICA,
      correoUsd: 0.5,
      proveedores: { fal: { tarjeta: '00000000', topeUsd: 9 } },
      fijos: [{ id: 'x', nombre: 'Contrato 123456789012', usd: 1, cada: 'mes' }],
      facturas: [{ ...TARIFAS_DE_FABRICA.facturas[0]!, nota: 'Folio 123456789012' }],
    };
    await DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
      .bind(CLAVE_TARIFAS_GASTOS, JSON.stringify(guardadas))
      .run();
    const t = await leerTarifasGastos(DB);
    expect(t).toMatchObject({
      correoUsd: 0.5,
      fijos: guardadas.fijos,
      facturas: guardadas.facturas,
    });
    // El tope se conserva; un número que no son los últimos cuatro no llega a la pantalla.
    expect(t.proveedores.fal).toEqual({ topeUsd: 9 });
  });
  it('lo guardado antes de esta versión se sigue leyendo', () => {
    const viejas: Record<string, unknown> = { ...TARIFAS_DE_FABRICA };
    delete viejas.proveedores;
    expect(esquemaTarifas.parse(viejas).proveedores).toEqual({});
    expect(medianocheEnZona('2027-03-10', 'America/New_York').toISOString()).toMatch(/05:00/);
  });
});

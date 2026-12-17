import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BOLIVAR_CONNECT_PRUEBAS,
  ErrorBolivarConnect,
  bolivarConnectEncendido,
  centimosATexto,
  clienteBolivarConnect,
  firmaAvisoValida,
  leerAviso,
  motivoApagado,
  normalizarCedulaVE,
  normalizarCelularVE,
  textoACentimos,
} from './bolivarConnect';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';

/**
 * C-BOLIVAR-CONNECT-SOLO-PRUEBAS (17 dic 2026). Toda prueba usa una llave FALSA de prueba y un `fetch` de
 * mentira: nada sale a internet y no hay ninguna llave real en el repositorio.
 */
const LLAVE = 'sk_test_llave_falsa_de_las_pruebas';
const SECRETO = 'whsec_secreto_falso_de_las_pruebas';
const ENCENDIDO = {
  BOLIVAR_CONNECT_ENCENDIDO: 'si',
  BOLIVAR_CONNECT_API_KEY: LLAVE,
  BOLIVAR_CONNECT_WEBHOOK_SECRET: SECRETO,
} as unknown as Env;
const env = (extra: Record<string, unknown> = {}) => ({ ...ENCENDIDO, ...extra }) as unknown as Env;

type Llamada = { url: string; init: RequestInit };
function redFalsa(responder: (u: string, i: RequestInit) => unknown, estado = 200) {
  const llamadas: Llamada[] = [];
  const fetchFalso = (async (url: string, init: RequestInit) => {
    llamadas.push({ url, init });
    const cuerpo = responder(url, init);
    return new Response(JSON.stringify(cuerpo), { status: estado });
  }) as unknown as typeof fetch;
  return { llamadas, fetchFalso };
}
/** El error que lanza una llamada (si no lanza, la prueba falla). */
async function fallo(p: Promise<unknown>): Promise<ErrorBolivarConnect> {
  const r = await p.then(
    () => null,
    (x: unknown) => x,
  );
  expect(r).toBeInstanceOf(ErrorBolivarConnect);
  return r as ErrorBolivarConnect;
}
const cabecera = (l: Llamada, n: string) => (l.init.headers as Record<string, string>)[n];

afterEach(() => vi.unstubAllGlobals());

describe('C-BOLIVAR-CONNECT-SOLO-PRUEBAS: nace apagado y solo corre en pruebas', () => {
  it('sin la bandera, sin llave o con la bandera mal puesta no hay adaptador ni una llamada', () => {
    const { llamadas, fetchFalso } = redFalsa(() => ({}));
    for (const e of [
      {},
      { BOLIVAR_CONNECT_API_KEY: LLAVE },
      { BOLIVAR_CONNECT_ENCENDIDO: 'si' },
      { BOLIVAR_CONNECT_ENCENDIDO: 'true', BOLIVAR_CONNECT_API_KEY: LLAVE },
      { BOLIVAR_CONNECT_ENCENDIDO: '1', BOLIVAR_CONNECT_API_KEY: LLAVE },
    ] as unknown as Env[]) {
      expect(bolivarConnectEncendido(e)).toBe(false);
      expect(() => clienteBolivarConnect(e, { fetch: fetchFalso })).toThrow(ErrorBolivarConnect);
    }
    expect(llamadas).toHaveLength(0);
  });

  it('una llave REAL (sk_live_) se rechaza siempre, aunque la bandera esté encendida', () => {
    const e = env({ BOLIVAR_CONNECT_API_KEY: 'sk_live_llave_real_que_jamas_debe_correr' });
    expect(motivoApagado(e)).toBe('llave_real');
    const { llamadas, fetchFalso } = redFalsa(() => ({}));
    expect(() => clienteBolivarConnect(e, { fetch: fetchFalso })).toThrow(/apagado \(llave_real\)/);
    // Tampoco una llave con otra forma cualquiera.
    expect(motivoApagado(env({ BOLIVAR_CONNECT_API_KEY: 'abc123' }))).toBe('llave_real');
    expect(llamadas).toHaveLength(0);
  });

  it('en producción no corre jamás, ni por el dominio de la petición ni por SITIO_URL', () => {
    expect(motivoApagado(ENCENDIDO, 'divoox.com')).toBe('produccion');
    expect(motivoApagado(ENCENDIDO, 'tumbite.com')).toBe('produccion');
    expect(motivoApagado(env({ SITIO_URL: 'https://divoox.com' }))).toBe('produccion');
    expect(bolivarConnectEncendido(ENCENDIDO, 'staging.tumbite.com')).toBe(true);
    expect(bolivarConnectEncendido(ENCENDIDO, 'localhost')).toBe(true);
  });

  it('la dirección es la del ambiente de pruebas de ellos: solo se cambia a localhost', async () => {
    expect(BOLIVAR_CONNECT_PRUEBAS).toBe('https://qa.bolivarconnect.com/v1');
    for (const [url, esperada] of [
      [undefined, 'https://qa.bolivarconnect.com/v1/quotes'],
      ['https://api.bolivarconnect.com', 'https://qa.bolivarconnect.com/v1/quotes'],
      ['https://otro.example.com', 'https://qa.bolivarconnect.com/v1/quotes'],
      ['no es una url', 'https://qa.bolivarconnect.com/v1/quotes'],
      ['http://localhost:8787', 'http://localhost:8787/v1/quotes'],
    ] as const) {
      const { llamadas, fetchFalso } = redFalsa(() => ({
        id: 'q1',
        deliver: { amount: '100000' },
        fee: { amount: '1000' },
        spend: { amount: '101000' },
      }));
      const c = clienteBolivarConnect(env({ BOLIVAR_CONNECT_API_URL: url }), { fetch: fetchFalso });
      await c.cotizar(100_000);
      expect(llamadas[0]?.url).toBe(esperada);
    }
  });
});

describe('importes y datos: enteros de céntimos, nunca coma flotante', () => {
  it('céntimos ↔ texto decimal exacto', () => {
    expect(centimosATexto(92_500)).toBe('925.00');
    expect(centimosATexto(1)).toBe('0.01');
    expect(centimosATexto(10)).toBe('0.10');
    expect(centimosATexto(50_050)).toBe('500.50');
    expect(() => centimosATexto(1.5)).toThrow();
    expect(() => centimosATexto(-1)).toThrow();
    expect(textoACentimos('500.00')).toBe(50_000);
    expect(textoACentimos('500.5')).toBe(50_050);
    expect(textoACentimos('500')).toBe(50_000);
    expect(textoACentimos('5,00')).toBeNull();
    expect(textoACentimos('abc')).toBeNull();
  });
  it('celular y cédula de Venezuela', () => {
    expect(normalizarCelularVE('+58 414-123-4567')).toBe('04141234567');
    expect(normalizarCelularVE('4141234567')).toBe('04141234567');
    expect(normalizarCelularVE('02121234567')).toBeNull(); // un fijo se rechaza
    expect(normalizarCedulaVE('v-12.345.678')).toBe('V12345678');
    expect(normalizarCedulaVE('12345678')).toBeNull();
  });
});

describe('COBRAR: verificar un pago móvil entrante', () => {
  const pedido = { referencia: '0677228552135', montoCentimos: 50_000, pedido: 'recarga:r1' };

  it('manda llave, versión, últimos dígitos, monto exacto en texto y el pedido', async () => {
    const { llamadas, fetchFalso } = redFalsa(() => ({
      estado: 'aprobado',
      pago: { monto: '500.00', referencia: '0677228552135' },
    }));
    const c = clienteBolivarConnect(ENCENDIDO, { fetch: fetchFalso });
    const r = await c.verificarPagoMovil(pedido);
    expect(r).toMatchObject({ estado: 'aprobado', aprobado: true, pagoCentimos: 50_000 });
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0]?.url).toBe(`${BOLIVAR_CONNECT_PRUEBAS}/bancos/bdv/verificaciones`);
    expect(llamadas[0]?.init.method).toBe('POST');
    expect(cabecera(llamadas[0] as Llamada, 'x-api-key')).toBe(LLAVE);
    expect(cabecera(llamadas[0] as Llamada, 'BC-Version')).toBe('2026-11-03');
    expect(JSON.parse(String(llamadas[0]?.init.body))).toEqual({
      referencia: '0677228552135',
      monto: '500.00',
      pedido: 'recarga:r1',
    });
  });

  it('cada resultado del banco se entiende y solo «aprobado» aprueba', async () => {
    for (const [estado, esperado] of [
      ['aprobado', 'aprobado'],
      ['ya_usado', 'ya_usado'],
      ['monto_distinto', 'monto_distinto'],
      ['ambiguo', 'ambiguo'],
      ['no_encontrado', 'no_encontrado'],
      ['algo_nuevo_que_no_conocemos', 'desconocido'],
    ] as const) {
      const { fetchFalso } = redFalsa(() => ({ estado, pedido: 'otro-pedido' }));
      const r = await clienteBolivarConnect(ENCENDIDO, { fetch: fetchFalso }).verificarPagoMovil(
        pedido,
      );
      expect(r.estado).toBe(esperado);
      expect(r.aprobado).toBe(estado === 'aprobado');
    }
  });

  it('«ya usado»: el comprobante ya pagó otro pedido y se dice cuál', async () => {
    const { fetchFalso } = redFalsa(() => ({ estado: 'ya_usado', pedido: 'recarga:r0' }));
    const r = await clienteBolivarConnect(ENCENDIDO, { fetch: fetchFalso }).verificarPagoMovil(
      pedido,
    );
    expect(r).toMatchObject({ aprobado: false, pedidoQueLoUso: 'recarga:r0' });
  });

  it('defensa: un «aprobado» con un monto distinto al del pedido NO aprueba', async () => {
    const { fetchFalso } = redFalsa(() => ({ estado: 'aprobado', pago: { monto: '499.99' } }));
    const r = await clienteBolivarConnect(ENCENDIDO, { fetch: fetchFalso }).verificarPagoMovil(
      pedido,
    );
    expect(r).toMatchObject({ estado: 'monto_distinto', aprobado: false });
  });

  it('con menos de 4 dígitos ni siquiera llama', async () => {
    const { llamadas, fetchFalso } = redFalsa(() => ({ estado: 'aprobado' }));
    const c = clienteBolivarConnect(ENCENDIDO, { fetch: fetchFalso });
    const r = await c.verificarPagoMovil({ ...pedido, referencia: '12 3' });
    expect(r).toMatchObject({ estado: 'referencia_corta', aprobado: false });
    expect(llamadas).toHaveLength(0);
  });

  it('un monto en cero o un pedido raro no llegan al banco', async () => {
    const { llamadas, fetchFalso } = redFalsa(() => ({ estado: 'aprobado' }));
    const c = clienteBolivarConnect(ENCENDIDO, { fetch: fetchFalso });
    await expect(c.verificarPagoMovil({ ...pedido, montoCentimos: 0 })).rejects.toThrow();
    await expect(c.verificarPagoMovil({ ...pedido, pedido: 'a b; drop' })).rejects.toThrow();
    expect(llamadas).toHaveLength(0);
  });

  it('un error del banco trae su código estable, sin su texto ni la llave', async () => {
    const { fetchFalso } = redFalsa(
      () => ({
        error: {
          type: 'upstream_error',
          code: 'bank_unavailable',
          message: 'texto libre',
          request_id: 'req_1',
        },
      }),
      502,
    );
    const c = clienteBolivarConnect(ENCENDIDO, { fetch: fetchFalso });
    const e = await fallo(c.verificarPagoMovil(pedido));
    expect(e).toBeInstanceOf(ErrorBolivarConnect);
    expect(e).toMatchObject({ codigo: 'bank_unavailable', estado: 502, solicitud: 'req_1' });
    expect(e.reintentable).toBe(true);
    expect(JSON.stringify([e.message, e.codigo])).not.toContain(LLAVE);
  });

  it('si no responde, es un fallo reintentable y no se supone nada', async () => {
    const c = clienteBolivarConnect(ENCENDIDO, {
      fetch: (async () => {
        throw new Error('red caída');
      }) as unknown as typeof fetch,
    });
    const e = await fallo(c.verificarPagoMovil(pedido));
    expect(e).toMatchObject({ codigo: 'sin_respuesta', reintentable: true });
  });
});

describe('PAGAR: cotizar y pedir una dispersión', () => {
  const beneficiario = {
    nombre: 'José Marcano',
    cedula: 'V18234112',
    bancoCodigo: '0138',
    telefono: '04141234567',
  };
  const remitente = {
    cedula: 'J123456789',
    nombre: 'Divoox',
    apellido: 'Pagos',
    telefono: '04241234567',
    correo: 'pagos@ejemplo.com',
  };
  const cotizacion = {
    id: 'q-70ec44b5',
    entregaCentimos: 500_000,
    comisionCentimos: 5_000,
    debitaCentimos: 505_000,
    venceEn: null,
  };
  const dispersion = {
    claveIdempotencia: 'retiro:abc12345',
    cotizacion,
    metodo: 'pago_movil' as const,
    beneficiario,
    remitente,
    concepto: 'Retiro Divoox',
  };

  it('cotizar: pide lo que recibe el beneficiario y entiende la respuesta como enteros', async () => {
    const { llamadas, fetchFalso } = redFalsa(() => ({
      id: '70ec44b5-c1df',
      fixed: 'deliver',
      deliver: { asset: 'BS', amount: '5000000' },
      fee: { asset: 'BS', amount: '50000' },
      spend: { asset: 'BS', amount: '5050000' },
      expires_at: '2030-01-01T00:00:00.000Z',
    }));
    const q = await clienteBolivarConnect(ENCENDIDO, { fetch: fetchFalso }).cotizar(5_000_000);
    expect(q).toEqual({
      id: '70ec44b5-c1df',
      entregaCentimos: 5_000_000,
      comisionCentimos: 50_000,
      debitaCentimos: 5_050_000,
      venceEn: '2030-01-01T00:00:00.000Z',
    });
    expect(JSON.parse(String(llamadas[0]?.init.body))).toEqual({
      deliver: { asset: 'BS', amount: 5_000_000 },
    });
  });

  it('cotizar por debajo del mínimo de la red no llama', async () => {
    const { llamadas, fetchFalso } = redFalsa(() => ({}));
    const c = clienteBolivarConnect(ENCENDIDO, { fetch: fetchFalso });
    await expect(c.cotizar(50_000)).rejects.toMatchObject({ codigo: 'monto_bajo_minimo' });
    expect(llamadas).toHaveLength(0);
  });

  it('dispersar: manda la clave de idempotencia, el canal estricto y los datos normalizados', async () => {
    const { llamadas, fetchFalso } = redFalsa(() => ({
      id: '89920401-26da-4f69',
      status: 'submitted',
      bankReference: null,
      feeAmount: '5000',
      totalDebited: '505000',
      method: 'pago_movil',
    }));
    const r = await clienteBolivarConnect(ENCENDIDO, { fetch: fetchFalso }).dispersar({
      ...dispersion,
      beneficiario: { ...beneficiario, telefono: '+58 414 123 4567', cedula: 'v-18234112' },
    });
    expect(r).toMatchObject({
      id: '89920401-26da-4f69',
      desenlace: 'en_curso',
      puedeReintentarConOtraCotizacion: false,
      comisionCentimos: 5_000,
      debitadoCentimos: 505_000,
    });
    const l = llamadas[0] as Llamada;
    expect(l.url).toBe(`${BOLIVAR_CONNECT_PRUEBAS}/payouts`);
    expect(cabecera(l, 'Idempotency-Key')).toBe('retiro:abc12345');
    const cuerpo = JSON.parse(String(l.init.body));
    expect(cuerpo).toMatchObject({
      quoteId: 'q-70ec44b5',
      method: 'pago_movil',
      methodPolicy: 'strict',
      beneficiary: { nationalId: 'V18234112', phone: '04141234567', bankCode: '0138' },
      sender: { nationalId: 'J123456789', phone: '04241234567', nationality: 'VEN' },
      reference: 'Retiro Divoox',
    });
    expect(cuerpo).not.toHaveProperty('amount'); // el monto lo fija la cotización
  });

  it('sin clave de idempotencia no se paga: un reintento de red pagaría dos veces', async () => {
    const { llamadas, fetchFalso } = redFalsa(() => ({}));
    const c = clienteBolivarConnect(ENCENDIDO, { fetch: fetchFalso });
    for (const clave of ['', 'corta', 'tiene espacios y no sirve']) {
      await expect(c.dispersar({ ...dispersion, claveIdempotencia: clave })).rejects.toMatchObject({
        codigo: 'idempotencia_requerida',
      });
    }
    expect(llamadas).toHaveLength(0);
  });

  it('los topes por instrumento y los datos mal puestos se frenan antes de salir', async () => {
    const { llamadas, fetchFalso } = redFalsa(() => ({}));
    const c = clienteBolivarConnect(ENCENDIDO, { fetch: fetchFalso });
    const malo = async (cambio: Record<string, unknown>, codigo: string) =>
      expect(c.dispersar({ ...dispersion, ...cambio })).rejects.toMatchObject({ codigo });
    await malo({ cotizacion: { ...cotizacion, entregaCentimos: 10_000_001 } }, 'limite_excedido');
    await malo({ cotizacion: { ...cotizacion, entregaCentimos: 90_000 } }, 'monto_bajo_minimo');
    await malo(
      { cotizacion: { ...cotizacion, venceEn: '2020-01-01T00:00:00Z' } },
      'cotizacion_vencida',
    );
    await malo(
      { beneficiario: { ...beneficiario, telefono: '02121234567' } },
      'beneficiario_invalido',
    );
    await malo({ beneficiario: { ...beneficiario, cedula: '123' } }, 'beneficiario_invalido');
    await malo({ beneficiario: { ...beneficiario, bancoCodigo: '13' } }, 'beneficiario_invalido');
    await malo({ remitente: { ...remitente, correo: 'sin-arroba' } }, 'remitente_invalido');
    await malo({ concepto: 'ab' }, 'concepto_invalido');
    await malo({ metodo: 'transferencia' }, 'beneficiario_invalido'); // sin cuenta de 20 dígitos
    expect(llamadas).toHaveLength(0);
    // La transferencia sí admite hasta 500.000 Bs.
    const { fetchFalso: ok } = redFalsa(() => ({ id: 'abcdefgh-1', status: 'submitted' }));
    const r = await clienteBolivarConnect(ENCENDIDO, { fetch: ok }).dispersar({
      ...dispersion,
      metodo: 'transferencia',
      cotizacion: { ...cotizacion, entregaCentimos: 50_000_000 },
      beneficiario: { ...beneficiario, cuenta: '01380000123456789012' },
    });
    expect(r.desenlace).toBe('en_curso');
  });

  it('cada estado se traduce y NUNCA se supone: «unknown» es duda, no éxito ni fallo', async () => {
    for (const [status, desenlace, reintento] of [
      ['submitted', 'en_curso', false],
      ['settled', 'liquidado', false],
      ['failed', 'fallido', true],
      ['unknown', 'en_duda', false],
      ['reversed', 'devuelto', false],
      ['algo_nuevo', 'en_duda', false],
    ] as const) {
      const { fetchFalso } = redFalsa(() => ({ id: 'abcdefgh-1', status, reason: 'x' }));
      const r = await clienteBolivarConnect(ENCENDIDO, { fetch: fetchFalso }).dispersar(dispersion);
      expect(r.desenlace).toBe(desenlace);
      expect(r.puedeReintentarConOtraCotizacion).toBe(reintento);
    }
  });

  it('un rechazo de la red viaja como `reason` (201 con failed), no como error', async () => {
    const { fetchFalso } = redFalsa(() => ({
      id: 'abcdefgh-1',
      status: 'failed',
      reason: 'beneficiary_mismatch',
      feeAmount: '0',
    }));
    const r = await clienteBolivarConnect(ENCENDIDO, { fetch: fetchFalso }).dispersar(dispersion);
    expect(r).toMatchObject({
      desenlace: 'fallido',
      motivo: 'beneficiary_mismatch',
      comisionCentimos: 0,
    });
  });

  it('un corte de red a mitad de dispersar se reintenta SOLO con la misma clave', async () => {
    const c = clienteBolivarConnect(ENCENDIDO, {
      fetch: (async () => {
        throw new Error('cortado');
      }) as unknown as typeof fetch,
    });
    const e = await fallo(c.dispersar(dispersion));
    expect(e).toMatchObject({ codigo: 'sin_respuesta', reintentable: true });
  });
});

describe('AVISO (webhook): la firma se comprueba sobre los bytes crudos', () => {
  const cuerpo = JSON.stringify({
    id: '40545',
    eventType: 'payment.settled',
    attempt: 1,
    payload: {
      paymentId: '89920401-26da-4f69-b57d-bc20e0366ce2',
      asset: 'BS',
      amount: '5000000',
      bankReference: '012345678901',
      method: 'pago_movil',
      reference: 'Retiro Divoox',
    },
  });
  const AHORA = 1_785_270_095_123;
  async function firmar(texto: string, marca = String(AHORA), secreto = SECRETO) {
    const k = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secreto),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const f = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${marca}.${texto}`));
    return `sha256=${[...new Uint8Array(f)].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  }

  it('con la firma buena entrega el aviso entendido', async () => {
    const r = await leerAviso(ENCENDIDO, {
      cuerpo,
      firma: await firmar(cuerpo),
      marca: String(AHORA),
      ahoraMs: AHORA + 1_000,
    });
    expect(r).toEqual({
      ok: true,
      aviso: {
        id: '40545',
        tipo: 'payment.settled',
        intento: 1,
        pagoId: '89920401-26da-4f69-b57d-bc20e0366ce2',
        referenciaBanco: '012345678901',
        motivo: null,
        concepto: 'Retiro Divoox',
      },
    });
  });

  it('rechaza: cuerpo cambiado, otro secreto, firma ajena, sin cabeceras', async () => {
    const firma = await firmar(cuerpo);
    const base = { firma, marca: String(AHORA), ahoraMs: AHORA };
    const cambiado = cuerpo.replace('5000000', '9000000');
    expect(await leerAviso(ENCENDIDO, { ...base, cuerpo: cambiado })).toEqual({
      ok: false,
      motivo: 'firma',
    });
    expect(
      await leerAviso(env({ BOLIVAR_CONNECT_WEBHOOK_SECRET: 'whsec_otro_secreto' }), {
        ...base,
        cuerpo,
      }),
    ).toMatchObject({ ok: false, motivo: 'firma' });
    expect(await leerAviso(ENCENDIDO, { ...base, cuerpo, firma: 'sha256=00' })).toMatchObject({
      ok: false,
    });
    expect(await leerAviso(ENCENDIDO, { ...base, cuerpo, firma: null })).toMatchObject({
      ok: false,
    });
    expect(await leerAviso(ENCENDIDO, { ...base, cuerpo, marca: null })).toMatchObject({
      ok: false,
    });
  });

  it('un cuerpo vuelto a escribir (otro espaciado) rompe la firma: es sobre los bytes crudos', async () => {
    const firma = await firmar(cuerpo);
    const reescrito = JSON.stringify(JSON.parse(cuerpo), null, 1);
    expect(reescrito).not.toBe(cuerpo);
    expect(
      await leerAviso(ENCENDIDO, {
        cuerpo: reescrito,
        firma,
        marca: String(AHORA),
        ahoraMs: AHORA,
      }),
    ).toMatchObject({ ok: false, motivo: 'firma' });
  });

  it('un aviso viejo o del futuro (más de 5 minutos) se rechaza aunque la firma sea buena', async () => {
    const firma = await firmar(cuerpo);
    const p = { cuerpo, firma, marca: String(AHORA) };
    expect(await leerAviso(ENCENDIDO, { ...p, ahoraMs: AHORA + 299_000 })).toMatchObject({
      ok: true,
    });
    expect(await leerAviso(ENCENDIDO, { ...p, ahoraMs: AHORA + 301_000 })).toMatchObject({
      ok: false,
    });
    expect(await leerAviso(ENCENDIDO, { ...p, ahoraMs: AHORA - 301_000 })).toMatchObject({
      ok: false,
    });
    expect(
      await firmaAvisoValida({ secreto: SECRETO, cuerpo, firma, marca: 'abc', ahoraMs: AHORA }),
    ).toBe(false);
  });

  it('con la firma buena pero un cuerpo que no se entiende, es «cuerpo»', async () => {
    for (const malo of ['no es json', JSON.stringify({ id: '1', eventType: 'payment.settled' })]) {
      const r = await leerAviso(ENCENDIDO, {
        cuerpo: malo,
        firma: await firmar(malo),
        marca: String(AHORA),
        ahoraMs: AHORA,
      });
      expect(r).toEqual({ ok: false, motivo: 'cuerpo' });
    }
  });

  it('apagado o sin secreto: no lee nada', async () => {
    const firma = await firmar(cuerpo);
    const p = { cuerpo, firma, marca: String(AHORA), ahoraMs: AHORA };
    expect(await leerAviso({} as Env, p)).toEqual({ ok: false, motivo: 'apagado' });
    expect(await leerAviso(env({ BOLIVAR_CONNECT_WEBHOOK_SECRET: undefined }), p)).toEqual({
      ok: false,
      motivo: 'sin_secreto',
    });
    expect(await leerAviso(ENCENDIDO, { ...p, host: 'divoox.com' })).toEqual({
      ok: false,
      motivo: 'apagado',
    });
  });

  describe('la ruta POST /datos/bolivar-connect/aviso', () => {
    const post = async (
      extra: Record<string, unknown>,
      cuerpoTexto: string,
      cab: Record<string, string>,
    ) => {
      const m = mundo(extra);
      const res = await m.crudo('/datos/bolivar-connect/aviso', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...cab },
        body: cuerpoTexto,
      });
      return { estado: res.status, datos: (await res.json().catch(() => ({}))) as any };
    };
    const ahora = () => String(Date.now());

    it('apagada de fábrica: 404, aunque venga una firma buena', async () => {
      const marca = ahora();
      const r = await post({}, cuerpo, {
        'x-signature': await firmar(cuerpo, marca),
        'x-timestamp': marca,
      });
      expect(r.estado).toBe(404);
    });

    it('encendida en pruebas: firma buena 200; mala o vieja 401; cuerpo raro 400; y no escribe nada', async () => {
      const e = {
        BOLIVAR_CONNECT_ENCENDIDO: 'si',
        BOLIVAR_CONNECT_API_KEY: LLAVE,
        BOLIVAR_CONNECT_WEBHOOK_SECRET: SECRETO,
      };
      const marca = ahora();
      const firma = await firmar(cuerpo, marca);
      expect(await post(e, cuerpo, { 'x-signature': firma, 'x-timestamp': marca })).toMatchObject({
        estado: 200,
        datos: { ok: true, id: '40545', tipo: 'payment.settled' },
      });
      expect(
        (await post(e, cuerpo, { 'x-signature': 'sha256=00', 'x-timestamp': marca })).estado,
      ).toBe(401);
      expect((await post(e, cuerpo, { 'x-timestamp': marca })).estado).toBe(401);
      const vieja = String(Date.now() - 600_000);
      expect(
        (
          await post(e, cuerpo, {
            'x-signature': await firmar(cuerpo, vieja),
            'x-timestamp': vieja,
          })
        ).estado,
      ).toBe(401);
      expect(
        (
          await post(e, 'no json', {
            'x-signature': await firmar('no json', marca),
            'x-timestamp': marca,
          })
        ).estado,
      ).toBe(400);
    });

    it('con una llave real encendida sigue siendo 404 (la ruta no existe fuera de pruebas)', async () => {
      const marca = ahora();
      const r = await post(
        {
          BOLIVAR_CONNECT_ENCENDIDO: 'si',
          BOLIVAR_CONNECT_API_KEY: 'sk_live_real_que_no_debe_correr',
          BOLIVAR_CONNECT_WEBHOOK_SECRET: SECRETO,
        },
        cuerpo,
        { 'x-signature': await firmar(cuerpo, marca), 'x-timestamp': marca },
      );
      expect(r.estado).toBe(404);
    });
  });
});

describe('C-BOLIVAR-CONNECT-SOLO-PRUEBAS · lo que el código mismo no puede dejar de cumplir', () => {
  const src = (f: string) => readFileSync(join(__dirname, f), 'utf8');
  const adaptador = src('bolivarConnect.ts');

  it('ninguna llave ni secreto vive en el repositorio y no hay otra dirección que la de pruebas', () => {
    // Un secreto de verdad tiene decenas de caracteres tras el prefijo; los de las pruebas llevan guion bajo y letras sueltas.
    for (const f of ['bolivarConnect.ts', 'rutas/bolivarConnectAviso.ts', 'bolivarConnect.test.ts'])
      expect(src(f), f).not.toMatch(/\bsk_(live|test)_[A-Za-z0-9]{24,}/);
    const direcciones =
      adaptador.match(/https?:\/\/[a-z0-9.-]*bolivarconnect\.com[^\s'"`)]*/gi) ?? [];
    for (const d of direcciones)
      expect(d.startsWith('https://qa.bolivarconnect.com') || d.includes('/docs')).toBe(true);
    expect(adaptador).not.toMatch(/https:\/\/(api|app|www)\.bolivarconnect\.com/);
  });

  it('solo la ruta del aviso importa el adaptador: ninguna otra pieza mueve dinero por él', () => {
    const importadores: string[] = [];
    const ver = (carpeta: string) => {
      for (const n of readdirSync(carpeta)) {
        const ruta = join(carpeta, n);
        if (statSync(ruta).isDirectory()) ver(ruta);
        else if (
          /\.tsx?$/.test(n) &&
          !/\.test\.tsx?$/.test(n) &&
          /from '[^']*\/bolivarConnect'/.test(readFileSync(ruta, 'utf8'))
        )
          importadores.push(ruta.replace(__dirname + '/', ''));
      }
    };
    ver(__dirname);
    expect(importadores.sort()).toEqual(['rutas/bolivarConnectAviso.ts']);
  });

  it('la guarda y las exigencias siguen escritas (quien las quite, rompe esta prueba)', () => {
    expect(adaptador).toContain("startsWith('sk_test_')");
    expect(adaptador).toContain("=== 'produccion'");
    expect(adaptador).toContain("BOLIVAR_CONNECT_ENCENDIDO !== 'si'");
    expect(adaptador).toContain("'Idempotency-Key'");
    expect(adaptador).toContain('iguales(await hmacHex(');
  });
});

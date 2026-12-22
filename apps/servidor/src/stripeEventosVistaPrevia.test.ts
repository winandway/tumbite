import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { conMarcaVistaPrevia, crearStripe, firmaValida, marcarVistaPreviaStripe } from './stripe';
import {
  VENTANA_INICIAL_S,
  duenoDelEvento,
  firmarComoStripe,
  traeEventosPorApi,
  traerEventosStripe,
} from './stripeEventosVistaPrevia';

/**
 * C-STRIPE-SIN-AVISO-POR-VISTA-PREVIA (22 dic 2026, Gerencia): Stripe de prueba admite 16 avisos y cada
 * vista previa creaba el suyo; con más de 16 ramas abiertas se llenaba siempre (15 de 16 el 22 dic).
 * Ahora una vista previa no tiene aviso: marca con su nombre lo que crea, trae sus eventos por la API y
 * se los entrega a su propio receptor, firmados con su secreto. Nunca procesa los de otra.
 */
const YO = 'divoox-preview-mi-rama';
const OTRA = 'divoox-preview-otra-rama';
const SECRETO = 'whsec_secreto-propio-de-prueba';
const HOST = `${YO}.windoce1.workers.dev`;

afterEach(() => {
  marcarVistaPreviaStripe(null);
  vi.unstubAllGlobals();
});

describe('C-STRIPE-SIN-AVISO-POR-VISTA-PREVIA: lo que crea una vista previa lleva su nombre', () => {
  it('marca intentos de pago, suscripciones, transferencias y sesiones de pago (y lo que crean)', () => {
    expect(
      conMarcaVistaPrevia('/payment_intents', { amount: 5, metadata: { pedido_id: 'p1' } }, YO),
    ).toMatchObject({ amount: 5, metadata: { pedido_id: 'p1', vista_previa: YO } });
    for (const r of ['/subscriptions', '/transfers', '/setup_intents'])
      expect(conMarcaVistaPrevia(r, {}, YO)).toEqual({ metadata: { vista_previa: YO } });
    expect(
      conMarcaVistaPrevia(
        '/checkout/sessions',
        {
          mode: 'payment',
          payment_intent_data: { description: 'x', metadata: { recarga_id: 'r' } },
        },
        YO,
      ),
    ).toMatchObject({
      metadata: { vista_previa: YO },
      payment_intent_data: { description: 'x', metadata: { recarga_id: 'r', vista_previa: YO } },
    });
    const sub = conMarcaVistaPrevia('/checkout/sessions', { mode: 'subscription' }, YO);
    expect(sub).toMatchObject({ subscription_data: { metadata: { vista_previa: YO } } });
    expect(sub).not.toHaveProperty('payment_intent_data');
  });

  it('nunca toca otras llamadas ni marca nada fuera de una vista previa', () => {
    const capturar = { amount_to_capture: 5 };
    expect(conMarcaVistaPrevia('/payment_intents/pi_1/capture', capturar, YO)).toBe(capturar);
    expect(conMarcaVistaPrevia('/payment_intents', capturar, null)).toBe(capturar);
    marcarVistaPreviaStripe('site-tumbite-db');
    const cuerpos: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, o: RequestInit) => {
        cuerpos.push(String(o.body ?? ''));
        return new Response('{}', { status: 200 });
      }),
    );
    return (async () => {
      const s = crearStripe('sk_test_x');
      await s?.post('/payment_intents', { amount: 5 });
      marcarVistaPreviaStripe(YO);
      await s?.post('/payment_intents', { amount: 5 });
      expect(cuerpos[0]).not.toContain('vista_previa');
      expect(cuerpos[1]).toContain(`metadata%5Bvista_previa%5D=${YO}`);
    })();
  });

  it('solo una vista previa de verdad, con llave de PRUEBA y su secreto, trae eventos', () => {
    const env = {
      VISTA_PREVIA_BASE: YO,
      STRIPE_SECRET_KEY: 'sk_test_x',
      STRIPE_WEBHOOK_SECRET: SECRETO,
    };
    expect(traeEventosPorApi(HOST, env)).toBe(true);
    expect(traeEventosPorApi('divoox.com', env)).toBe(false);
    expect(traeEventosPorApi('staging.tumbite.com', env)).toBe(false);
    expect(traeEventosPorApi(HOST, { ...env, STRIPE_SECRET_KEY: 'sk_live_x' })).toBe(false);
    expect(traeEventosPorApi(HOST, { ...env, STRIPE_WEBHOOK_SECRET: undefined })).toBe(false);
    expect(traeEventosPorApi(HOST, { ...env, VISTA_PREVIA_BASE: 'site-tumbite-db' })).toBe(false);
  });
});

describe('C-STRIPE-SIN-AVISO-POR-VISTA-PREVIA: de quién es cada evento', () => {
  const stripe = {
    get: vi.fn(async (ruta: string) => {
      if (ruta === '/payment_intents/pi_mio') return { metadata: { vista_previa: YO } } as never;
      if (ruta === '/payment_intents/pi_otro') return { metadata: { vista_previa: OTRA } } as never;
      if (ruta === '/subscriptions/sub_mia') return { metadata: { vista_previa: YO } } as never;
      return { metadata: {} } as never;
    }),
  };
  const ev = (object: Record<string, unknown>, account?: string) => ({ data: { object }, account });

  it('por su propia marca, por la de su intento de pago o por la de su suscripción', async () => {
    expect(await duenoDelEvento(ev({ metadata: { vista_previa: YO } }), stripe)).toBe(YO);
    expect(await duenoDelEvento(ev({ object: 'charge', payment_intent: 'pi_mio' }), stripe)).toBe(
      YO,
    );
    expect(await duenoDelEvento(ev({ object: 'dispute', payment_intent: 'pi_otro' }), stripe)).toBe(
      OTRA,
    );
    expect(
      await duenoDelEvento(
        ev({ parent: { subscription_details: { metadata: { vista_previa: YO } } } }),
        stripe,
      ),
    ).toBe(YO);
    expect(await duenoDelEvento(ev({ object: 'invoice', subscription: 'sub_mia' }), stripe)).toBe(
      YO,
    );
  });

  it('sin marca, o de una cuenta conectada, no es de nadie', async () => {
    expect(await duenoDelEvento(ev({ metadata: {} }), stripe)).toBeNull();
    expect(await duenoDelEvento(ev({ payment_intent: 'pi_sin_marca' }), stripe)).toBeNull();
    expect(
      await duenoDelEvento(ev({ metadata: { vista_previa: YO } }, 'acct_1'), stripe),
    ).toBeNull();
  });
});

describe('C-STRIPE-SIN-AVISO-POR-VISTA-PREVIA: la vuelta trae, filtra, firma y entrega', () => {
  const AHORA = 1_800_000_000;
  const evento = (id: string, created: number, object: Record<string, unknown>) => ({
    id,
    type: 'payment_intent.succeeded',
    created,
    livemode: false,
    data: { object },
  });
  const baseFalsa = (inicial?: string) => {
    const config = new Map<string, string>(inicial ? [['stripe_eventos_desde', inicial]] : []);
    return {
      config,
      prepare: (sql: string) => ({
        bind: (...a: string[]) => ({
          first: async () => (config.has(a[0] ?? '') ? { valor: config.get(a[0] ?? '') } : null),
          run: async () => {
            if (sql.startsWith('INSERT INTO config')) config.set(a[0] ?? '', a[1] ?? '');
            return { meta: { changes: 1 } };
          },
        }),
      }),
    };
  };
  const stripeFalso = (eventos: unknown[]) => {
    const pedidas: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (u: string) => {
        pedidas.push(u);
        if (u.includes('/v1/events'))
          return new Response(JSON.stringify({ data: eventos, has_more: false }), { status: 200 });
        if (u.includes('/v1/payment_intents/pi_mio'))
          return new Response(JSON.stringify({ metadata: { vista_previa: YO } }), { status: 200 });
        return new Response(JSON.stringify({ metadata: {} }), { status: 200 });
      }),
    );
    return pedidas;
  };

  it('entrega solo los suyos, con una firma que el receptor acepta, y avanza la marca', async () => {
    // Stripe los da del más nuevo al más viejo.
    const pedidas = stripeFalso([
      evento('evt_3', AHORA - 10, { object: 'charge', payment_intent: 'pi_mio' }),
      evento('evt_2', AHORA - 20, { metadata: { vista_previa: OTRA } }),
      evento('evt_1', AHORA - 30, { metadata: { vista_previa: YO } }),
    ]);
    const db = baseFalsa();
    const entregados: { id: string; valida: boolean }[] = [];
    const r = await traerEventosStripe(
      {
        DB: db as never,
        VISTA_PREVIA_BASE: YO,
        STRIPE_SECRET_KEY: 'sk_test_x',
        STRIPE_WEBHOOK_SECRET: SECRETO,
      },
      async (cuerpo, firma) => {
        entregados.push({
          id: (JSON.parse(cuerpo) as { id: string }).id,
          valida: await firmaValida(cuerpo, firma, SECRETO),
        });
        return new Response('{}', { status: 200 });
      },
      AHORA,
    );
    expect(entregados).toEqual([
      { id: 'evt_1', valida: true },
      { id: 'evt_3', valida: true },
    ]);
    expect(r).toMatchObject({ leidos: 3, entregados: 2, ajenos: 1 });
    expect(db.config.get('stripe_eventos_desde')).toBe(String(AHORA - 10));
    // La primera vuelta mira los últimos 15 minutos, y pide solo los tipos que el receptor atiende.
    const consulta = decodeURIComponent(pedidas.find((u) => u.includes('/v1/events')) ?? '');
    expect(consulta).toContain(`created[gte]=${AHORA - VENTANA_INICIAL_S - 60}`);
    expect(consulta).toContain('types[0]=');
  });

  it('si el receptor no acepta uno, la marca se queda antes de él y la vuelta siguiente lo repite', async () => {
    stripeFalso([
      evento('evt_b', AHORA - 5, { metadata: { vista_previa: YO } }),
      evento('evt_a', AHORA - 50, { metadata: { vista_previa: YO } }),
    ]);
    const db = baseFalsa(String(AHORA - 100));
    let n = 0;
    await traerEventosStripe(
      {
        DB: db as never,
        VISTA_PREVIA_BASE: YO,
        STRIPE_SECRET_KEY: 'sk_test_x',
        STRIPE_WEBHOOK_SECRET: SECRETO,
      },
      async () => new Response('{}', { status: n++ === 0 ? 409 : 200 }),
      AHORA,
    );
    expect(db.config.get('stripe_eventos_desde')).toBe(String(AHORA - 100));
  });

  it('si no se puede saber de quién es (corte de red), la marca no avanza y se repite', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (u: string) => {
        if (u.includes('/v1/events'))
          return new Response(
            JSON.stringify({
              data: [evento('evt_c', AHORA - 5, { object: 'charge', payment_intent: 'pi_caido' })],
              has_more: false,
            }),
            { status: 200 },
          );
        throw new Error('sin red');
      }),
    );
    const db = baseFalsa(String(AHORA - 100));
    const r = await traerEventosStripe(
      {
        DB: db as never,
        VISTA_PREVIA_BASE: YO,
        STRIPE_SECRET_KEY: 'sk_test_x',
        STRIPE_WEBHOOK_SECRET: SECRETO,
      },
      async () => new Response('{}'),
      AHORA,
    );
    expect(r.ajenos).toBe(0);
    expect(db.config.get('stripe_eventos_desde')).toBe(String(AHORA - 100));
  });

  it('un evento en modo real frena la vuelta', async () => {
    stripeFalso([
      { ...evento('evt_x', AHORA, { metadata: { vista_previa: YO } }), livemode: true },
    ]);
    await expect(
      traerEventosStripe(
        {
          DB: baseFalsa() as never,
          VISTA_PREVIA_BASE: YO,
          STRIPE_SECRET_KEY: 'sk_test_x',
          STRIPE_WEBHOOK_SECRET: SECRETO,
        },
        async () => new Response('{}'),
        AHORA,
      ),
    ).rejects.toThrow(/modo real/);
  });

  it('la firma propia tiene la forma de la de Stripe y falla con otro secreto', async () => {
    const firma = await firmarComoStripe('{"id":"evt"}', SECRETO);
    expect(firma).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
    expect(await firmaValida('{"id":"evt"}', firma, SECRETO)).toBe(true);
    expect(await firmaValida('{"id":"evt"}', firma, 'whsec_otro')).toBe(false);
  });
});

describe('C-STRIPE-SIN-AVISO-POR-VISTA-PREVIA: la vista previa ya no crea aviso en Stripe', () => {
  const raiz = join(import.meta.dirname, '..', '..', '..');
  const guion = readFileSync(join(raiz, 'scripts/vista-previa/vista-previa.mjs'), 'utf8');
  const app = readFileSync(join(raiz, 'apps/servidor/src/app.ts'), 'utf8');

  it('el guion no crea avisos: le da a la vista previa un secreto propio al azar', () => {
    expect(guion).not.toMatch(/stripe\(sk, 'POST', '\/webhook_endpoints'/);
    expect(guion).toContain('secretos.STRIPE_WEBHOOK_SECRET = secretoPropioDelReceptor();');
    expect(guion).toMatch(/whsec_\$\{randomBytes\(32\)/);
  });

  it('el servidor trae los eventos solo en una vista previa y los entrega a su propio receptor', () => {
    expect(app).toMatch(/if \(esHostVistaPrevia\(url\.host\)\) \{\n\s+marcarVistaPreviaStripe/);
    expect(app).toContain('traeEventosPorApi(url.host, c.env) && tocaTraerEventos()');
    expect(app).toContain('`${url.origin}/datos/stripe/aviso`');
  });
});

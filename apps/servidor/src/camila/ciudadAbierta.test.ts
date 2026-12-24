import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../env';
import { conPermisoIaDelChat, mundo } from '../pruebas/ayuda';
import {
  type IdiomaVerdad,
  type Mirada,
  ciudadesNegadas,
  corregirFrases,
  mirarCiudades,
  sinNegarCiudades,
  verdadDeCiudad,
} from './ciudadAbierta';
import { CONOCIMIENTO_DOCS } from './conocimiento';
import { DOCS_PUBLICOS } from './docsPublicos';
import type { CiudadAbierta } from './dondeFunciona';
import { esChino } from './idioma';
import { type LlamadaModelo, usarModeloCamila } from './modelo';

/**
 * C-CAMILA-CIUDADES-DE-LA-BASE, guardián de salida (24 dic 2026) — todos los países. Un conductor de una
 * ciudad abierta escribió «Aquí en Valencia no salen carreras» y Camila le contestó que Valencia «aún no
 * está abierta», copiando cinco respuestas suyas de cuatro días antes que seguían en el hilo.
 */
const NOMBRE: Record<string, [string, string]> = {
  moto: ['Moto', 'Moto'],
  carro: ['Carro', 'Car'],
  comida: ['Comida', 'Food'],
};
const abierta = (nombre: string, servicios = ['moto', 'carro'], pais = 'VE'): CiudadAbierta => ({
  pais,
  clave: nombre.toLowerCase(),
  nombre,
  servicios: servicios.map((id) => ({ id, es: NOMBRE[id]![0], en: NOMBRE[id]![1] })),
});
const valencia = abierta('Valencia');
const guayana = abierta('Puerto Ordaz y San Félix (Ciudad Guayana)', ['moto', 'carro', 'comida']);
const soloComida = abierta('Barquisimeto', ['comida']);
const m = (suya: CiudadAbierta | null = null): Mirada => ({
  ciudades: [abierta('El Vigía'), abierta('Tucaní'), valencia, guayana, soloComida],
  cerradas: ['coro', 'punto fijo'],
  suya,
});
const NIEGA =
  /no hemos llegado|no est[aá] abierta|no hay servicio|not open|no service|还没有|尚未|El Vig[ií]a/i;

describe('C-CAMILA-CIUDADES-DE-LA-BASE: qué frase niega una ciudad abierta', () => {
  it.each([
    // Español
    'Valencia aún no está abierta.',
    'En Valencia todavía no hay servicio.',
    'En Valencia, por ahora, todavía no hay servicio.',
    'Todavía no estamos en Valencia, pero puedes dejar tu cuenta lista.',
    'Te cuento que Valencia aún no está abierta y arrancamos en El Vigía y Tucaní.',
    'No te salen carreras porque Divoox aún no ha llegado a Valencia.',
    'Tu registro queda guardado y te avisamos apenas abramos en Valencia.',
    'Próximamente en Valencia.',
    'En la ciudad de Valencia aún no operamos.',
    'Aún no hemos iniciado operaciones en Valencia.',
    'Todavía no tenemos Divoox en Valencia.',
    'Es normal, porque Divoox todavía no está funcionando en Valencia.',
    'Valencia todavía no forma parte de las ciudades donde operamos.',
    'El servicio en Valencia aún no ha iniciado.',
    'Cuando Valencia esté abierta te llega el aviso.',
    'Estamos comenzando por El Vigía y Tucaní, y Valencia viene después.',
    'No hay carreras porque en Valencia aún no hay servicio activo.',
    'Sí, te entiendo, pero Valencia aún no está abierta.',
    'Si eres de Valencia, todavía no hay servicio en Valencia.',
    // Las cuatro que se escapaban
    'Valencia abre pronto.',
    'Todavía no hemos lanzado en Valencia.',
    'Estamos preparando el lanzamiento en Valencia.',
    'Valencia está en espera de apertura.',
    // Inglés
    "Valencia isn't open yet.",
    'There is no service in Valencia yet.',
    'We are not in Valencia yet.',
    "We'll let you know as soon as we open in Valencia.",
    'Divoox is not available in Valencia at the moment.',
    'Coming soon to Valencia.',
    'Valencia is still closed.',
    // Chino
    'Valencia 目前还没有开放。',
    '我们尚未在 Valencia 提供服务。',
    'Valencia 即将开通。',
    '我们还没有进入 Valencia。',
    'Valencia 还不能使用 Divoox。',
  ])('niega Valencia: %s', (frase) => {
    expect(ciudadesNegadas(frase, '', m())).toEqual([valencia]);
  });

  it.each([
    'Tu ciudad aún no está abierta.',
    'Todavía no hay servicio en tu ciudad.',
    'Todavía no hemos llegado a tu ciudad.',
    'Ahí todavía no estamos. Te avisamos apenas abramos.',
    'Divoox está arrancando en El Vigía y Tucaní.',
    'Por ahora solo estamos en El Vigía y Tucaní.',
    'Your city is not open yet.',
    'For now we only operate in El Vigía and Tucaní.',
    'Divoox 目前只在 El Vigía 和 Tucaní 运营。',
    '您所在的城市目前还没有开通。',
  ])('dice el lugar sin nombrarlo: es la de la cuenta o la que dijo la persona: %s', (frase) => {
    expect(ciudadesNegadas(frase, 'no salen carreras', m(valencia))).toEqual([valencia]);
    expect(ciudadesNegadas(frase, 'aqui en valencia no salen carreras', m())).toEqual([valencia]);
    // Sin ciudad de la cuenta ni dicha por la persona, no se cambia nada.
    expect(ciudadesNegadas(frase, 'no salen carreras', m())).toEqual([]);
  });

  it('las tres respuestas reales de la semana se siguen detectando', () => {
    for (const frase of [
      'Valencia aún no está abierta y arrancamos en El Vigía y Tucaní.',
      'Divoox está arrancando en El Vigía y Tucaní, en el estado Mérida.',
      'En Valencia todavía no hay servicio.',
    ])
      expect(
        ciudadesNegadas(frase, 'Aquí en Valencia no salen carreras', m(valencia)),
        frase,
      ).toEqual([valencia]);
  });

  it('«tu ciudad» de una cuenta de otra zona nunca acaba hablando de la que se nombró', () => {
    const f = 'En Valencia sí hay viajes. Todavía no hemos llegado a tu ciudad.';
    const dicho = '¿ya trabajan en Valencia?';
    // La cuenta es de una zona cerrada: no se cambia nada.
    expect(corregirFrases(f, dicho, { ...m(), otraZona: true })).toBe(f);
    // La cuenta es de otra ciudad abierta: se habla de esa.
    const vigia = m().ciudades[0]!;
    expect(ciudadesNegadas(f, dicho, m(vigia)).map((c) => c?.nombre)).toEqual(['El Vigía']);
    // La persona nombró una que no está abierta: tampoco.
    expect(ciudadesNegadas(f, '¿y en Coro?', m(valencia))).toEqual([]);
  });

  it('una ciudad de nombre compuesto se reconoce por cualquiera de sus partes', () => {
    for (const f of [
      'Puerto Ordaz aún no está abierta.',
      'En San Félix todavía no hay servicio.',
      'Ciudad Guayana isn’t open yet.',
    ])
      expect(ciudadesNegadas(f, '', m()), f).toEqual([guayana]);
  });

  it.each([
    // Una ciudad que de verdad no está abierta.
    ['Coro aún no está abierta.', ''],
    ['En Punto Fijo todavía no hay servicio.', ''],
    ['En Caracas aún no hay servicio, pero en Valencia sí.', ''],
    ['Ya estamos en Valencia y todavía no en Coro.', ''],
    ['En tu ciudad todavía no hay servicio.', '¿ya están en Coro?'],
    ['Ahí todavía no estamos.', '¿trabajan en Caracas?'],
    ['Caracas is not open yet, but Valencia is.', ''],
    ['Coro 目前还没有开放。', ''],
    ['Valencia (España) aún no está abierta.', ''],
    ['Todavía no estamos en todas las ciudades de Venezuela.', ''],
    // Un servicio que ahí de verdad está cerrado, u otra cosa que no es la ciudad.
    ['Comida aún no está disponible en Valencia.', ''],
    ['En Valencia todavía no hay servicio de Comida.', ''],
    ['Food is not available in Valencia yet.', ''],
    ['Valencia 目前还没有外卖服务。', ''],
    ['Todavía no está disponible en Valencia.', '¿puedo pedir comida en Valencia?'],
    ['Te avisamos apenas abramos Comida en Valencia.', ''],
    ['Esa función no está abierta en Valencia.', ''],
    ['En Valencia esa función aún no está disponible.', ''],
    ['El pago con tarjeta todavía no está disponible en Valencia.', ''],
    ['No tenemos oficina en Valencia.', ''],
    ['That option is not available in Valencia yet.', ''],
    ['Tu cuenta de Valencia aún no está activa.', ''],
    ['El conductor de Valencia no está disponible ahora.', ''],
    ['Todavía no hay viajes en Barquisimeto.', ''],
    // Sin lugar en la oración, no se niega una ciudad.
    ['Aún no hay viajes en tu historial.', ''],
    ['Aún no salen carreras porque tu cuenta está en revisión.', ''],
    ['Todavía no hay carreras cerca de ti; acércate al centro y deja la app abierta.', ''],
    ['Si no llegamos a tiempo, te avisamos. No llegamos a tiempo.', ''],
    ['Todavía no hay viajes para ti.', 'aquí en Valencia no salen carreras'],
    ['Todavía no está abierta.', 'aquí en Valencia no salen carreras'],
    ['Aún no hay servicio.', 'aquí en Valencia no salen carreras'],
    ['Te avisamos apenas abramos.', 'aquí en Valencia no salen carreras'],
    // Con el lugar, pero lo que se niega no es la ciudad.
    ['Aún no hay viajes en Valencia.', ''],
    ['Aquí en Valencia no salen carreras a esta hora.', ''],
    ['En Valencia todavía no hay servicio de grúa.', ''],
    ['En Valencia no hay servicio de zarandaja.', ''],
    ['No hay servicio de grúa en Valencia.', ''],
    ['No tenemos servicio técnico en Valencia.', ''],
    ['En Valencia todavía no hay servicio.', '¿tienen servicio de grúa en Valencia?'],
    ['Preguntaste por el servicio de grúa. En Valencia todavía no hay servicio.', ''],
    ['No llegamos a tiempo a Valencia con tu paquete.', ''],
    ['Hoy no hay servicio en Valencia por la lluvia.', ''],
    ['Tu pago aún no ha llegado a Valencia.', ''],
    ['El conductor aún no ha llegado a Valencia.', ''],
    ['El grupo de Valencia todavía no está activo.', ''],
    ['Aquí no hemos empezado a revisar tus papeles.', ''],
    ['En tu zona no hay carreras ahora mismo.', ''],
    ['¿Te aparece que Valencia no está abierta?', ''],
    ['No es cierto que Valencia no está abierta.', ''],
    ['Te dije que Valencia aún no está abierta y me equivoqué.', ''],
    ['您还没有在 Valencia 上线。', ''],
    // Las cuatro formas nuevas, sin nombrar una ciudad abierta.
    ['Tu ciudad abre pronto.', ''],
    ['Todavía no hemos lanzado esa función.', ''],
    ['Estamos preparando el lanzamiento en Coro.', ''],
    ['Tu caso está en espera de apertura.', ''],
    // Condicional, cierta o de otra cosa.
    ['La app te muestra lo que hay en tu dirección y, si todavía no llegamos, te avisa.', ''],
    [
      'Si en tu ciudad todavía no hay viajes, tu cuenta queda creada y te avisamos apenas abramos.',
      '',
    ],
    ['If we are not there yet, the app offers “Notify me when it arrives.”', ''],
    ['Ahora mismo no hay pedidos cerca de ti en Valencia.', ''],
    [
      'Las carreras dependen de los pedidos que haya cerca. Divoox está arrancando en Venezuela.',
      '',
    ],
    ['En Valencia ya funcionan Moto y Carro.', ''],
    ['Cuando empecemos a revisar tus papeles te avisamos.', ''],
    ['No estamos seguros de cuál es tu placa.', ''],
    ['Tu perfil no está activo todavía: falta la foto.', ''],
    // Lo del conductor, su viaje y su app, con su cuenta en una ciudad abierta.
    ['El viaje aún no ha iniciado.', ''],
    ['El conductor aún no ha llegado.', ''],
    ['Moto aún no está activado en tu cuenta.', ''],
    ['Tu app no está abierta, por eso no suena.', ''],
    ['Todavía no te hemos aprobado en Valencia.', ''],
    ['Solo tienes que abrir la app en Valencia y conectarte.', ''],
    ['No trips are ringing yet because you are offline.', ''],
    ['Your driver has not arrived yet.', ''],
    ['您还没有开启定位服务。', ''],
    ['La app te dirá «Todavía no llegamos a tu zona».', ''],
  ])('deja salir: %s', (frase, dicho) => {
    expect(ciudadesNegadas(frase, dicho, m(valencia))).toEqual([]);
  });

  it('las guías públicas y los textos fijos no lo disparan, salvo los que dicen que en tu ciudad no estamos', () => {
    const textos: string[] = [];
    const juntar = (x: unknown): void => {
      if (typeof x === 'string') textos.push(x);
      else if (x && typeof x === 'object') Object.values(x).forEach(juntar);
    };
    juntar([DOCS_PUBLICOS, CONOCIMIENTO_DOCS]);
    const frases = textos.flatMap((t) => t.split(/(?<=[.!?…])\s+|\n+/));
    expect(frases.length).toBeGreaterThan(5000);
    const saltan = frases.filter((f) => ciudadesNegadas(f, '', m(valencia)).length);
    expect(saltan.filter((f) => !/tu ciudad|your city/.test(f))).toEqual([]);
    expect(saltan.length).toBeLessThan(6);
  });

  it.each([
    [
      'Hola. Valencia aún no está abierta. Te avisamos apenas abramos en Valencia.\nTus papeles ya están aprobados.',
      'Hola. Divoox ya funciona en Valencia: Moto y Carro.\nTus papeles ya están aprobados.',
    ],
    // Lo que esperaba esa apertura se quita; lo que es de la persona, no.
    [
      'Valencia aún no está abierta. En cuanto abramos te llegan carreras. Toca «Avísame cuando llegue». Falta tu cédula.',
      'Divoox ya funciona en Valencia: Moto y Carro. Falta tu cédula.',
    ],
    [
      'En Valencia todavía no hay servicio. Tu cuenta queda lista y te avisamos apenas abramos.',
      'Divoox ya funciona en Valencia: Moto y Carro. Tu cuenta queda lista.',
    ],
    [
      'Valencia aún no está abierta. Estamos arrancando en El Vigía y Tucaní. Cuando llegue tu conductor, dile el código.',
      'Divoox ya funciona en Valencia: Moto y Carro. Cuando llegue tu conductor, dile el código.',
    ],
    // Una espera sin negación detrás se queda.
    ['Te avisamos apenas abramos.', 'Te avisamos apenas abramos.'],
    // En la misma oración también va algo importante.
    [
      'Todavía no estamos en Valencia, pero si hay heridos llama al 911.',
      'Divoox ya funciona en Valencia: Moto y Carro. Si hay heridos llama al 911.',
    ],
    [
      'En Valencia todavía no hay servicio y tu caso es el F-1234.',
      'Divoox ya funciona en Valencia: Moto y Carro. Tu caso es el F-1234.',
    ],
    [
      'Tu registro queda guardado y te avisamos apenas abramos en Valencia, y falta la foto de tu cédula.',
      'Divoox ya funciona en Valencia: Moto y Carro. Tu registro queda guardado. Falta la foto de tu cédula.',
    ],
    [
      '- Valencia aún no está abierta, por eso tu cuenta no recibe carreras.\n- Tu saldo es 5 USD.',
      '- Divoox ya funciona en Valencia: Moto y Carro.\n- Tu saldo es 5 USD.',
    ],
  ])('cambia solo la oración que niega y deja lo demás igual: %s', (antes, despues) => {
    expect(corregirFrases(antes, '', m())).toBe(despues);
  });

  it('la verdad no se niega a sí misma, en ningún idioma', () => {
    for (const idioma of ['es', 'en', 'zh'] as IdiomaVerdad[])
      for (const c of [valencia, guayana, soloComida]) {
        const v = verdadDeCiudad(c, idioma);
        expect(ciudadesNegadas(v, 'no salen carreras en Valencia', m(valencia)), v).toEqual([]);
        expect(esChino(v)).toBe(idioma === 'zh');
      }
  });
});

const VIEJAS = [
  'Valencia aún no está abierta. Estamos arrancando en El Vigía y Tucaní.',
  'En Valencia todavía no hay servicio. Te avisamos apenas abramos ahí.',
  'Por ahora solo estamos en El Vigía y Tucaní.',
  'Tu ciudad aún no está abierta, por eso no te salen carreras.',
  'Todavía no hemos llegado a Valencia, pero tu cuenta queda lista.',
];

/** Un sitio con Moto abierta en Valencia y El Vigía, y Coro cerrada. */
async function sitio(extra: Record<string, string> = {}) {
  const w = mundo(
    {
      YAD_TOKEN: 'tok',
      ADMIN_CORREOS: 'equipo@windoce.com',
      DEEPSEEK_API_KEY: 'x'.repeat(24),
      ...extra,
    },
    { host: 'staging.tumbite.com' },
  );
  const admin = await w.cuenta('admin', 'Soporte Divoox');
  await w.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
    .bind(
      'pasajeros_pais:VE',
      JSON.stringify({
        servicios: ['moto', 'carro'],
        solicitudMarca: '50218051',
        abiertoPor: admin.id,
        abiertoEn: '2026-11-16',
        nota: '',
      }),
    )
    .run();
  const abrir = async (id: string, nombre: string, lat: number, lng: number) => {
    const r = await w.llamar(
      'POST',
      '/datos/admin/viajes/ciudades',
      {
        servicio: 'moto',
        motivo: 'Abrir Moto en la ciudad',
        zona: { id, nombre, lat, lng, radioKm: 15, zonaHoraria: 'America/Caracas' },
      },
      admin.token,
    );
    expect(r.estado).toBe(201);
  };
  await abrir('VE-CAR-VALENCIA', 'Valencia', 10.1621, -68.0077);
  await abrir('VE-MER-VIGIA', 'El Vigía', 8.6135, -71.6509);
  await w.DB.prepare(
    `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('VE-FAL-CORO', 'Coro', 'VE', 'USD', 'America/Caracas', 11.4, -69.6, 15, 1)`,
  ).run();
  /** Un conductor con su cuenta en esa zona. */
  const conductor = async (zona = 'VE-CAR-VALENCIA') => {
    const u = await w.cuenta('repartidor', 'Conductor Ejemplo');
    await w.DB.prepare('INSERT OR IGNORE INTO repartidores (usuario_id) VALUES (?)')
      .bind(u.id)
      .run();
    const r = await w.DB.prepare('UPDATE repartidores SET zona_id = ? WHERE usuario_id = ?')
      .bind(zona, u.id)
      .run();
    expect(r.meta.changes).toBe(1);
    return u;
  };
  return { w, conductor };
}

/** El hilo real, sin nombre ni datos: cuenta en la ciudad, cinco respuestas viejas y la pregunta. */
async function hiloReal(responder: LlamadaModelo, conCuenta = true) {
  const { w, conductor } = await sitio();
  await conPermisoIaDelChat(w.DB);
  const u = conCuenta ? await conductor() : null;
  const decir = async (texto: string, idioma = 'es') =>
    (
      await w.llamar('POST', '/datos/camila/mensaje', { texto, canal: 'web' }, u?.token, {
        'x-idioma': idioma,
        'cf-ipcountry': 'VE',
        ...(u ? {} : { 'x-camila-visita': 'visita-de-prueba'.padEnd(40, 'v') }),
      })
    ).datos.respuesta as string;
  usarModeloCamila(async () => ({ partes: [{ text: 'Cuéntame.' }], entrada: 1, salida: 1 }));
  await decir('hola, una consulta de la app');
  const persona = (await w.DB.prepare(
    "SELECT persona_id AS id FROM camila_mensajes WHERE autor = 'persona' LIMIT 1",
  ).first<{ id: string }>())!.id;
  for (const [i, texto] of VIEJAS.entries())
    await w.DB.batch(
      (
        [
          ['persona', conCuenta ? '¿Y las carreras?' : '¿Y las carreras en Valencia?', 0],
          ['camila', texto, 1],
        ] as const
      ).map(([autor, t, mas]) =>
        w.DB.prepare(
          `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en)
           VALUES (?, ?, 'web', ?, ?, datetime('now', ?))`,
        ).bind(`v${i}-${mas}`, persona, autor, t, `-${5000 - i * 10 - mas} minutes`),
      ),
    );
  const llamadas: Parameters<LlamadaModelo>[1][] = [];
  usarModeloCamila(async (env, p) => {
    llamadas.push(p);
    return responder(env, p);
  });
  const guardados = async () =>
    (
      await w.DB.prepare(
        "SELECT texto FROM camila_mensajes WHERE autor = 'camila' AND id LIKE 'v%' ORDER BY id",
      ).all<{ texto: string }>()
    ).results.map((x) => x.texto);
  return { w, decir, llamadas, guardados };
}
const dice =
  (text: string): LlamadaModelo =>
  async () => ({ partes: [{ text }], entrada: 1, salida: 1 });
/** Un modelo que copia lo último que «él» contestó en el hilo: lo que pasó en producción. */
const copiaLoViejo: LlamadaModelo = async (_env, p) => {
  const suyas = p.turnos
    .filter((t) => t.role === 'model')
    .flatMap((t) => t.parts.map((x) => ('text' in x ? x.text : '')))
    .filter((t) => /Valencia|El Vig/.test(t));
  return { partes: [{ text: suyas.at(-1) ?? 'Cuéntame más.' }], entrada: 1, salida: 1 };
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  usarModeloCamila(null);
});

describe('C-CAMILA-CIUDADES-DE-LA-BASE: el hilo real de Valencia', () => {
  it('«Aquí en Valencia no salen carreras» nunca recibe que la ciudad no está abierta', async () => {
    const e = await hiloReal(copiaLoViejo);
    const r = await e.decir('Aquí en Valencia no salen carreras');
    expect(r).toBeTruthy();
    expect(r).not.toMatch(NIEGA);
  });

  it('las respuestas viejas que niegan la ciudad no llegan al modelo, y en la base siguen igual', async () => {
    const e = await hiloReal(copiaLoViejo);
    const r = await e.decir('¿ya están trabajando en Valencia?');
    const p = e.llamadas.at(0)!;
    // La instrucción buena ya iba: lo que fallaba era el historial.
    expect(p.sistema).toMatch(/Dónde funciona hoy \(leído ahora de la base[^\n]*Valencia/);
    const suyas = JSON.stringify(p.turnos.filter((t) => t.role === 'model'));
    expect(suyas).not.toMatch(NIEGA);
    expect(suyas).toMatch(/Divoox ya funciona en Valencia: Moto/);
    expect(suyas).toMatch(/pero tu cuenta queda lista|Divoox ya funciona/);
    expect(r).not.toMatch(NIEGA);
    expect(await e.guardados()).toEqual(VIEJAS);
  });

  it.each([
    [
      'es',
      '¿ya están trabajando en Valencia?',
      VIEJAS[0]!,
      /^Divoox ya funciona en Valencia: Moto\.$/,
    ],
    [
      'es',
      '¿ya están trabajando en mi ciudad?',
      VIEJAS[3]!,
      /^Divoox ya funciona en Valencia: Moto\.$/,
    ],
    [
      'en',
      'are you already working in Valencia?',
      "Valencia isn't open yet. We are starting in El Vigía.",
      /^Divoox is already open in Valencia: Moto\.$/,
    ],
    [
      'zh',
      '你们在 Valencia 已经开始工作了吗？',
      'Valencia 目前还没有开放。',
      /^Divoox 已在 Valencia 开通.摩托车。$/,
    ],
  ])(
    'si el modelo la niega igual (%s), sale la verdad de la base',
    async (idioma, dicho, mala, verdad) => {
      const e = await hiloReal(dice(mala));
      expect(await e.decir(dicho, idioma)).toMatch(verdad);
    },
  );

  it('un visitante sin cuenta que nombró la ciudad antes tampoco recibe el «apenas abramos»', async () => {
    const e = await hiloReal(dice('Te avisamos apenas abramos en tu ciudad.'), false);
    expect(await e.decir('¿y cuándo empiezan entonces?')).toMatch(/Divoox ya funciona en Valencia/);
  });

  it('una ciudad que de verdad no está abierta, o un servicio cerrado ahí, se contesta tal cual', async () => {
    for (const [dicho, buena] of [
      ['¿puedo trabajar en Coro?', 'En Coro todavía no hay servicio.'],
      ['¿puedo pedir almuerzo en Valencia?', 'Comida aún no está disponible en Valencia.'],
    ] as const) {
      const e = await hiloReal(dice(buena));
      expect(await e.decir(dicho)).toBe(buena);
    }
  });

  it('si falla la lectura de la base, sale lo que escribió el modelo y el error queda registrado', async () => {
    const { w } = await sitio();
    const ENV = { SITIO_URL: 'https://staging.tumbite.com' } as Env;
    const errores = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const texto = 'Te avisamos apenas abramos en tu ciudad. Tu caso es el F-1234.';
    const c = (db: D1Database) => ({
      db,
      env: ENV,
      persona: { id: 'p-1', usuario_id: null } as never,
      sinCuenta: false,
      pregunta: '¿y cuándo empiezan?',
    });
    const falla = (que: RegExp) =>
      new Proxy(w.DB, {
        get: (db, k) =>
          k === 'prepare'
            ? (sql: string) => {
                if (!que.test(sql)) return db.prepare(sql);
                // Como la base de verdad: falla al leer, no al preparar.
                const leer = async () => {
                  throw new Error('D1_ERROR: base ocupada');
                };
                const consulta = { bind: () => consulta, all: leer, first: leer };
                return consulta;
              }
            : Reflect.get(db, k),
      });
    // Las ciudades sí se leen; falla el hilo de la persona.
    expect(await mirarCiudades(falla(/camila_mensajes/), ENV, null)).not.toBeNull();
    for (const que of [/camila_mensajes/, /FROM zonas/]) {
      errores.mockClear();
      expect(await sinNegarCiudades(c(falla(que)), texto)).toEqual({ texto, cambio: false });
      expect(errores.mock.calls.flat().join(' ')).toMatch(/ciudadAbierta.*base ocupada/);
    }
  });

  it('candado: el guardián no trae nombres de ciudades escritos a mano', () => {
    const codigo = readFileSync(join(__dirname, 'ciudadAbierta.ts'), 'utf8').replace(
      /\/\*[\s\S]*?\*\/|\/\/.*/g,
      '',
    );
    expect(codigo).not.toMatch(/Valencia|Vig[ií]a|Tucan|Guayana|Maracay|M[ée]rida|Caracas/i);
  });
});

/** Lo mismo por WhatsApp, de punta a punta: entra el aviso de Meta y se mira lo que se le manda. */
async function porWhatsapp(respuesta: string, pregunta = 'Aquí en Valencia no salen carreras') {
  const secreto = 'secreto-de-prueba-de-la-app';
  const { w, conductor } = await sitio({
    META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
    META_WHATSAPP_PHONE_ID: '1000000000000001',
    META_APP_SECRET: secreto,
    WHATSAPP_HUELLA_SECRETO: 'huella-de-prueba-'.repeat(3),
  });
  const u = await conductor();
  const celular = '584121234567';
  await w.DB.prepare(
    "UPDATE usuarios SET idioma = 'es', telefono = ?, telefono_canonico = ? WHERE id = ?",
  )
    .bind(`+${celular}`, celular, u.id)
    .run();
  const enviados: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (!String(url).includes('graph.facebook.com')) return new Response('{}');
    const b = JSON.parse(String(init?.body)) as { text?: { body: string } };
    if (b.text) enviados.push(b.text.body);
    return new Response(JSON.stringify({ messages: [{ id: `wamid.s${enviados.length}` }] }));
  });
  usarModeloCamila(dice(respuesta));
  const cuerpo = JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              contacts: [{ profile: { name: 'Persona' }, wa_id: celular }],
              messages: [
                {
                  from: celular,
                  timestamp: '1',
                  id: 'wamid.1',
                  type: 'text',
                  text: { body: pregunta },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  const r = await w.crudo('/datos/whatsapp/aviso', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hub-signature-256': `sha256=${createHmac('sha256', secreto).update(cuerpo).digest('hex')}`,
    },
    body: cuerpo,
  });
  expect(r.status).toBe(200);
  expect(enviados).toHaveLength(1);
  // El formato del chat pone cada idea en su renglón: aquí se miran las palabras.
  return enviados[0]!.replace(/\s+/g, ' ');
}

describe('C-CAMILA-CIUDADES-DE-LA-BASE: por WhatsApp solo cambia la oración que niega', () => {
  const PREGUNTA = '¿Puedo viajar con mi perro grande y una bicicleta plegable?';
  it.each([
    'Primero: si hay heridos llama al 911. Tu saldo de 12,00 USD no se toca. En Valencia todavía no hay servicio de grúa.',
    'Aún no hay viajes en tu historial. Si pagaste, ya se lo pasé a una persona con el caso F-1234.',
    'Aún no salen carreras porque tu cuenta está en revisión. Falta la foto de tu cédula: súbela en la app.',
    'Todavía no hay carreras cerca de ti; acércate al centro y deja la app abierta.',
  ])('sale íntegra: %s', async (buena) => {
    expect(await porWhatsapp(buena, PREGUNTA)).toBe(buena);
  });

  it('la oración que niega sale con la verdad, y el resto del mensaje, igual', async () => {
    expect(
      await porWhatsapp(
        'Si hay heridos llama al 911. Valencia aún no está abierta. Tu caso es el F-1234.',
        PREGUNTA,
      ),
    ).toBe(
      'Si hay heridos llama al 911. Divoox ya funciona en Valencia: Moto. Tu caso es el F-1234.',
    );
  });
});

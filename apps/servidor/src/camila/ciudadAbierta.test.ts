import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { conPermisoIaDelChat, mundo } from '../pruebas/ayuda';
import {
  type IdiomaVerdad,
  type Mirada,
  ciudadesNegadas,
  corregirFrases,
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
    'El servicio de Moto todavía no está disponible en Valencia.',
    'Aún no hay viajes en Valencia.',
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
    // Inglés
    "Valencia isn't open yet.",
    'There is no service in Valencia yet.',
    'We are not in Valencia yet.',
    "We'll let you know as soon as we open in Valencia.",
    'Divoox is not available in Valencia at the moment.',
    'Coming soon to Valencia.',
    'Valencia is still closed.',
    'Rides aren’t available in Valencia yet.',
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
    'Ahí todavía no estamos. Te avisamos apenas abramos.',
    'Divoox está arrancando en El Vigía y Tucaní.',
    'Por ahora solo estamos en El Vigía y Tucaní.',
    'Your city is not open yet.',
    'For now we only operate in El Vigía and Tucaní.',
    'Divoox 目前只在 El Vigía 和 Tucaní 运营。',
  ])('sin nombrarla, niega la de la cuenta o la que dijo la persona: %s', (frase) => {
    expect(ciudadesNegadas(frase, 'no salen carreras', m(valencia))).toEqual([valencia]);
    expect(ciudadesNegadas(frase, 'aqui en valencia no salen carreras', m())).toEqual([valencia]);
  });

  it('en chino la ciudad puede ir traducida: también se ve, y se contesta con lo de la base', () => {
    expect(ciudadesNegadas('瓦伦西亚目前还没有开放。', '瓦伦西亚没有订单', m(valencia))).toEqual([
      null,
    ]);
    expect(verdadDeCiudad(null, 'zh', m(valencia))).toMatch(/Valencia 开通/);
    expect(verdadDeCiudad(null, 'zh', m())).toMatch(/Valencia/);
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

  it('las guías públicas y los textos fijos no lo disparan, salvo los que dicen «te avisamos apenas abramos»', () => {
    const textos: string[] = [];
    const juntar = (x: unknown): void => {
      if (typeof x === 'string') textos.push(x);
      else if (x && typeof x === 'object') Object.values(x).forEach(juntar);
    };
    juntar([DOCS_PUBLICOS, CONOCIMIENTO_DOCS]);
    const frases = textos.flatMap((t) => t.split(/(?<=[.!?…])\s+|\n+/));
    expect(frases.length).toBeGreaterThan(5000);
    const saltan = frases.filter((f) => ciudadesNegadas(f, '', m(valencia)).length);
    expect(
      saltan.filter(
        (f) =>
          !/apenas (abramos|lleguemos)|as soon as we (open|arrive)|we open in|about to open|we’re not in your city/.test(
            f,
          ),
      ),
    ).toEqual([]);
    expect(saltan.length).toBeLessThan(15);
  });

  it('cambia solo la frase que niega y deja lo demás igual', () => {
    expect(
      corregirFrases(
        'Hola. Valencia aún no está abierta. Te avisamos apenas abramos en Valencia.\nTus papeles ya están aprobados.',
        '',
        m(),
      ),
    ).toBe('Hola. Divoox ya funciona en Valencia: Moto y Carro. Tus papeles ya están aprobados.');
  });

  it('la verdad no se niega a sí misma, en ningún idioma', () => {
    for (const idioma of ['es', 'en', 'zh'] as IdiomaVerdad[])
      for (const c of [valencia, guayana, soloComida, null]) {
        const v = verdadDeCiudad(c, idioma, m());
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

/** El hilo real, sin nombre ni datos: cuenta en la ciudad, cinco respuestas viejas y la pregunta. */
async function hiloReal(responder: LlamadaModelo, conCuenta = true) {
  const w = mundo(
    { YAD_TOKEN: 'tok', ADMIN_CORREOS: 'equipo@windoce.com', DEEPSEEK_API_KEY: 'x'.repeat(24) },
    { host: 'staging.tumbite.com' },
  );
  await conPermisoIaDelChat(w.DB);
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
  const u = conCuenta ? await w.cuenta('repartidor', 'Conductor Ejemplo') : null;
  if (u) {
    await w.DB.prepare('INSERT OR IGNORE INTO repartidores (usuario_id) VALUES (?)')
      .bind(u.id)
      .run();
    const r = await w.DB.prepare(
      "UPDATE repartidores SET zona_id = 'VE-CAR-VALENCIA' WHERE usuario_id = ?",
    )
      .bind(u.id)
      .run();
    expect(r.meta.changes).toBe(1);
  }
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

afterEach(() => usarModeloCamila(null));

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

  it('candado: el guardián no trae nombres de ciudades escritos a mano', () => {
    const codigo = readFileSync(join(__dirname, 'ciudadAbierta.ts'), 'utf8').replace(
      /\/\*[\s\S]*?\*\/|\/\/.*/g,
      '',
    );
    expect(codigo).not.toMatch(/Valencia|Vig[ií]a|Tucan|Guayana|Maracay|M[ée]rida|Caracas/i);
  });
});

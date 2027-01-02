import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app';
import { bandeja } from '../consultaRevision';
import { usarTransporteCorreo } from '../correo';
import { escenario, otraIp } from '../pruebas/soporteCamila';
import { despacharRevisiones } from '../segundaRevision';
import { marcarSoloPersonas } from './atencionPersonas';
import { VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import { personaPorId, versionExplicita } from './memoria';
import { anotarQueVinoDeLaApp } from '../casosSoporte/casos';
import { usarModeloCamila } from './modelo';

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO (decisión de control, 26 dic 2026) — todos los países. Ninguna lectura AUTOMÁTICA
 * (una puerta que se abre con una llave y no con la sesión de una persona, o un guion) entrega lo de quien pidió
 * que no se usen sus datos con IA, ni le contesta; ni lo que alguien escribió DENTRO de una app sin el permiso de la
 * app (condición del auditor de tiendas). Se recorren TODAS las rutas registradas, así que una puerta nueva
 * cae aquí sola: aunque exija un filtro o lea con una función de otro archivo, abre con la llave y no está en la lista.
 *
 * Qué NO cubre: una puerta que revise los datos ANTES que la llave (contesta lo mismo con ella que sin ella), una
 * que reciba la llave en una cabecera distinta de las de `CABECERAS`, las de los sitios de pruebas (no abren en
 * producción) y una consulta escrita a mano sobre la base.
 */
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  usarModeloCamila(null);
  usarTransporteCorreo(null);
});

const SRC = join(__dirname, '..');
const RAIZ = join(SRC, '../../..');
const leer = (ruta: string) => readFileSync(ruta, 'utf8');

/** Las llaves que ABREN una puerta de este servidor: con cada una se llama a todas las rutas. */
const ABREN = {
  GERENTE_SECRETO: 's'.repeat(48),
  GERENCIA_CAMILA_SECRETO: 'g'.repeat(48),
  CAMILA_FALLOS_TOKEN: 'f'.repeat(48),
  RELOJ_SECRETO: 'r'.repeat(48),
  MUDANZA_SECRETO: 'm'.repeat(48),
  CASOS_SOPORTE_TOKEN: 'c'.repeat(48),
};
/** Las que no: con qué se identifica Divoox ante otro, o firmas que no entregan mensajes de personas. */
const NO_ABREN: Record<string, string> = {
  INTERNO_SECRETO_ACTUAL: 'firma entre nuestros servidores: posiciones y avisos, sin soporte',
  INTERNO_SECRETO_ANTERIOR: 'la anterior de la de arriba, mientras rota',
  INTERNO_LLAVE_ID: 'el nombre de la llave, no la llave',
  INTERNO_LLAVE_ID_ANTERIOR: 'el nombre de la llave, no la llave',
  AVISOS_SECRETO: 'firma lo que mandamos al servicio de tiempo real',
  AVISOS_LLAVE_ID: 'el nombre de la llave, no la llave',
  PASE_SECRETO_ACTUAL: 'firma el pase de la persona a su propio viaje',
  PASE_SECRETO_ANTERIOR: 'la anterior de la de arriba, mientras rota',
  PASE_LLAVE_ID: 'el nombre de la llave, no la llave',
  PASE_LLAVE_ID_ANTERIOR: 'el nombre de la llave, no la llave',
  WHATSAPP_HUELLA_SECRETO: 'para no guardar el número, solo su huella',
  VERIFICADOR_CLAVE: 'firma lo que mandamos al verificador',
  FLEX_LLAVE_WEBHOOKS: 'firma los avisos a las empresas de Flex',
  META_WHATSAPP_TOKEN: 'con ella mandamos por WhatsApp',
  META_WHATSAPP_VERIFY_TOKEN: 'Meta comprueba la dirección: se le devuelve su propio reto',
  META_APP_SECRET: 'comprueba la firma de lo que ENTRA de Meta',
  META_CAPI_TOKEN: 'con ella medimos anuncios',
  YAD_TOKEN: 'con ella mandamos correos',
  DEEPSEEK_API_KEY: 'el proveedor de Camila; lo que sale se prueba en atencionPersonas.test.ts',
  // C-GASTOS-CONECTADOS: con ellas solo LEEMOS cuánto cobra cada proveedor.
  ELEVENLABS_API_KEY: 'con ella leemos el plan y el próximo cobro de las voces',
  EXPO_FACTURACION_TOKEN: 'con ella leemos el plan de las compilaciones y si está pagado',
  META_ADS_TOKEN: 'con ella leemos lo gastado en anuncios',
  CLOUDFLARE_FACTURACION_TOKEN: 'con ella leemos el uso facturable de la nube',
  CAMILA_ESCUCHA_LLAVE:
    'con ella sale un audio a transcribir; el de quien pidió solo personas no sale (percepcion/escucha.test.ts)',
};

/** El buzón del equipo (`ADMIN_CORREOS` de `escenario`): lo leen personas. */
const EQUIPO = 'equipo@windoce.com';
/** La ciudad de los casos de las gerencias en estas pruebas. */
const ZONA_CASOS = 'zona-de-casos';
type E = Awaited<ReturnType<typeof escenario>>;
/**
 * Una persona con todo lo de soporte: conversación, caso de Flex, ticket con su cuenta, otro sin ella y un fallo.
 * `palabra` va en todo lo que ESCRIBIÓ. Con `app`, lo escribió dentro de una app (y su nombre es otro, para medir
 * solo lo escrito); `permiso` dice si dio el de la app.
 */
async function conTodo(
  e: E,
  palabra: string,
  celular: string,
  n: number,
  app?: { permiso: boolean },
) {
  const nombre = app ? (app.permiso ? 'Olga' : 'Nora') : palabra;
  const canal = app ? 'app' : 'web';
  const u = await e.cuenta('cliente', `${nombre} Ejemplo`);
  const correo = `${palabra.toLowerCase()}ejemplo@gmail.com`;
  const de = `p-${u.id}`;
  const t = `t-${palabra}`;
  const correr = (sql: string, ...v: unknown[]) =>
    e.m.DB.prepare(sql)
      .bind(...v)
      .run();
  await correr(
    'UPDATE usuarios SET correo = ?, correo_canonico = ?, telefono = ?, telefono_canonico = ? WHERE id = ?',
    correo,
    correo,
    `+${celular}`,
    celular,
    u.id,
  );
  await correr('UPDATE camila_personas SET correo = ?, mensajes = 1 WHERE id = ?', correo, de);
  if (app)
    await correr(
      'UPDATE camila_personas SET permiso_ia = ?, permiso_ia_version = ? WHERE id = ?',
      app.permiso ? 1 : 0,
      versionExplicita(VERSION_PERMISO_IA_CHAT, 'app'),
      de,
    );
  for (const [id, cuenta, escrito] of [
    [t, u.id, correo],
    [`${t}-2`, null, `${palabra}.Ejemplo@gmail.com`],
  ])
    await e.m.DB.batch([
      e.m.DB.prepare(
        "INSERT INTO tickets (id, codigo, tipo, nombre, correo, asunto, usuario_id, datos_json) VALUES (?1, 'cod-' || ?1, 'soporte', ?2, ?3, ?2, ?4, json_object('desde', ?5))",
      ).bind(id, nombre, escrito, cuenta, canal),
      e.m.DB.prepare(
        "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto) VALUES ('m-' || ?1, ?1, 'persona', ?2)",
      ).bind(id, `${palabra} escribió en su ticket`),
    ]);
  await correr(
    "INSERT INTO camila_mensajes (id, persona_id, autor, canal, texto, creado_en) VALUES (?1, ?2, 'persona', ?4, ?3, datetime('now', '-10 minutes'))",
    `cm-${palabra}`,
    de,
    `${palabra} escribió en el chat`,
    canal,
  );
  await correr(
    "INSERT INTO camila_casos (id, persona_id, resumen, motivo) VALUES (?, ?, ?, 'ayuda')",
    `k-${palabra}`,
    de,
    `Flex · ${palabra} pregunta por su envío`,
  );
  await correr(
    "INSERT INTO camila_fallos (id, huella, codigo, tipo, titulo, reportes) VALUES (?1, ?1, ?1, 'otro', ?2, 1)",
    `f-${palabra}`,
    `${palabra} no puede entrar`,
  );
  await correr(
    "INSERT INTO camila_reportes_fallo (id, persona_id, fallo_id, tipo, estado, inicial, completo_en) VALUES (?, ?, ?, 'otro', 'completo', ?, datetime('now'))",
    `r-${palabra}`,
    de,
    `f-${palabra}`,
    `${palabra} no puede entrar`,
  );
  // Lo suyo en los casos de las gerencias («C-214»): como gerencia que pide y como cuenta afectada.
  await e.m.DB.batch([
    e.m.DB.prepare(
      "INSERT INTO socios_flota (id, usuario_id, nombre, codigo, zona_id) VALUES ('sf-' || ?1, ?2, ?1, 'F-' || ?1, ?3)",
    ).bind(nombre, u.id, ZONA_CASOS),
    e.m.DB.prepare(
      "INSERT INTO soporte_personas (id, cargo, ref_id, zona_id, codigo) VALUES ('sp-' || ?1, 'fleet_partner', 'sf-' || ?1, ?2, ?3)",
    ).bind(nombre, ZONA_CASOS, `NOV-${n}`),
    ...[1, 2].map((k) =>
      e.m.DB.prepare(
        "INSERT INTO casos_soporte (id, numero, persona_id, zona_id, pais, afectado_tipo, afectado_id, afectado_nombre, resumen, hilo) VALUES (?1, ?2, ?3, ?4, 'US', ?5, ?6, ?7, ?8, ?1)",
      ).bind(
        `cs-${k === 1 ? palabra : nombre}-${k}`,
        n * 10 + k,
        k === 1 ? `sp-${nombre}` : 'sp-otra',
        ZONA_CASOS,
        k === 1 ? '' : 'cliente',
        k === 1 ? null : u.id,
        k === 1 ? '' : nombre,
        k === 1 ? `${palabra} pide ayuda` : `Retiro de ${nombre}`,
      ),
    ),
  ]);
  if (app) await anotarQueVinoDeLaApp(e.m.DB, `cs-${palabra}-1`);
  return {
    u,
    de,
    ids: [
      `C-${n}1`,
      `C-${n}2`,
      `NOV-${n}`,
      de,
      t,
      `k-${palabra}`,
      `f-${palabra}`,
      `r-${palabra}`,
      u.id,
    ],
  };
}

const mundoConLlaves = async () => {
  const e = await escenario(ABREN);
  await e.m.DB.prepare(
    "INSERT INTO zonas (id, nombre, pais, lat, lng) VALUES (?, 'Novi', 'US', 42.48, -83.47)",
  )
    .bind(ZONA_CASOS)
    .run();
  // La gerencia sin marca que pidió los casos donde ellas son las afectadas.
  await e.m.DB.prepare(
    "INSERT INTO soporte_personas (id, cargo, ref_id, zona_id, codigo) VALUES ('sp-otra', 'fleet_partner', 'sf-otra', ?, 'NOV-3')",
  )
    .bind(ZONA_CASOS)
    .run();
  const marcada = await conTodo(e, 'Zafiro', '584140000001', 1);
  const libre = await conTodo(e, 'Rubiela', '584140000002', 2);
  // Lo mismo escrito DENTRO de una app: sin el permiso de la app y con él.
  const sinPermiso = await conTodo(e, 'Topacio', '584140000004', 4, { permiso: false });
  const conPermiso = await conTodo(e, 'Esmeralda', '584140000005', 5, { permiso: true });
  // La marca llega por SU CUENTA; su ticket sin sesión y su fallo cuelgan de otras fichas o de su correo.
  await marcarSoloPersonas(e.m.DB, (await personaPorId(e.m.DB, marcada.de))!);
  return { e, marcada, libre, sinPermiso, conPermiso };
};
/** Todas las llaves a la vez: la de cada puerta va en su cabecera. */
const conLlave = async (e: E, ruta: string, bearer: string) => {
  const r = await e.m.crudo(ruta, {
    headers: {
      authorization: `Bearer ${bearer}`,
      'x-reloj-secreto': ABREN.RELOJ_SECRETO,
      'x-mudanza-secreto': ABREN.MUDANZA_SECRETO,
      ...otraIp(),
    },
  });
  return { estado: r.status, texto: await r.text() };
};
const BEARERS = [
  ABREN.GERENTE_SECRETO,
  ABREN.GERENCIA_CAMILA_SECRETO,
  ABREN.CAMILA_FALLOS_TOKEN,
  ABREN.CASOS_SOPORTE_TOKEN,
];

/** Cómo se presenta cada llave. */
const CABECERAS: Record<string, string>[] = [
  ...BEARERS.map((b) => ({ authorization: `Bearer ${b}` })),
  { 'x-reloj-secreto': ABREN.RELOJ_SECRETO },
  { 'x-mudanza-secreto': ABREN.MUDANZA_SECRETO },
];
/** Una llamada como en producción (las de los sitios de pruebas no abren con este nombre). */
const enProduccion = (e: E, metodo: string, ruta: string, cabeceras: object, cuerpo: object = {}) =>
  e.m.crudo(`https://divoox.com${ruta}`, {
    method: metodo,
    headers: { 'content-type': 'application/json', ...otraIp(), ...cabeceras },
    ...(['GET', 'HEAD'].includes(metodo) ? {} : { body: JSON.stringify(cuerpo) }),
  });

/**
 * Todo lo que HOY se abre con una llave en producción, y qué hace con lo de una persona marcada. Si esta lista sale
 * en rojo hay una puerta nueva: si entrega soporte, pasa por `apartarSoloPersonas` y por `escritoEnLaApp.ts` (lo
 * escrito dentro de una app sin su permiso no sale); si le escribe, la rechaza.
 */
const SE_ABREN: Record<string, string> = {
  'GET /datos/gerente/tickets': 'la aparta; lo escrito en la app, solo con su permiso',
  'GET /datos/gerente/camila/hilos': 'la aparta; lo escrito en la app, solo con su permiso',
  'GET /datos/camila-fallos/casos-flex': 'la aparta',
  'GET /datos/camila-fallos/reportes': 'la aparta',
  'POST /datos/gerente/tickets/:id/responder': 'no le contesta (409)',
  'POST /datos/gerente/camila/hilos/:persona/responder': 'no le contesta (409)',
  'POST /datos/gerente/camila/casos/:id/cerrar': 'cierra sin escribirle: se permite',
  'POST /datos/gerente/camila/correo': 'por ahí ENTRA su correo a Camila, que respeta la marca',
  'GET /datos/casos-soporte/puerta/personas': 'la aparta',
  'GET /datos/casos-soporte/puerta/casos':
    'la aparta; el contador dice cuántos hay, sin decir de quién',
  'GET /datos/casos-soporte/puerta/casos/:ref': 'como si no existiera (404)',
  'GET /datos/casos-soporte/puerta/casos/:ref/capturas/:adjunto': 'como si no existiera (404)',
  'GET /datos/casos-soporte/puerta/buscar': 'la aparta',
  'GET /datos/casos-soporte/puerta/soluciones': 'lo aprendido, sin datos de nadie',
  'POST /datos/casos-soporte/puerta/soluciones/:id': 'corrige lo aprendido, sin datos de nadie',
  'POST /datos/casos-soporte/puerta/casos':
    'no le escribe si ella lo pide (409); si es la afectada, lo abre y devuelve solo el número',
  'POST /datos/casos-soporte/puerta/casos/:ref/paso':
    'no le escribe (409); la nota solo interna se permite y devuelve solo el número',
  'POST /datos/casos-soporte/puerta/casos/:ref/cerrar':
    'no le escribe (409); siendo la afectada, sin aviso para ella se permite',
  'PUT /datos/casos-soporte/puerta/personas/:codigo/correo':
    'no cambia a dónde se le escribe (409)',
  'POST /datos/reloj': 'la vuelta de cada minuto: la retoma y la segunda revisión la apartan',
  'POST /datos/interno/mudanza': 'pasa las filas de una base a otra: devuelve cuentas de filas',
  'POST /datos/respaldo': 'la copia de la base: devuelve cuántas tablas y filas',
  'GET /datos/interno-stripe/avisos': 'Stripe, sin soporte',
  'GET /datos/interno-stripe/plataforma': 'Stripe, sin soporte',
  'POST /datos/interno-stripe/avisos/principal/eventos': 'Stripe, sin soporte',
  'POST /datos/interno-stripe/avisos/conectadas': 'Stripe, sin soporte',
  'POST /datos/interno-stripe/connect/alta': 'Stripe, sin soporte',
};

/** Las puertas que hoy entregan soporte con una llave. Una nueva pone esta lista en rojo: se mira y se suma. */
const PUERTAS = [
  '/datos/camila-fallos/casos-flex',
  '/datos/camila-fallos/reportes',
  '/datos/casos-soporte/puerta/buscar',
  '/datos/casos-soporte/puerta/casos',
  '/datos/casos-soporte/puerta/casos/:ref',
  '/datos/casos-soporte/puerta/personas',
  '/datos/gerente/camila/hilos',
  '/datos/gerente/tickets',
];

describe('C-CAMILA-SOPORTE-SIN-PERMISO: ninguna lectura automática entrega lo de quien pidió sin IA', () => {
  it('cada llave del servidor está clasificada: abre una puerta (y se barre) o dice por qué no', () => {
    const llaves = [
      ...leer(join(SRC, 'env.ts')).matchAll(
        /^ {2}([A-Z][A-Z0-9_]*(?:SECRETO|SECRET|LLAVE|CLAVE|TOKEN|_KEY)[A-Z0-9_]*):/gm,
      ),
    ].map((m) => m[1]!);
    const DE_AFUERA =
      /^(STRIPE|TURNSTILE|TWILIO|LIVEKIT|LABSMOBILE|SMSMASIVO|GOOGLE|FAL_|VAPID|EXPO|CHECKR|BOLIVAR_CONNECT|RESEND)/;
    expect(llaves.length).toBeGreaterThan(20);
    expect(
      llaves.filter((k) => !(k in ABREN) && !(k in NO_ABREN) && !DE_AFUERA.test(k)),
      'llave nueva: ponla en ABREN si con ella alguien entra a leer, o en NO_ABREN con su motivo',
    ).toEqual([]);
  });

  it('todas las rutas que se leen, con cada llave: nada de la persona marcada ni lo escrito en la app sin su permiso, y lo demás sí sale', async () => {
    const { e, marcada, libre, sinPermiso, conPermiso } = await mundoConLlaves();
    const rutas = [
      ...new Set(
        app.routes
          .filter((r) => ['GET', 'ALL'].includes(r.method) && r.path.startsWith('/datos/'))
          .map((r) => r.path)
          .filter((r) => !r.includes('*')),
      ),
    ];
    expect(rutas.length).toBeGreaterThan(300);
    const entregan = new Set<string>();
    const entreganLoDeLaApp = new Set<string>();
    const todos = [marcada, libre, sinPermiso, conPermiso].flatMap((p) => p.ids);
    for (const ruta of rutas) {
      const ids = ruta.includes(':') ? todos : ['C-12', 'C-22', 'C-41', 'C-51'];
      for (const id of ids)
        for (const bearer of BEARERS) {
          const r = await conLlave(
            e,
            `${ruta.replace(/:\w+/g, id)}?estado=todos&todos=1&q=${id}`,
            bearer,
          );
          expect(r.texto, `${ruta} entrega lo de quien pidió sin IA`).not.toMatch(/Zafiro/i);
          expect(r.texto, `${ruta} entrega lo escrito en la app sin permiso`).not.toMatch(
            /Topacio/i,
          );
          if (/Rubiela/i.test(r.texto)) entregan.add(ruta);
          if (/Esmeralda/i.test(r.texto)) entreganLoDeLaApp.add(ruta);
        }
    }
    expect([...entregan].sort()).toEqual(PUERTAS);
    // Con su permiso sale por las mismas. (La lista de gerencias dice quiénes son, no lo que escribieron.)
    expect([...entreganLoDeLaApp].sort()).toEqual(
      PUERTAS.filter((r) => r !== '/datos/casos-soporte/puerta/personas'),
    );
  }, 300_000);

  it('una conversación mixta sale sin lo de la app, y si lo que espera respuesta está en la app, no sale', async () => {
    const { e, libre } = await mundoConLlaves();
    const decir = (id: string, canal: string, minutos: number, texto: string, resto = '') =>
      e.m.DB.prepare(
        `INSERT INTO camila_mensajes (id, persona_id, autor, canal, texto, herramienta, creado_en) VALUES (?, ?, ?, ?, ?, ?, datetime('now', ?))`,
      )
        .bind(
          id,
          libre.de,
          resto ? 'camila' : 'persona',
          canal,
          texto,
          resto === 'x' ? null : resto || null,
          `-${minutos} minutes`,
        )
        .run();
    const hilo = async () => {
      const r = await conLlave(e, '/datos/gerente/camila/hilos', ABREN.GERENCIA_CAMILA_SECRETO);
      expect(r.texto).not.toMatch(/Ópalo/);
      const { hilos } = JSON.parse(r.texto) as {
        hilos: { id: string; escribio_en_la_app: boolean; mensajes: { texto: string }[] }[];
      };
      return hilos.find((h) => h.id === libre.de);
    };
    // Lo que Camila guarda de un formulario sale mientras nada venga de la app.
    await decir('mx-0', 'web', 9, 'Quedó guardado: su correo.', 'formulario');
    expect(await hilo()).toMatchObject({ escribio_en_la_app: false });
    expect((await hilo())!.mensajes).toHaveLength(2);
    await decir('mx-1', 'app', 8, 'Ópalo escrito en la app');
    // Lo que espera respuesta está en la app: queda para el equipo, y por aquí tampoco se contesta.
    expect(await hilo()).toBeUndefined();
    const responder = () =>
      enProduccion(
        e,
        'POST',
        `/datos/gerente/camila/hilos/${libre.de}/responder`,
        {
          authorization: `Bearer ${ABREN.GERENCIA_CAMILA_SECRETO}`,
          'x-quien': 'gerencia',
          'x-idioma': 'es',
        },
        { texto: 'Hola, te escribe la puerta.' },
      );
    const no = await responder();
    expect(no.status).toBe(409);
    expect(await no.text()).toContain('dentro de la app');
    // Vuelve a escribir por WhatsApp: sale lo de fuera, sin lo de la app ni lo que lo puede repetir.
    await decir('mx-2', 'app', 7, 'Ópalo, dice Camila en la app', 'x');
    await decir('mx-3', 'whatsapp', 6, 'Quedó guardado: Ópalo', 'formulario');
    await decir('mx-4', 'whatsapp', 5, 'Rubiela sigue por WhatsApp');
    const h = await hilo();
    expect(h!.escribio_en_la_app).toBe(true);
    expect(h!.mensajes.map((m) => m.texto)).toEqual([
      'Rubiela escribió en el chat',
      'Rubiela sigue por WhatsApp',
    ]);
    expect((await responder()).status).toBe(200);
  });

  it('un ticket sale entero o no sale: el de la web con una segunda respuesta y el que no dice de dónde vino, no', async () => {
    const { e, sinPermiso, conPermiso } = await mundoConLlaves();
    const DB = e.m.DB;
    const salen = async () => {
      const r = await conLlave(e, '/datos/gerente/tickets?estado=todos', ABREN.GERENTE_SECRETO);
      return (JSON.parse(r.texto) as { tickets: { id: string }[] }).tickets.map((t) => t.id).sort();
    };
    const CON = ['t-Esmeralda', 't-Rubiela', 't-Rubiela-2'];
    expect(await salen()).toEqual(CON);
    const responder = (id: string) =>
      enProduccion(
        e,
        'POST',
        `/datos/gerente/tickets/${id}/responder`,
        { authorization: `Bearer ${ABREN.GERENTE_SECRETO}`, 'x-idioma': 'es' },
        { texto: 'Hola, te escribe la puerta.' },
      );
    const no = await responder('t-Topacio');
    expect(no.status).toBe(409);
    expect(await no.text()).toContain('dentro de la app');
    expect((await responder('t-Esmeralda')).status).toBe(200);
    const otro = (t: string) =>
      DB.prepare(
        "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto) VALUES ('seg-' || ?1, ?1, 'persona', 'y otra cosa')",
      )
        .bind(t)
        .run();
    // Sin cuenta solo se contesta desde el enlace del correo; con cuenta, también desde la app.
    await otro('t-Rubiela');
    await otro('t-Rubiela-2');
    expect(await salen()).toEqual(['t-Esmeralda', 't-Rubiela-2']);
    await DB.prepare("UPDATE tickets SET datos_json = '{}' WHERE id = 't-Rubiela-2'").run();
    expect(await salen()).toEqual(['t-Esmeralda']);
    // El que abrió el equipo, donde la persona no escribió nada, sí.
    await DB.prepare(
      "INSERT INTO tickets (id, codigo, tipo, nombre, correo, asunto, usuario_id, datos_json) VALUES ('t-equipo', 'cod-equipo', 'soporte', 'Ana', 'ana@ejemplo.com', 'Aviso', ?, '{\"origen\":\"equipo\"}')",
    )
      .bind(sinPermiso.u.id)
      .run();
    expect(await salen()).toEqual(['t-Esmeralda', 't-equipo']);
    // El permiso se mira en cada lectura.
    await DB.prepare('UPDATE camila_personas SET permiso_ia = 0 WHERE id = ?')
      .bind(conPermiso.de)
      .run();
    expect(await salen()).toEqual(['t-equipo']);
  });

  it('el reporte que mandó la app no sale aunque el chat ya no tenga sus mensajes, y el caso al que se sumó algo de la app tampoco', async () => {
    const { e, libre } = await mundoConLlaves();
    const DB = e.m.DB;
    const lee = async (ruta: string) =>
      (await conLlave(e, `/datos/camila-fallos/${ruta}`, ABREN.CAMILA_FALLOS_TOKEN)).texto;
    expect(await lee('reportes?todos=1')).toMatch(/Rubiela/);
    await DB.prepare(
      'UPDATE camila_reportes_fallo SET contexto_json = \'{"app":"divoox/0.1.104"}\' WHERE id = \'r-Rubiela\'',
    ).run();
    expect(await lee('reportes?todos=1')).not.toMatch(/Rubiela/);
    expect(await lee('casos-flex')).toMatch(/Rubiela/);
    await DB.prepare(
      "INSERT INTO camila_mensajes (id, persona_id, autor, canal, texto) VALUES ('cx', ?, 'persona', 'app', 'otra cosa')",
    )
      .bind(libre.de)
      .run();
    expect(await lee('casos-flex')).not.toMatch(/Rubiela/);
  });

  it('lo que se abre con una llave en producción es una lista cerrada', async () => {
    const e = await escenario(ABREN);
    const rutas = new Set(
      app.routes
        .filter((r) => r.path.startsWith('/datos/') && !r.path.includes('*'))
        .flatMap((r) =>
          (r.method === 'ALL' ? ['GET', 'POST'] : [r.method]).map((x) => `${x} ${r.path}`),
        ),
    );
    expect(rutas.size).toBeGreaterThan(1000);
    const abren = new Set<string>();
    for (const una of rutas) {
      const [metodo, ruta] = una.split(' ') as [string, string];
      const estado = async (cabeceras: object) =>
        (await enProduccion(e, metodo, ruta.replace(/:\w+/g, 'x1'), cabeceras)).status;
      const cerrada = await estado({});
      for (const cabecera of CABECERAS) if ((await estado(cabecera)) !== cerrada) abren.add(una);
    }
    expect([...abren].sort()).toEqual(Object.keys(SE_ABREN).sort());
  }, 180_000);

  it('por ninguna puerta con llave se le contesta: 409, nada guardado ni enviado, y su caso sigue abierto', async () => {
    // Siempre a las 12:40 UTC: a esa hora el reloj, que es una de las puertas, le manda al equipo el resumen de fallos.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date().setUTCHours(12, 40, 0, 0));
    const { e, marcada, libre } = await mundoConLlaves();
    const DB = e.m.DB;
    const cuantos = async (persona: string, ticket: string) => {
      const a = await DB.prepare(
        "SELECT COUNT(*) AS n FROM camila_mensajes WHERE persona_id = ? AND autor <> 'persona'",
      )
        .bind(persona)
        .first<number>('n');
      const b = await DB.prepare(
        "SELECT COUNT(*) AS n FROM ticket_mensajes WHERE ticket_id LIKE ? || '%' AND autor <> 'persona'",
      )
        .bind(ticket)
        .first<number>('n');
      return Number(a) + Number(b);
    };
    const abiertos = () =>
      DB.prepare(
        "SELECT (SELECT COUNT(*) FROM camila_casos WHERE id = 'k-Zafiro' AND estado = 'abierto') + (SELECT COUNT(*) FROM tickets WHERE id LIKE 't-Zafiro%' AND estado = 'abierto') AS n",
      ).first<number>('n');
    const cuerpo = { texto: 'Hola, te escribe la puerta.', cerrar: true };
    const responder = (ruta: string, llave: string) =>
      enProduccion(
        e,
        'POST',
        ruta,
        { authorization: `Bearer ${llave}`, 'x-quien': 'gerencia', 'x-idioma': 'es' },
        cuerpo,
      );
    const hilo = (id: string) =>
      responder(`/datos/gerente/camila/hilos/${id}/responder`, ABREN.GERENCIA_CAMILA_SECRETO);
    const ticket = (id: string) =>
      responder(`/datos/gerente/tickets/${id}/responder`, ABREN.GERENTE_SECRETO);
    const antes = e.correos.length;
    // Su hilo, su ticket con cuenta y el que abrió sin ella, con su correo escrito de otra forma.
    for (const r of [
      await hilo(marcada.de),
      await ticket('t-Zafiro'),
      await ticket('t-Zafiro-2'),
    ]) {
      expect(r.status).toBe(409);
      expect(await r.text()).toContain('pidió ser atendida por el equipo');
    }
    // Y por cualquier otra que se abra con una llave, con cada identificador suyo.
    for (const una of Object.keys(SE_ABREN)) {
      const [metodo, ruta] = una.split(' ') as [string, string];
      if (metodo === 'GET' || /correo$|cerrar$|respaldo|mudanza/.test(ruta)) continue;
      for (const id of ruta.includes(':') ? marcada.ids : [''])
        for (const cabecera of CABECERAS) {
          const r = await enProduccion(
            e,
            metodo,
            ruta.replace(/:\w+/g, id),
            { ...cabecera, 'x-quien': 'gerencia' },
            cuerpo,
          );
          expect(await r.text(), una).not.toMatch(/Zafiro/i);
        }
    }
    expect(await cuantos(marcada.de, 't-Zafiro')).toBe(0);
    expect(await abiertos()).toBe(3);
    // A ella no le llega nada, ni a nadie de fuera algo que la nombre. Al equipo sí: es su resumen diario de fallos,
    // que arma el código y leen personas.
    const salieron = e.correos.slice(antes);
    const alEquipo = salieron.filter((c) => c.para === EQUIPO);
    expect(salieron.filter((c) => c.para !== EQUIPO)).toEqual([]);
    const nombran = alEquipo.filter((c) => /zafiro/i.test(c.texto));
    expect(nombran.map((c) => /Fallos que reportaron los usuarios/.test(c.texto))).toEqual([true]);
    expect(e.whatsapps).toEqual([]);
    // A la otra sí se le contesta: la prueba mide algo.
    expect((await hilo(libre.de)).status).toBe(200);
    expect((await ticket('t-Rubiela')).status).toBe(200);
    expect(await cuantos(libre.de, 't-Rubiela')).toBe(2);
    // Cerrar su caso sin escribirle sí se puede.
    const cierre = await enProduccion(e, 'POST', '/datos/gerente/camila/casos/k-Zafiro/cerrar', {
      authorization: `Bearer ${ABREN.GERENCIA_CAMILA_SECRETO}`,
      'x-quien': 'gerencia',
    });
    expect(cierre.status).toBe(200);
    expect(await cuantos(marcada.de, 't-Zafiro')).toBe(0);
  });

  it('una respuesta de la segunda revisión que ya estaba en la fila no sale si la persona pide personas', async () => {
    const { e, marcada, libre } = await mundoConLlaves();
    const DB = e.m.DB;
    for (const [p, palabra] of [
      [marcada, 'Zafiro'],
      [libre, 'Rubiela'],
    ] as const)
      await DB.prepare(
        "INSERT INTO revision_gerencia (respuesta, codigo, evidencia, caso, pregunta_id, ultimo, persona, cuenta, destino, datos) VALUES ('Hola', 'abc1234', 'apps/x.ts', ?1, ?2, ?2, ?3, ?4, ?5, 1)",
      )
        .bind(
          `k-${palabra}`,
          `cm-${palabra}`,
          p.de,
          p.u.id,
          `${palabra.toLowerCase()}ejemplo@gmail.com`,
        )
        .run();
    await despacharRevisiones({ ...e.m.extra, DB } as never, DB);
    const { results } = await DB.prepare(
      'SELECT caso, estado FROM revision_gerencia ORDER BY caso',
    ).all();
    expect(results).toEqual([
      { caso: 'k-Rubiela', estado: 'enviado' },
      { caso: 'k-Zafiro', estado: 'descartado' },
    ]);
  });

  it('las que escriben con llave no devuelven conversaciones: lista cerrada, con su motivo', () => {
    const EXENTAS: Record<string, string> = {
      'rutas/gerente.ts /gerente/tickets/:id/responder':
        'devuelve si salió; a quien pidió personas, 409',
      'rutas/gerente.ts /gerente/camila/hilos/:persona/responder':
        'devuelve si salió; a quien pidió personas, 409',
      'rutas/gerente.ts /gerente/camila/correo':
        'por ahí ENTRA el correo de la persona a Camila, que respeta la marca (atencionPersonas.test.ts)',
    };
    const LLAVES = Object.keys(ABREN);
    const TABLAS =
      /\b(?:FROM|JOIN) (?:camila_(?:personas|mensajes|casos|reportes_fallo|fallos)|tickets|ticket_mensajes|revision_gerencia)\b|responderComoEquipo|correoEntrante/;
    const halladas: string[] = [];
    for (const archivo of readdirSync(SRC, { recursive: true }).map(String)) {
      if (!archivo.endsWith('.ts') || archivo.endsWith('.test.ts') || archivo.startsWith('pruebas'))
        continue;
      const codigo = leer(join(SRC, archivo));
      if (!LLAVES.some((k) => codigo.includes(k))) continue;
      // Cada ruta, desde donde se registra hasta la siguiente.
      const trozos = codigo.split(/^(?=\w+\.(?:get|post|put|patch|delete|all|use)\()/m).slice(1);
      for (const t of trozos) {
        const m = /^\w+\.(post|put|patch|delete|all)\(\s*'([^']+)'/.exec(t);
        if (m && TABLAS.test(t) && !/\b(?:exigir|personaDelChat)\(/.test(t))
          halladas.push(`${archivo} ${m[2]}`);
      }
    }
    expect(halladas.sort()).toEqual(Object.keys(EXENTAS).sort());
  });

  it('la segunda revisión de Gerencia aparta a la persona marcada, también por otra ficha suya', async () => {
    const { e, marcada } = await mundoConLlaves();
    const DB = e.m.DB;
    const pendientes = async () =>
      (await DB.prepare(bandeja).all<{ caso: string }>()).results.map((r) => r.caso).sort();
    // (Lo que «Topacio» escribió en la app sin su permiso tampoco sale; lo de «Esmeralda», con él, sí.)
    expect(await pendientes()).toEqual(['k-Esmeralda', 'k-Rubiela']);
    // Una cuenta suya más nueva, con el mismo celular confirmado y un caso de antes: su ficha no lleva la marca.
    const otra = await e.cuenta('repartidor', 'Zafiro Conductora');
    const ficha = (await DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(otra.id)
      .first<string>('id'))!;
    await DB.prepare("UPDATE usuarios SET telefono_canonico = '584140000001' WHERE id = ?")
      .bind(otra.id)
      .run();
    await DB.batch([
      DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, autor, canal, texto, creado_en) VALUES ('cm-otra', ?, 'persona', 'web', 'Zafiro otra vez', datetime('now', '-10 minutes'))",
      ).bind(ficha),
      DB.prepare(
        "INSERT INTO camila_casos (id, persona_id, resumen, motivo) VALUES ('k-otra', ?, 'Zafiro', 'ayuda')",
      ).bind(ficha),
      DB.prepare('UPDATE camila_personas SET mensajes = 1, correo = ? WHERE id = ?').bind(
        otra.correo,
        ficha,
      ),
    ]);
    expect(await pendientes()).toEqual(['k-Esmeralda', 'k-Rubiela']);
    // (Sin la marca saldría: la prueba mide algo.)
    await DB.prepare('UPDATE camila_personas SET humano_hasta = NULL WHERE id = ?')
      .bind(marcada.de)
      .run();
    expect(await pendientes()).toEqual(['k-Esmeralda', 'k-Rubiela', 'k-Zafiro', 'k-otra']);
    await DB.prepare("UPDATE camila_personas SET humano_hasta = '9999-12-31 23:59:59' WHERE id = ?")
      .bind(marcada.de)
      .run();
    const hilos = await conLlave(e, '/datos/gerente/camila/hilos', ABREN.GERENCIA_CAMILA_SECRETO);
    expect(hilos.texto).not.toMatch(/Zafiro/);
    // El equipo, con su sesión, los sigue viendo.
    const admin = (await e.m.cuenta('admin')).token;
    const panel = await e.m.llamar('GET', '/datos/admin/camila/hilos', undefined, admin);
    expect(JSON.stringify(panel.datos)).toContain(marcada.de);
  });

  it('un fallo que reportaron las dos sale sin sus palabras: ni el título ni su ejemplo', async () => {
    const { e, marcada } = await mundoConLlaves();
    await e.m.DB.prepare(
      "UPDATE camila_reportes_fallo SET fallo_id = 'f-Rubiela' WHERE persona_id = ?",
    )
      .bind(marcada.de)
      .run();
    await e.m.DB.prepare("DELETE FROM camila_fallos WHERE id = 'f-Zafiro'").run();
    await e.m.DB.prepare(
      "UPDATE camila_fallos SET titulo = 'Zafiro no puede entrar', reportes = 2 WHERE id = 'f-Rubiela'",
    ).run();
    const r = await conLlave(
      e,
      '/datos/camila-fallos/reportes?marcar=1',
      ABREN.CAMILA_FALLOS_TOKEN,
    );
    expect(r.texto).toContain('Rubiela no puede entrar');
    expect(r.texto).not.toMatch(/Zafiro/);
  });

  it('los guiones que leen soporte de producción pasan por la consulta que aparta', () => {
    const EXENTOS: Record<string, string> = {
      'scripts/staging/': 'solo el sitio de pruebas',
      'scripts/docs/capturas-casos-soporte.mjs': 'capturas, con una base local y datos neutros',
      'scripts/recorrido/': 'capturas, con una base local o de pruebas',
      'scripts/aceptacion/': 'sus propias cuentas de prueba, en el sitio de pruebas',
      'scripts/camila/banco-': 'el banco de preguntas, con una base en memoria',
    };
    const SOPORTE =
      /\b(?:FROM|JOIN) (?:camila_\w+|tickets|ticket_mensajes|casos_soporte\w*|soporte_personas)\b/;
    const sueltos = readdirSync(join(RAIZ, 'scripts'), { recursive: true })
      .map((a) => `scripts/${String(a)}`)
      .filter((a) => /\.(mjs|ts|js|sh)$/.test(a) && !a.includes('node_modules'))
      .filter((a) => !Object.keys(EXENTOS).some((x) => a.startsWith(x)))
      .filter((a) => SOPORTE.test(leer(join(RAIZ, a))));
    expect(sueltos).toEqual(['scripts/camila/segunda-revision.mjs']);
    const guion = leer(join(RAIZ, sueltos[0]!));
    expect(guion).toContain("from '../../apps/servidor/src/consultaRevision.ts'");
    // Lo único que lee por su cuenta es cuántos casos hay por motivo.
    expect(guion.match(new RegExp(SOPORTE, 'g'))).toHaveLength(1);
    expect(guion).toContain('SELECT motivo,count(*) cantidad FROM camila_casos');
  });
});

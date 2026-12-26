import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app';
import { bandeja } from '../consultaRevision';
import { usarTransporteCorreo } from '../correo';
import { escenario, otraIp } from '../pruebas/soporteCamila';
import { marcarSoloPersonas } from './atencionPersonas';
import { personaPorId } from './memoria';
import { usarModeloCamila } from './modelo';

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO (decisión de control, 26 dic 2026) — todos los países. Ninguna lectura AUTOMÁTICA
 * (una puerta que se abre con una llave y no con la sesión de una persona, o un guion) entrega lo de quien pidió
 * que no se usen sus datos con IA. Se recorren TODAS las rutas registradas, así que una puerta nueva cae aquí sola.
 */
afterEach(() => {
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
};

type E = Awaited<ReturnType<typeof escenario>>;
/** Una persona con todo lo de soporte: conversación, caso de Flex, ticket con su cuenta, otro sin ella y un fallo. */
async function conTodo(e: E, palabra: string, celular: string) {
  const u = await e.cuenta('cliente', `${palabra} Ejemplo`);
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
  for (const [id, cuenta, escrito] of [
    [t, u.id, correo],
    [`${t}-2`, null, `${palabra}.Ejemplo@gmail.com`],
  ])
    await e.m.DB.batch([
      e.m.DB.prepare(
        "INSERT INTO tickets (id, codigo, tipo, nombre, correo, asunto, usuario_id) VALUES (?1, 'cod-' || ?1, 'soporte', ?2, ?3, ?2, ?4)",
      ).bind(id, palabra, escrito, cuenta),
      e.m.DB.prepare(
        "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto) VALUES ('m-' || ?1, ?1, 'persona', ?2)",
      ).bind(id, `${palabra} escribió en su ticket`),
    ]);
  await correr(
    "INSERT INTO camila_mensajes (id, persona_id, autor, canal, texto, creado_en) VALUES (?1, ?2, 'persona', 'web', ?3, datetime('now', '-10 minutes'))",
    `cm-${palabra}`,
    de,
    `${palabra} escribió en el chat`,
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
  return { u, de, ids: [de, t, `k-${palabra}`, `f-${palabra}`, `r-${palabra}`, u.id] };
}

const mundoConLlaves = async () => {
  const e = await escenario(ABREN);
  const marcada = await conTodo(e, 'Zafiro', '584140000001');
  const libre = await conTodo(e, 'Rubiela', '584140000002');
  // La marca llega por SU CUENTA; su ticket sin sesión y su fallo cuelgan de otras fichas o de su correo.
  await marcarSoloPersonas(e.m.DB, (await personaPorId(e.m.DB, marcada.de))!);
  return { e, marcada, libre };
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
const BEARERS = [ABREN.GERENTE_SECRETO, ABREN.GERENCIA_CAMILA_SECRETO, ABREN.CAMILA_FALLOS_TOKEN];

/** Las puertas que hoy entregan soporte con una llave. Una nueva pone esta lista en rojo: se mira y se suma. */
const PUERTAS = [
  '/datos/camila-fallos/casos-flex',
  '/datos/camila-fallos/reportes',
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

  it('todas las rutas que se leen, con cada llave: nada de la persona marcada, y lo de la otra sí sale', async () => {
    const { e, marcada, libre } = await mundoConLlaves();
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
    for (const ruta of rutas) {
      const ids = ruta.includes(':') ? [...marcada.ids, ...libre.ids] : [''];
      for (const id of ids)
        for (const bearer of BEARERS) {
          const r = await conLlave(e, `${ruta.replace(/:\w+/g, id)}?estado=todos&todos=1`, bearer);
          expect(r.texto, `${ruta} entrega lo de quien pidió sin IA`).not.toMatch(/Zafiro/i);
          if (/Rubiela/i.test(r.texto)) entregan.add(ruta);
        }
    }
    expect([...entregan].sort()).toEqual(PUERTAS);
  }, 180_000);

  it('las que escriben con llave no devuelven conversaciones: lista cerrada, con su motivo', () => {
    const EXENTAS: Record<string, string> = {
      'rutas/gerente.ts /gerente/tickets/:id/responder': 'devuelve si salió, no lo que escribió',
      'rutas/gerente.ts /gerente/camila/hilos/:persona/responder':
        'devuelve si salió, no lo que escribió',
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
    expect(await pendientes()).toEqual(['k-Rubiela']);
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
    expect(await pendientes()).toEqual(['k-Rubiela']);
    // (Sin la marca saldría: la prueba mide algo.)
    await DB.prepare('UPDATE camila_personas SET humano_hasta = NULL WHERE id = ?')
      .bind(marcada.de)
      .run();
    expect(await pendientes()).toEqual(['k-Rubiela', 'k-Zafiro', 'k-otra']);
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
      'scripts/recorrido/': 'capturas, con una base local o de pruebas',
      'scripts/aceptacion/': 'sus propias cuentas de prueba, en el sitio de pruebas',
      'scripts/camila/banco-': 'el banco de preguntas, con una base en memoria',
    };
    const SOPORTE = /\b(?:FROM|JOIN) (?:camila_\w+|tickets|ticket_mensajes)\b/;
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

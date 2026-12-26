import { afterEach, describe, expect, it } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import { marcarSoloPersonas } from '../camila/atencionPersonas';
import { VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import { versionExplicita } from '../camila/memoria';
import { mundo } from '../pruebas/agentesMundo';

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO en los casos de las gerencias (26 dic 2026) — todos los países. La puerta de las
 * sesiones (`/casos-soporte/puerta/*`) la lee una IA: no entrega lo de quien pidió que no se usen sus datos con IA,
 * ni le escribe. El superadmin y «Mis casos» siguen igual: los usan personas.
 */
const TOKEN = 'token-de-la-puerta-de-casos-de-soporte-0123456789';
const SECRETO = 'secreto-del-gerente-de-correo-de-pruebas-0123456789';
const PEDIDO = 'Por favor, no usen mis datos con inteligencia artificial.';
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

afterEach(() => usarTransporteCorreo(null));

async function escenario() {
  const enviados: { para: string; texto: string; responderA: string }[] = [];
  usarTransporteCorreo(
    async (_u, init) => {
      const c = JSON.parse(String(init.body)) as {
        to: { address: string }[];
        text: string;
        reply_to?: { address: string };
      };
      enviados.push({
        para: c.to[0]?.address ?? '',
        texto: c.text,
        responderA: c.reply_to?.address ?? '',
      });
      return new Response(JSON.stringify({ success: true, message_id: 'm1' }));
    },
    { omitirDePrueba: false },
  );
  const m = await mundo();
  const DB = m.DB;
  const archivos = new Map<string, Uint8Array>();
  Object.assign(m.e.m.extra as Record<string, unknown>, {
    CASOS_SOPORTE_TOKEN: TOKEN,
    GERENTE_SECRETO: SECRETO,
    YAD_TOKEN: 'tok_prueba',
    SITIO_URL: 'https://divoox.com',
    BUCKET: {
      put: async (k: string, v: Uint8Array) => void archivos.set(k, v),
      get: async (k: string) => (archivos.has(k) ? { body: archivos.get(k) } : null),
    },
  });
  const puerta = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.e.m.llamar(metodo, `/datos/casos-soporte/puerta${ruta}`, cuerpo, TOKEN, {
      'x-quien': 'pruebas',
      'x-idioma': 'es',
    });
  const gerente = async (nombre: string) => {
    const a = await m.agente(nombre);
    await DB.prepare(
      "UPDATE usuarios SET idioma = 'es', correo_confirmado_en = datetime('now') WHERE id = ?",
    )
      .bind(a.usuarioId)
      .run();
    await puerta('GET', '/personas');
    const codigo = await DB.prepare(
      'SELECT codigo FROM soporte_personas WHERE ref_id IN (SELECT id FROM gerentes_zona WHERE usuario_id = ?)',
    )
      .bind(a.usuarioId)
      .first<string>('codigo');
    return { ...a, codigo: codigo! };
  };
  const gina = await gerente('Zafiro Gerente');
  const ana = await gerente('Ana Gerente');
  const luz = await m.conductor('Zafiro Conductora');
  await DB.prepare(
    "UPDATE usuarios SET correo_confirmado_en = datetime('now'), idioma = 'es' WHERE id = ?",
  )
    .bind(luz.id)
    .run();
  const abrir = (codigo: string, extra: object = {}) =>
    puerta('POST', '/casos', { persona: codigo, resumen: 'Una recarga por revisar', ...extra });
  const cerrar = (ref: string, extra: object = {}) =>
    puerta('POST', `/casos/${ref}/cerrar`, {
      hicimos: 'Se acreditó la diferencia.',
      problema: 'La recarga se acreditó por otro monto.',
      causa: 'El comprobante venía en otra moneda.',
      solucion: 'Comparar con la tasa del día.',
      tema: 'recarga con otro monto',
      ...extra,
    });
  const marcar = (usuario: string) =>
    DB.prepare('SELECT nombre FROM usuarios WHERE id = ?')
      .bind(usuario)
      .first<string>('nombre')
      .then(async (nombre) => {
        await DB.prepare(
          "INSERT OR IGNORE INTO camila_personas (id, usuario_id, nombre) VALUES ('p-' || ?1, ?1, ?2)",
        )
          .bind(usuario, nombre)
          .run();
        await marcarSoloPersonas(DB, { usuario_id: usuario });
      });
  const marcada = async (usuario: string) =>
    Boolean(
      await DB.prepare(
        "SELECT 1 AS si FROM camila_personas WHERE usuario_id = ? AND humano_hasta >= '9999'",
      )
        .bind(usuario)
        .first(),
    );
  const notas = () =>
    DB.prepare('SELECT COUNT(*) AS n FROM casos_soporte_publico').first<number>('n');
  let n = 0;
  const llega = async (d: Record<string, unknown>) => {
    n++;
    const r = await m.e.m.crudo('/datos/gerente/camila/correo', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${SECRETO}`,
        'content-type': 'application/json',
        'cf-connecting-ip': `10.9.1.${n}`,
      },
      body: JSON.stringify({
        nombre: 'Gerente',
        asunto: 'Re: mi caso',
        messageId: `<solo-${n}@buzon.test>`,
        autenticado: true,
        ...d,
      }),
    });
    return (await r.json()) as { motivo?: string };
  };
  // C-1 lo pide Zafiro; C-2 y C-3 los pide Ana, y en C-2 la afectada es la conductora.
  await abrir(gina.codigo);
  await abrir(ana.codigo, { afectado: { tipo: 'conductor', buscar: 'Zafiro Conductora' } });
  await abrir(ana.codigo);
  enviados.length = 0;
  return { m, DB, enviados, puerta, gina, ana, luz, abrir, cerrar, marcar, marcada, notas, llega };
}

describe('C-CAMILA-SOPORTE-SIN-PERMISO: la puerta de los casos de las gerencias', () => {
  it('sin marca lo entrega todo; con ella, ni el caso, ni la lista, ni el buscador, ni la persona', async () => {
    const e = await escenario();
    const todo = async () =>
      JSON.stringify([
        (await e.puerta('GET', '/personas')).datos,
        (await e.puerta('GET', '/casos')).datos,
        ...(await Promise.all(
          ['C-1', 'C-2', e.gina.codigo, 'Zafiro'].map(
            async (q) => (await e.puerta('GET', `/buscar?q=${q}`)).datos,
          ),
        )),
      ]);
    expect(await todo()).toMatch(/Zafiro Gerente[\s\S]*Zafiro Conductora/);
    expect((await e.puerta('GET', '/casos/C-1')).estado).toBe(200);
    await e.marcar(e.gina.usuarioId);
    await e.marcar(e.luz.id);
    const despues = await todo();
    expect(despues).not.toMatch(/Zafiro/);
    expect(despues).toContain('Ana Gerente');
    expect((await e.puerta('GET', '/buscar?q=C-1')).datos).toMatchObject({
      puerta: 'nada',
      casos: [],
    });
    expect((await e.puerta('GET', '/casos/C-1')).estado).toBe(404);
    expect((await e.puerta('GET', '/casos/C-2')).estado).toBe(404);
    expect((await e.puerta('GET', '/casos/C-3')).estado).toBe(200);
    // El contador sigue diciendo que hay tres abiertos: los otros dos los ve el equipo en el panel.
    const lista = (await e.puerta('GET', '/casos')).datos;
    expect(lista.casos.map((c: { numero: number }) => c.numero)).toEqual([3]);
    expect(lista.resumen.abiertos).toBe(3);
    // El equipo, con su sesión, los sigue viendo y trabajando.
    const panel = await e.m.admin('GET', 'casos-soporte');
    expect(panel.datos.casos).toHaveLength(3);
    expect((await e.m.admin('GET', 'casos-soporte/C-1')).estado).toBe(200);
    const nota = await e.m.admin('POST', 'casos-soporte/C-1/paso', { hicimos: 'Lo revisamos.' });
    expect(nota.estado).toBe(200);
    expect(nota.datos.caso.resumen).toBe('Una recarga por revisar');
    expect(e.enviados).toHaveLength(1);
  });

  it('a quien pidió el caso y está marcado no se le escribe: 409 antes de guardar o mandar nada; la nota interna sí', async () => {
    const e = await escenario();
    await e.marcar(e.gina.usuarioId);
    const antes = await e.notas();
    const intentos = [
      await e.abrir(e.gina.codigo),
      await e.puerta('POST', '/casos/C-1/paso', { hicimos: 'Revisamos.', interna: 'De paso.' }),
      await e.cerrar('C-1'),
      await e.puerta('PUT', `/personas/${e.gina.codigo}/correo`, { correo: 'otro@ejemplo.com' }),
    ];
    for (const r of intentos) {
      expect(r.estado).toBe(409);
      expect(r.datos.error).toContain('pidió ser atendida por el equipo');
    }
    expect(await e.notas()).toBe(antes);
    expect(await e.DB.prepare('SELECT COUNT(*) AS n FROM casos_soporte_interno').first('n')).toBe(
      0,
    );
    expect(await e.DB.prepare('SELECT COUNT(*) AS n FROM casos_soporte').first('n')).toBe(3);
    expect(
      await e.DB.prepare('SELECT estado FROM casos_soporte WHERE numero = 1').first('estado'),
    ).toBe('recibido');
    expect(e.enviados).toEqual([]);
    const interna = await e.puerta('POST', '/casos/C-1/paso', { interna: 'Lo sigue el equipo.' });
    expect(interna.estado).toBe(200);
    expect(interna.datos.caso).toEqual({ numero: 1, estado: 'recibido' });
    expect(e.enviados).toEqual([]);
  });

  it('a la cuenta afectada y marcada no se le avisa (409), y cerrar sin escribirle sí se puede', async () => {
    const e = await escenario();
    await e.marcar(e.luz.id);
    const con = await e.cerrar('C-2', { avisoAlAfectado: 'Tu recarga ya está.' });
    expect(con.estado).toBe(409);
    expect(
      await e.DB.prepare('SELECT estado FROM casos_soporte WHERE numero = 2').first('estado'),
    ).toBe('recibido');
    expect(e.enviados).toEqual([]);
    const sin = await e.cerrar('C-2');
    expect(sin.estado).toBe(200);
    expect(sin.datos).toMatchObject({ afectado: 'sin_aviso' });
    expect(sin.datos.caso).toEqual({ numero: 2, estado: 'resuelto' });
    expect(e.enviados.map((x) => x.para)).toEqual([e.ana.correo]);
    // Abrir uno sobre ella se puede (queda para el equipo), pero la puerta no devuelve su nombre.
    const nuevo = await e.abrir(e.ana.codigo, {
      afectado: { tipo: 'conductor', buscar: 'Zafiro Conductora' },
    });
    expect(nuevo.estado).toBe(201);
    expect(JSON.stringify(nuevo.datos)).not.toContain('Zafiro');
    // Con dos cuentas parecidas la nombra a la otra, no a ella.
    await e.m.conductor('Zafiro Conductora Dos');
    const dos = await e.abrir(e.ana.codigo, {
      afectado: { tipo: 'conductor', buscar: 'Zafiro Conductora' },
    });
    expect(dos.estado).toBe(409);
    expect(dos.datos.error).toMatch(/Hay 2 cuentas.*: Zafiro Conductora Dos\. /);
  });

  it('también por el correo que la gerencia dejó para sus casos, escrito de otra forma', async () => {
    const e = await escenario();
    await e.puerta('PUT', `/personas/${e.ana.codigo}/correo`, { correo: 'ana.ejemplo@gmail.com' });
    await e.DB.prepare(
      "INSERT INTO camila_personas (id, correo, humano_hasta) VALUES ('p-suelta', 'anaejemplo@gmail.com', '9999-12-31 23:59:59')",
    ).run();
    expect((await e.puerta('GET', '/casos/C-3')).estado).toBe(404);
    expect((await e.puerta('GET', '/casos/C-1')).estado).toBe(200);
  });

  it('lo que alguien marcado escribió en el caso de otra gerencia sale sin su nota ni su captura', async () => {
    const e = await escenario();
    const hilo = await e.DB.prepare(
      'SELECT hilo FROM casos_soporte WHERE numero = 3',
    ).first<string>('hilo');
    await e.llega({
      de: 'ajena.persona@gmail.com',
      para: `support+s${hilo}@divoox.com`,
      texto: 'Zafiro escribe aquí por error.',
      adjuntos: [{ nombre: 'zafiro.png', base64: PNG }],
    });
    const antes = (await e.puerta('GET', '/casos/C-3')).datos;
    expect(JSON.stringify(antes.publico)).toContain('Zafiro escribe');
    const captura = `/casos/C-3/capturas/${antes.adjuntos[0].id}`;
    const ver = async () =>
      (
        await e.m.e.m.crudo(`/datos/casos-soporte/puerta${captura}`, {
          headers: { authorization: `Bearer ${TOKEN}` },
        })
      ).status;
    expect(await ver()).toBe(200);
    await e.DB.prepare(
      "INSERT INTO camila_personas (id, correo, humano_hasta) VALUES ('p-ajena', 'ajenapersona@gmail.com', '9999-12-31 23:59:59')",
    ).run();
    const despues = (await e.puerta('GET', '/casos/C-3')).datos;
    expect(JSON.stringify(despues)).not.toMatch(/zafiro/i);
    expect(despues.adjuntos).toEqual([]);
    expect(await ver()).toBe(404);
  });

  it('si la gerencia lo pide respondiendo el correo de su caso o en «Mis casos», queda marcada', async () => {
    const e = await escenario();
    const hilo = await e.DB.prepare(
      'SELECT hilo FROM casos_soporte WHERE numero = 1',
    ).first<string>('hilo');
    const r = await e.llega({
      de: e.gina.correo,
      para: `support+s${hilo}@divoox.com`,
      texto: PEDIDO,
    });
    expect(r.motivo).toMatch(/^caso_soporte/);
    expect(await e.marcada(e.gina.usuarioId)).toBe(true);
    expect((await e.puerta('GET', '/casos/C-1')).estado).toBe(404);
    expect(await e.marcada(e.ana.usuarioId)).toBe(false);
    const suyo = await e.m.como(e.ana.cookie, 'POST', 'cases/3/message', { texto: PEDIDO });
    expect(suyo.estado, JSON.stringify(suyo.datos)).toBe(200);
    expect(await e.marcada(e.ana.usuarioId)).toBe(true);
    const casos = await e.DB.prepare(
      "SELECT COUNT(*) AS n FROM camila_casos WHERE motivo = 'solo_personas' AND estado = 'abierto'",
    ).first('n');
    expect(casos).toBe(2);
  });

  it('y preguntándole a Camila en «Mis casos» también', async () => {
    const e = await escenario();
    const r = await e.m.como(e.ana.cookie, 'POST', 'cases/ask', { texto: PEDIDO });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await e.marcada(e.ana.usuarioId)).toBe(true);
  });

  it('lo que una gerencia escribe en «Mis casos» desde una página abierta dentro de la app no sale por la puerta sin su permiso', async () => {
    const e = await escenario();
    const enLaApp = (ruta: string, cuerpo: object) =>
      e.m.e.m.crudo(`/datos/agent/${ruta}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: e.ana.cookie,
          'user-agent': 'Mozilla/5.0 (Linux; Android 15) DivooxApp',
          'cf-connecting-ip': '10.9.2.1',
        },
        body: JSON.stringify(cuerpo),
      });
    const numeros = async () =>
      (await e.puerta('GET', '/casos')).datos.casos.map((c: { numero: number }) => c.numero).sort();
    // Desde el navegador sale; y preguntar desde la app sin que nazca un caso no aparta ninguno.
    const web = await e.m.como(e.ana.cookie, 'POST', 'cases/2/message', { texto: 'Desde la web.' });
    expect(web.estado).toBe(200);
    expect((await enLaApp('cases/ask', { texto: '¿cómo va el C-2?' })).status).toBe(200);
    expect(await numeros()).toEqual([1, 2, 3]);
    expect((await enLaApp('cases/3/message', { texto: 'Ópalo desde la app.' })).status).toBe(200);
    const nuevo = await enLaApp('cases/ask', { texto: 'Ópalo no puede cobrar', abrir: true });
    expect(((await nuevo.json()) as { caso: number }).caso).toBe(4);
    expect(await numeros()).toEqual([1, 2]);
    expect((await e.puerta('GET', '/casos/C-3')).estado).toBe(404);
    expect(JSON.stringify((await e.puerta('GET', '/buscar?q=C-4')).datos)).not.toMatch(/Ópalo/);
    // Tampoco se le escribe por ahí: ni un paso ni el cierre. La nota solo interna sí.
    e.enviados.length = 0;
    for (const r of [
      await e.puerta('POST', '/casos/C-3/paso', { hicimos: 'Revisamos.' }),
      await e.cerrar('C-3'),
    ]) {
      expect(r.estado).toBe(409);
      expect(r.datos.error).toContain('dentro de la app');
    }
    expect(
      (await e.puerta('POST', '/casos/C-3/paso', { interna: 'Lo ve el equipo.' })).estado,
    ).toBe(200);
    expect(e.enviados).toEqual([]);
    // El equipo lo ve entero en el panel, con la nota de dónde vino.
    const panel = await e.m.admin('GET', 'casos-soporte/C-3');
    expect(JSON.stringify(panel.datos)).toMatch(/Ópalo desde la app[\s\S]*dentro de la app/);
    // Con el permiso de la app de quien lo escribió, sale.
    await e.DB.prepare(
      'INSERT OR REPLACE INTO camila_personas (id, usuario_id, permiso_ia, permiso_ia_version) VALUES (?1, ?1, 1, ?2)',
    )
      .bind(e.ana.usuarioId, versionExplicita(VERSION_PERMISO_IA_CHAT, 'app'))
      .run();
    expect(await numeros()).toEqual([1, 2, 3, 4]);
  });

  it('la marca de la app va en el caso donde CAE el texto: el que sigue a uno cerrado, y el sucesor si ya lo hay', async () => {
    const e = await escenario();
    const escribe = async (numero: number, texto: string, agente = 'Mozilla/5.0 DivooxApp') => {
      const r = await e.m.e.m.crudo(`/datos/agent/cases/${numero}/message`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: e.ana.cookie,
          'user-agent': agente,
          'cf-connecting-ip': '10.9.3.1',
        },
        body: JSON.stringify({ texto }),
      });
      return ((await r.json()) as { caso: number }).caso;
    };
    const cerradoHaceDias = (numero: number) =>
      e.DB.prepare(
        "UPDATE casos_soporte SET estado = 'resuelto', cerrado_en = datetime('now', '-10 days') WHERE numero = ?",
      )
        .bind(numero)
        .run();
    const numeros = async () =>
      (await e.puerta('GET', '/casos?estado=todos')).datos.casos
        .map((c: { numero: number }) => c.numero)
        .sort();
    // Cerrado hace más de 72 horas: lo que escribe desde la app nace en C-4, y C-4 no sale ni se contesta.
    await cerradoHaceDias(3);
    expect(await escribe(3, 'Ópalo escribe desde la app.')).toBe(4);
    expect(await numeros()).toEqual([1, 2, 3]);
    expect((await e.puerta('GET', '/casos/C-4')).estado).toBe(404);
    expect((await e.puerta('POST', '/casos/C-4/paso', { hicimos: 'Revisamos.' })).estado).toBe(409);
    // Con sucesor: C-2 cerrado, C-5 nació desde el navegador (sale), y lo de la app sobre C-2 cae en C-5.
    await cerradoHaceDias(2);
    expect(await escribe(2, 'Sigo desde la web.', 'Mozilla/5.0 Chrome')).toBe(5);
    expect(await numeros()).toEqual([1, 2, 3, 5]);
    expect(await escribe(2, 'Ópalo otra vez desde la app.')).toBe(5);
    expect(await numeros()).toEqual([1, 2, 3]);
    // El que sigue a uno marcado lleva su resumen: nace marcado aunque ahora escriba desde el navegador.
    await cerradoHaceDias(4);
    expect(await escribe(4, 'Ahora desde la web.', 'Mozilla/5.0 Chrome')).toBe(6);
    expect(await numeros()).toEqual([1, 2, 3]);
  });

  it('«Escrito en la app» a mano: el equipo encuentra los de «Mis casos» sin marca, la pone y la quita, y queda quién', async () => {
    const e = await escenario();
    const sinOrigen = async () =>
      (await e.m.admin('GET', 'casos-soporte?estado=sin_origen')).datos.casos.map(
        (c: { numero: number }) => c.numero,
      );
    const marcar = (ref: string, si: boolean) =>
      e.m.admin('POST', `casos-soporte/${ref}/escrito-en-la-app`, { marcar: si });
    const enPuerta = async (ref: string) => (await e.puerta('GET', `/casos/${ref}`)).estado;
    // Los que abrió el equipo y los que llegaron por correo no son de «Mis casos».
    expect(await sinOrigen()).toEqual([]);
    const hilo = await e.DB.prepare(
      'SELECT hilo FROM casos_soporte WHERE numero = 1',
    ).first<string>('hilo');
    await e.llega({
      de: e.gina.correo,
      para: `support+s${hilo}@divoox.com`,
      texto: 'Por correo.',
    });
    expect(await sinOrigen()).toEqual([]);
    // Uno donde escribió y otro que nació ahí (Camila lo abrió). También cuando ya está resuelto.
    await e.m.como(e.ana.cookie, 'POST', 'cases/3/message', { texto: 'Desde mi panel.' });
    await e.m.como(e.ana.cookie, 'POST', 'cases/ask', {
      texto: 'No puedo cobrar hoy',
      abrir: true,
    });
    expect((await sinOrigen()).sort()).toEqual([3, 4]);
    await e.DB.prepare("UPDATE casos_soporte SET estado = 'resuelto' WHERE numero = 3").run();
    expect((await sinOrigen()).sort()).toEqual([3, 4]);

    const movido = () =>
      e.DB.prepare('SELECT movido_en FROM casos_soporte WHERE numero = 3').first('movido_en');
    await e.DB.prepare(
      "UPDATE casos_soporte SET movido_en = '2026-12-20 10:00:00' WHERE numero = 3",
    ).run();
    expect(await enPuerta('C-3')).toBe(200);
    e.enviados.length = 0;
    const puesta = await marcar('C-3', true);
    expect(puesta.estado, JSON.stringify(puesta.datos)).toBe(200);
    expect(puesta.datos.caso.de_la_app).toBe('equipo');
    await marcar('C-3', true);
    expect(await enPuerta('C-3')).toBe(404);
    expect(await sinOrigen()).toEqual([4]);
    // Quitarla lo devuelve a la puerta y a la lista; la bitácora dice quién hizo cada cosa, una vez.
    expect((await marcar('C-3', false)).datos.caso.de_la_app).toBe('');
    await marcar('C-3', false);
    expect(await enPuerta('C-3')).toBe(200);
    expect((await sinOrigen()).sort()).toEqual([3, 4]);
    const { interno } = (await e.m.admin('GET', 'casos-soporte/C-3')).datos;
    expect(interno.map((n: { texto: string }) => n.texto.split(' ')[0])).toEqual([
      'Marcó',
      'Quitó',
    ]);
    for (const n of interno) expect(n.quien).toMatch(/^equipo:/);
    // No mueve el caso ni le escribe a nadie.
    expect(await movido()).toBe('2026-12-20 10:00:00');
    expect(e.enviados).toEqual([]);

    // La que puso el sistema al ver entrar el texto no se quita, tampoco si antes alguien la había puesto a mano.
    await marcar('C-3', true);
    await e.m.e.m.crudo('/datos/agent/cases/3/message', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: e.ana.cookie,
        'user-agent': 'DivooxApp',
        'cf-connecting-ip': '10.9.4.1',
      },
      body: JSON.stringify({ texto: 'Ahora sí desde la app.' }),
    });
    const no = await marcar('C-3', false);
    expect(no.estado).toBe(409);
    expect(no.datos.error).toContain('can’t be removed');
    expect(await enPuerta('C-3')).toBe(404);
    // Por la puerta de las sesiones no se pone ni se quita.
    expect((await e.puerta('POST', '/casos/C-3/escrito-en-la-app', { marcar: false })).estado).toBe(
      404,
    );
  });
});

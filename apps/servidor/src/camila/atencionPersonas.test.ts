import { afterEach, describe, expect, it, vi } from 'vitest';
import { claveHiloCandidato } from '../candidatoMensajes';
import { usarTransporteCorreo } from '../correo';
import type { Env } from '../env';
import { darPermisoIa } from '../pruebas/ayuda';
import { PREGUNTA, enviado, escenario, otraIp } from '../pruebas/soporteCamila';
import { SIN_FIN, pideSinIa, soloPersonas } from './atencionPersonas';
import { type Persona, canalesParaElModelo } from './memoria';
import { usarModeloCamila } from './modelo';
import { camilaAtiendeTicket } from './ticketsCamila';

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO (decisión de control, 26 dic 2026) — todos los países. Quien POR SU CUENTA pide que no
 * se usen sus datos con IA: caso con número, lo atiende el equipo y nada suyo sale al proveedor hasta que el
 * equipo quite la marca. Nunca se le ofrece ni se le pregunta.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  usarModeloCamila(null);
  usarTransporteCorreo(null);
});
type Escenario = Awaited<ReturnType<typeof escenario>>;
const PIDE = 'No quiero que usen mis datos con inteligencia artificial';
const marca = (e: Escenario, id: string) =>
  e.m.DB.prepare('SELECT humano_hasta FROM camila_personas WHERE usuario_id = ?')
    .bind(id)
    .first<{ humano_hasta: string | null }>();
const casos = async (e: Escenario) =>
  (
    await e.m.DB.prepare('SELECT motivo, estado, resumen FROM camila_casos').all<{
      motivo: string;
      estado: string;
      resumen: string;
    }>()
  ).results;

describe('pideSinIa: la detección, por código', () => {
  it.each([
    PIDE,
    'No usen mis datos con IA',
    'Por favor no usen mi información con inteligencia artificial.',
    'Dejen de usar IA con mis mensajes',
    'No autorizo que manden mis mensajes a una IA',
    'No quiero que la IA lea mis conversaciones',
    'No doy permiso para usar mis datos en inteligencia artificial',
    'Prohíbo que procesen mis datos con IA',
    'Me opongo a que una inteligencia artificial analice mis fotos',
    'Hola. Sé que tienen inteligencia artificial. No usen mis datos con eso.',
    "Don't use my data with AI",
    'Please stop using AI on my messages',
    "I don't want my information processed by artificial intelligence",
    'I do not consent to AI reading my messages',
    'Opt me out of AI',
    'Retiro mi permiso para la IA',
    'Quiero retirar mi consentimiento de la inteligencia artificial',
    'Revoco la autorización: no usen mis datos con IA',
    'No quiero que mis datos vayan a una IA',
    'No quiero que mis fotos terminen en una IA',
    'No quiero que la IA vea mis documentos',
    'No quiero que la IA tenga mis datos',
    'Borren mis datos de la IA',
    'Saquen mi información de la inteligencia artificial',
    'Quiero que eliminen mis mensajes de su IA',
    'Mantengan mis datos fuera de la IA',
    'Nada de IA con mis datos',
    'Que la IA no lea mis mensajes',
    'No le den mis datos a la IA',
    'No permitan que la IA lea mis conversaciones',
    'No usen mis datos, ni mis fotos, con inteligencia artificial',
    'Con IA no usen mis datos',
    'Hola, buenas tardes, por favor no usen IA con lo que escribo',
    'No usen inteligencia artificial conmigo',
    'No autorizo el uso de inteligencia artificial',
    'No estoy de acuerdo con que usen mis datos en una IA',
    'Prefiero que no pasen mis mensajes por una IA',
    'Nunca les di permiso, no usen mi información para entrenar inteligencia artificial',
    'I withdraw my permission for AI',
    'I revoke my consent to artificial intelligence',
    "I don't want my data going to an AI",
    'Delete my data from the AI',
    'Remove my messages from your AI',
    'Keep my data out of AI',
    'Keep AI away from my messages. Do not let AI read my messages',
    "Don't let AI read my messages",
    'No AI on my messages please',
    'AI must not read my documents',
    "I'm not comfortable with AI reading my messages",
    'I do not consent to AI',
    'I’d rather you didn’t use my data with AI',
    'Do not use AI with me',
    'No quiero que mis datos sean usados por una inteligencia artificial',
    'Solicito que mis datos no sean usados por IA',
    'No deseo que mis datos sean procesados por IA',
    'No quiero que mis mensajes sean leídos por una IA',
    'Pido que mis datos no sean tratados con inteligencia artificial',
    'Mis datos no deben ser compartidos con una IA',
    'No autorizo que mis fotos sean enviadas a una inteligencia artificial',
    'Exijo que mis conversaciones nunca sean analizadas por la IA',
    'My data must not be used by AI',
    "I don't want my messages to be processed by AI",
    'My information should not be shared with artificial intelligence',
    'I want my data to not be sent to an AI',
    'My chats should never be read by AI',
    "I don't want my data being handled by AI",
    // La frase del aviso de Driver para Android, que no nombra la IA.
    'No usen mis datos',
    'no usen mis datos.',
    '“No usen mis datos”.',
    '«NO USEN MIS DATOS»',
    'Hola. No usen mis datos, gracias',
    'No usen mis datos, por favor',
    'No usen mis datos por favor',
    'Por favor no usen mis datos',
    'Por favor, no usen mis datos',
    'Hola, por favor no usen mis datos',
    'NO USEN MIS DATOS, POR FAVOR.',
    'Please don’t use my data',
    'Please, don’t use my data',
    'Don’t use my data please',
    'Don’t use my data, please',
    "Don't use my data, please.",
    'Do not use my data',
    'Dont use my data',
    'Buenas, por favor no usen mis datos',
    'Buenos días, por favor no usen mis datos',
    'Buenas tardes no usen mis datos',
    'Ok, por favor no usen mis datos',
    'No usen mis datos porfavor',
    'No usen mis datos gracias',
    'No usen mis datos!!!',
    'NO USEN MIS DATOS',
    'No usen mis datos. Gracias, quiero saber de mi cuenta',
    'No usen mis datos\nQuiero saber de mi cuenta',
    'hey, please don’t use my data, thanks',
    'No usen mis datos para nada',
    'No usen mis datos nunca',
    'No usen mis datos nunca más',
    'No usen mis datos jamás',
    'No usen mis datos más',
    'Ya no usen mis datos',
    'No usen más mis datos',
    'Don’t use my data anymore',
    'Don’t use my data any more',
    'Don’t use my data at all',
    'Don’t use my data ever',
    'Never use my data',
    'No quiero que usen mis datos',
    'No quiero que use mis datos',
    'No use mis datos',
    'No uses mis datos',
    'No utilicen mis datos',
    'No quiero que utilicen mis datos',
    'I don’t want you to use my data',
    'I do not want you to use my data',
    'Stop using my data',
    'I use wifi. Don’t use my data',
    'Don’t use my data',
    "don't use my data",
    '‘Don’t use my data.’',
    '"DON\'T USE MY DATA"',
    'No usés mis datos',
    'No utilicés mis datos',
  ])('pide: «%s»', (t) => expect(pideSinIa(t)).toBe(true));

  it.each([
    '¿Usan mis datos con inteligencia artificial?',
    '¿Eres una inteligencia artificial?',
    'Quiero hablar con una persona',
    'No quiero que me conteste un robot',
    'No quiero hablar con una IA, pásame a una persona',
    '¿Qué pasa si no quiero que usen mis datos con IA?',
    'No puedo usar mis datos móviles para abrir la app',
    'No me llegan los mensajes ni mis datos aparecen',
    'No usen mi foto vieja, ya mandé otra',
    'La IA me dijo que mis datos están bien',
    'No encuentro mis datos',
    'Do you use AI with my data?',
    'I want to talk to a person',
    "I can't use my account",
    "Don't send my package to that address",
    'Why do you use AI to read my messages?',
    'Con la IA todo bien. No me manden mensajes, ya cambié mis documentos',
    'La IA está bien, no me manden mensajes, ya cambié mis documentos',
    'Me ayudó la inteligencia artificial y no me manden más mensajes, ya subí mis fotos',
    'No usen mis documentos viejos, la IA ya leyó los nuevos',
    'La IA me ayudó mucho. No usen mi foto vieja',
    'La IA no lee mis documentos, arréglenlo',
    'La IA no puede leer mis fotos',
    'No quiero que me atienda una IA',
    'No quiero perder mi viaje. La IA me contestó bien',
    'No borren mis datos',
    'Borren mis datos de la app',
    'Retiro mi solicitud',
    'No me llega el permiso de la app',
    'No usen ese número, ya cambié de celular',
    'No usen mis datos viejos, ya los cambié',
    'no usen mis datos viejos',
    'No usen mis datos más viejos',
    'Buenas, no usen mis datos de siempre',
    'No, usen mis datos',
    'I don’t use my data, I use wifi',
    "I don't use my data, I use wifi",
    'at home I never use my data',
    'yo no uso mis datos',
    'No usé mis datos, estaba con wifi',
    'No utilicé mis datos',
    'They don’t use my data',
    'How do I stop using my data',
    'No uses mis datos viejos',
    '¿Por qué no usan mis datos nuevos?',
    'don’t use my data from last time',
    'Usen mis datos de siempre',
    'Por favor usen mis datos de siempre',
    'No uses mi dirección vieja',
    'Please use my data from last time',
    '¿Por qué no usan mis datos nuevos?',
    "Don't use my data plan for the map",
    "I don't use AI",
    'AI is great. Do not send me messages, I already changed my documents',
    'The AI did not read my photo right',
    'Delete my account',
    'Mis fotos no pudieron ser leídas por la IA',
    'Mis documentos no han sido revisados por la IA todavía',
    'Mis datos no son leídos bien por la IA',
    'No quiero que mi documento sea rechazado por la IA',
    'My photo could not be read by the AI',
    'My documents have not been reviewed by the AI yet',
    'My photo cannot be read by your AI',
    '¿Mis datos son usados por una IA?',
  ])('no pide: «%s»', (t) => expect(pideSinIa(t)).toBe(false));
});

describe('lo que pasa cuando lo pide', () => {
  const POR_CANAL = {
    whatsapp: (e: Escenario, _c: string, _t: string, texto: string) => e.wa(texto),
    correo: (e: Escenario, c: string, _t: string, texto: string) => e.correo(c, texto),
    web: (e: Escenario, _c: string, t: string, texto: string) => e.chat(t, texto, 'web'),
    app: (e: Escenario, _c: string, t: string, texto: string) => e.chat(t, texto, 'app'),
  };
  it.each(Object.keys(POR_CANAL) as (keyof typeof POR_CANAL)[])(
    'por %s: caso con número, marca que no vence y nada al proveedor, por ningún canal',
    async (canal) => {
      const e = await escenario();
      const u = await e.cuenta('repartidor', 'Marina Ejemplo');
      if (canal === 'app') await darPermisoIa(e.m.DB, u.id);
      await POR_CANAL[canal](e, u.correo, u.token, PIDE);
      expect(soloPersonas(await marca(e, u.id))).toBe(true);
      expect(await casos(e)).toMatchObject([{ motivo: 'solo_personas', estado: 'abierto' }]);
      const dicho = await e.m.DB.prepare(
        "SELECT texto FROM camila_mensajes WHERE herramienta = 'solo_personas'",
      ).first<string>('texto');
      expect(dicho).toMatch(/inteligencia artificial no lee/);
      expect(dicho).toMatch(/S-[A-Z0-9]{6}/);
      expect(dicho).not.toMatch(/asistente virtual/i);
      // Lo que escriba después, por donde sea: lo ve el equipo, sin otro caso y sin el modelo.
      for (const otro of Object.values(POR_CANAL)) await otro(e, u.correo, u.token, PREGUNTA);
      expect(e.llamadas).toHaveLength(0);
      expect(await casos(e)).toHaveLength(1);
    },
  );

  it('con su caso ya cerrado, lo siguiente que pregunta abre otro; un «gracias», no', async () => {
    const e = await escenario();
    await e.cuenta('cliente', 'Marina Ejemplo');
    await e.wa(PIDE);
    await e.m.DB.prepare("UPDATE camila_casos SET estado = 'cerrado'").run();
    await e.wa('Gracias');
    expect(await casos(e)).toHaveLength(1);
    await e.wa(PREGUNTA);
    expect((await casos(e)).filter((c) => c.estado === 'abierto')).toMatchObject([
      { motivo: 'solo_personas' },
    ]);
    expect(e.llamadas).toHaveLength(0);
  });

  it('si ya tenía un caso abierto, sigue con su tema y el equipo ve que lo pidió', async () => {
    const e = await escenario();
    await e.cuenta('cliente', 'Marina Ejemplo');
    await e.wa('Quiero hablar con una persona');
    await e.wa(PIDE);
    const [caso, ...mas] = await casos(e);
    expect(mas).toHaveLength(0);
    expect(caso).toMatchObject({ motivo: 'pide_persona' });
    expect(caso!.resumen).toMatch(/^Pidió que no se usen sus datos con IA/);
  });

  it('lo pide sin cuenta por WhatsApp y después confirma ese celular: la marca vale en su cuenta', async () => {
    const e = await escenario();
    await e.wa(PIDE);
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await e.wa(PREGUNTA);
    await e.chat(u.token, PREGUNTA, 'web');
    expect(e.llamadas).toHaveLength(0);
    expect(soloPersonas(await marca(e, u.id))).toBe(true);
  });

  it('lo pide en el chat de la web sin sesión y después confirma su correo: la marca va con ella', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    const v = { 'x-camila-visita': 'v'.repeat(40) };
    const post = (ruta: string, cuerpo: object) => e.m.llamar('POST', ruta, cuerpo, undefined, v);
    await post('/datos/camila/mensaje', { texto: PIDE, canal: 'web' });
    await post('/datos/camila/verificar', { correo: u.correo });
    const codigo = /\b(\d{6})\b/.exec(e.correos.at(-1)!.texto)![1];
    await post('/datos/camila/verificar/confirmar', { codigo });
    await e.chat(u.token, PREGUNTA, 'web');
    expect(e.llamadas).toHaveLength(0);
    expect(soloPersonas(await marca(e, u.id))).toBe(true);
  });

  it('responder o «Devolver a Camila» no la quita: solo el equipo, a propósito', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await e.wa(PIDE);
    const admin = (await e.m.cuenta('admin')).token;
    const ruta = `/datos/admin/camila/hilos/p-${u.id}`;
    const post = (r: string, cuerpo?: object) => e.m.llamar('POST', ruta + r, cuerpo, admin);
    expect((await post('/responder', { texto: 'Hola, te ayudo yo.' })).estado).toBe(200);
    expect(soloPersonas(await marca(e, u.id))).toBe(true);
    expect((await post('/devolver')).estado).toBe(409);
    expect(soloPersonas(await marca(e, u.id))).toBe(true);
    expect((await e.m.llamar('GET', ruta, undefined, admin)).datos.persona.soloPersonas).toBe(true);
    expect((await post('/devolver', { quitarMarca: true })).estado).toBe(200);
    await e.wa(PREGUNTA);
    expect(e.llamadas).toHaveLength(1);
    expect(enviado(e.llamadas)).toContain('Marina');
  });

  it('en un caso escrito por formulario: pasa al equipo sin modelo y marca su cuenta', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    const db = e.m.DB;
    const ticket = async (id: string, texto: string) => {
      await db
        .prepare(
          `INSERT INTO tickets(id,codigo,tipo,nombre,correo,asunto,usuario_id,datos_json) VALUES(?1,?1,'soporte','','','Ayuda',?2,'{"desde":"web"}')`,
        )
        .bind(id, u.id)
        .run();
      await db
        .prepare("INSERT INTO ticket_mensajes(id,ticket_id,autor,texto) VALUES(?1,?1,'persona',?2)")
        .bind(id, texto)
        .run();
      return camilaAtiendeTicket({ ...e.m.extra, DB: db } as unknown as Env, db, id);
    };
    for (const [id, texto] of [
      ['t1', PIDE],
      ['t2', PREGUNTA],
    ] as const)
      expect(await ticket(id, texto)).toMatchObject({ hecho: 'equipo', motivo: 'solo_personas' });
    expect(soloPersonas(await marca(e, u.id))).toBe(true);
    expect(e.llamadas).toHaveLength(0);
  });

  it('con la marca no sale ningún canal hacia el modelo, ni con el permiso de la app', () => {
    const p = { permiso_app: 1, humano_hasta: null } as Persona;
    expect(canalesParaElModelo(p)).toContain('whatsapp');
    expect(canalesParaElModelo({ ...p, humano_hasta: SIN_FIN })).toEqual([]);
  });

  it('nunca se ofrece: pedir una persona no la marca ni le habla de eso', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await e.wa('Quiero hablar con una persona');
    expect(e.whatsapps.join()).not.toMatch(/inteligencia artificial/i);
    expect(soloPersonas(await marca(e, u.id))).toBe(false);
  });
});

/** El ticket por su puerta de verdad: el formulario, la respuesta de la persona y «mejorar» del equipo. */
const contacto = (e: Escenario, correo: string, mensaje: string) =>
  e.m.llamar(
    'POST',
    '/datos/contacto',
    {
      nombre: 'Marina Ejemplo',
      correo,
      ciudad: 'El Vigía',
      soy: 'cliente',
      mensaje,
      idioma: 'es',
    },
    undefined,
    otraIp(),
  );
const ultimoTicket = async (e: Escenario) =>
  (await e.m.DB.prepare('SELECT id, codigo FROM tickets ORDER BY rowid DESC LIMIT 1').first<{
    id: string;
    codigo: string;
  }>())!;
const marcados = async (e: Escenario) =>
  Number(
    await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM camila_personas WHERE humano_hasta >= '9999'",
    ).first<number>('n'),
  );

describe('se puede pedir por cualquier camino, y vale después en todos', () => {
  type Cuenta = Awaited<ReturnType<Escenario['cuenta']>>;
  const queja = (e: Escenario, u: Cuenta, texto: string, app = false) =>
    e.m.llamar('POST', '/datos/quejas', { tipo: 'soporte', texto }, u.token, {
      ...otraIp(),
      ...(app ? { 'x-tumbite-app': 'cliente/0.1.104' } : {}),
    });
  const responderTicket = async (e: Escenario, texto: string) =>
    e.m.llamar(
      'POST',
      `/datos/tickets/${(await ultimoTicket(e)).codigo}/mensajes`,
      { texto },
      undefined,
      otraIp(),
    );
  const equipoContesta = async (e: Escenario) => {
    const admin = (await e.m.cuenta('admin')).token;
    const { id } = await ultimoTicket(e);
    const r = await e.m.llamar(
      'POST',
      `/datos/admin/tickets/${id}/mensajes`,
      { texto: 'Hola, te ayudo yo.' },
      admin,
    );
    expect(r.estado).toBeLessThan(300);
  };
  const foto = (e: Escenario, caption: string) =>
    e.wa('', undefined, { type: 'image', image: { id: 'foto-1', caption } });

  /** La Gerencia le escribió a este número o correo desde la ficha de un candidato a Gerente de Zona. */
  const candidato = async (e: Escenario, canal: 'whatsapp' | 'correo') => {
    const clave = await claveHiloCandidato(e.m.extra as never, 'post-1');
    await e.m.DB.prepare(
      "INSERT INTO postulaciones_gerente (id, nombre, documento, celular, correo, pais, zona) VALUES ('post-1', 'Marina Ejemplo', 'V0000001', '+584121234567', 'marina@ejemplo.com', 'VE', 'El Vigía')",
    ).run();
    await e.m.DB.prepare(
      "INSERT INTO postulaciones_gerente_mensajes (id, postulacion_id, canal, direccion, texto, para, hilo, resultado) VALUES ('sal-1', 'post-1', ?, 'salida', 'Hola', '+584121234567', ?, 'enviado')",
    )
      .bind(canal, clave)
      .run();
    return `support+g${clave}@divoox.com`;
  };

  const CAMINOS: Record<string, (e: Escenario, u: Cuenta) => Promise<unknown>> = {
    'chat de la web': (e, u) => e.chat(u.token, PIDE, 'web'),
    'chat de la app': (e, u) => e.chat(u.token, PIDE, 'app'),
    WhatsApp: (e) => e.wa(PIDE),
    'pie de una foto por WhatsApp': (e) => foto(e, PIDE),
    correo: (e, u) => e.correo(u.correo, PIDE),
    'asunto de un correo': (e, u) => e.correo(u.correo, 'Gracias por su atención', PIDE),
    'respuesta a un correo del equipo': async (e, u) => {
      await e.correo(u.correo, 'Quiero hablar con una persona');
      const admin = (await e.m.cuenta('admin')).token;
      const r = await e.m.llamar(
        'POST',
        `/datos/admin/camila/hilos/p-${u.id}/responder`,
        { texto: 'Hola, te ayudo yo.' },
        admin,
      );
      expect(r.estado).toBe(200);
      await e.correo(
        u.correo,
        `${PIDE}\n\nEl lun, 21 dic 2026 a las 10:00, Divoox <soporte@divoox.com> escribió:\n> Hola`,
      );
    },
    'ticket nuevo desde la web': (e, u) => queja(e, u, PIDE),
    'ticket nuevo desde la app': (e, u) => queja(e, u, PIDE, true),
    'ticket nuevo que además pregunta por su regalo': (e, u) =>
      queja(e, u, `No recibí mi regalo de bienvenida. ${PIDE}`),
    'respuesta en un ticket que el equipo ya contestó': async (e, u) => {
      await queja(e, u, 'Quiero hablar con una persona');
      await equipoContesta(e);
      expect((await responderTicket(e, PIDE)).estado).toBe(201);
    },
    'formulario de contacto, con el correo de su cuenta': async (e, u) =>
      expect((await contacto(e, u.correo, PIDE)).estado).toBe(201),
    'formulario de franquicia': async (e, u) =>
      expect(
        (
          await e.m.llamar(
            'POST',
            '/datos/franquicias',
            {
              nombre: 'Marina Ejemplo',
              correo: u.correo,
              telefono: '+13055550142',
              pais: 'Estados Unidos',
              ciudad: 'Novi',
              capital: '50k-150k',
              cuando: 'ya',
              mensaje: PIDE,
              idioma: 'es',
            },
            undefined,
            otraIp(),
          )
        ).estado,
      ).toBe(201),
    'respuesta por WhatsApp a la ficha de un candidato': async (e) => {
      await candidato(e, 'whatsapp');
      await e.wa(PIDE);
      expect(
        await e.m.DB.prepare(
          "SELECT COUNT(*) AS n FROM postulaciones_gerente_mensajes WHERE direccion = 'entrada'",
        ).first<number>('n'),
      ).toBe(1);
      // Se cierra esa ventana para que lo siguiente llegue a Camila.
      await e.m.DB.prepare('DELETE FROM postulaciones_gerente_mensajes').run();
    },
    'respuesta por correo a la ficha de un candidato': async (e, u) => {
      const para = await candidato(e, 'correo');
      await e.correo(u.correo, PIDE, 'Re: Tu solicitud', { para });
      expect(
        await e.m.DB.prepare(
          "SELECT COUNT(*) AS n FROM postulaciones_gerente_mensajes WHERE direccion = 'entrada'",
        ).first<number>('n'),
      ).toBe(1);
    },
    'reporte de un fallo a medias': async (e, u) => {
      await e.chat(u.token, 'La app se cierra sola cuando abro el mapa', 'web');
      await e.chat(u.token, PIDE, 'web');
    },
  };

  it.each(Object.keys(CAMINOS))('%s', async (camino) => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await e.m.DB.prepare('UPDATE camila_personas SET correo = ? WHERE usuario_id = ?')
      .bind(u.correo, u.id)
      .run();
    await CAMINOS[camino]!(e, u);
    expect(soloPersonas(await marca(e, u.id))).toBe(true);
    const abiertos = (await casos(e)).filter((c) => c.estado === 'abierto');
    expect(abiertos).toHaveLength(1);
    expect(abiertos[0]!.resumen).toMatch(/^Pidió que no se usen sus datos con IA/);
    // Desde ahí, nada suyo sale al proveedor: por ningún canal ni en un ticket nuevo.
    e.llamadas.length = 0;
    await e.chat(u.token, PREGUNTA, 'web');
    await e.chat(u.token, PREGUNTA, 'app');
    await e.wa(PREGUNTA);
    await e.correo(u.correo, PREGUNTA);
    await queja(e, u, PREGUNTA);
    expect(e.llamadas).toHaveLength(0);
  });

  it('sin la petición, esos mismos caminos sí llegan al modelo (la prueba de arriba mide algo)', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await e.chat(u.token, PREGUNTA, 'web');
    await e.wa(`${PREGUNTA} Voy a la playa.`);
    await e.correo(u.correo, `${PREGUNTA} Voy a la montaña.`);
    expect(e.llamadas).toHaveLength(3);
  });

  it('un ticket sin sesión y sin cuenta: la marca queda en ese correo, escrito como lo escriba', async () => {
    const e = await escenario();
    await contacto(e, 'Juan.Perez@gmail.com', PIDE);
    expect(await casos(e)).toMatchObject([{ motivo: 'solo_personas', estado: 'abierto' }]);
    await e.correo('juanperez@gmail.com', PREGUNTA);
    await contacto(e, 'juanperez+algo@gmail.com', PREGUNTA);
    expect(e.llamadas).toHaveLength(0);
    // Y «mejorar» de ese último ticket tampoco manda nada.
    const admin = (await e.m.cuenta('admin')).token;
    const r = await e.m.llamar(
      'POST',
      `/datos/admin/tickets/${(await ultimoTicket(e)).id}/mejorar`,
      { texto: 'Hola Juan, ya lo revisamos.' },
      admin,
    );
    expect(r.estado).toBe(409);
    expect(e.llamadas).toHaveLength(0);
  });

  it('un correo que la cuenta NO confirmó no marca esa cuenta: solo ese correo', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await e.m.DB.prepare('UPDATE usuarios SET correo_confirmado_en = NULL WHERE id = ?')
      .bind(u.id)
      .run();
    await contacto(e, u.correo, PIDE);
    expect(soloPersonas(await marca(e, u.id))).toBe(false);
    expect(await marcados(e)).toBe(1);
  });

  it('«mejorar» con IA la respuesta a una persona marcada: 409 y nada al proveedor', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await queja(e, u, 'Quiero hablar con una persona');
    const admin = (await e.m.cuenta('admin')).token;
    const mejorar = async () =>
      e.m.llamar(
        'POST',
        `/datos/admin/tickets/${(await ultimoTicket(e)).id}/mejorar`,
        { texto: 'Hola Marina, ya lo revisamos.' },
        admin,
      );
    await mejorar();
    expect(e.llamadas).toHaveLength(1);
    await e.wa(PIDE);
    const r = await mejorar();
    expect(r.estado).toBe(409);
    expect(e.llamadas).toHaveLength(1);
  });
});

describe('la marca es de la persona, no de una sola cuenta', () => {
  it('su hilo de correo aparte también queda marcado, aunque la cuenta no haya confirmado el correo', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await e.m.DB.prepare('UPDATE usuarios SET correo_confirmado_en = NULL WHERE id = ?')
      .bind(u.id)
      .run();
    await e.m.DB.prepare("INSERT INTO camila_personas (id, correo) VALUES ('hilo-correo', ?)")
      .bind(u.correo)
      .run();
    await e.chat(u.token, PIDE, 'web');
    await e.correo(u.correo, PREGUNTA);
    expect(e.llamadas).toHaveLength(0);
    expect(
      soloPersonas(
        await e.m.DB.prepare(
          "SELECT humano_hasta FROM camila_personas WHERE id = 'hilo-correo'",
        ).first<{ humano_hasta: string | null }>(),
      ),
    ).toBe(true);
  });

  const visita = { 'x-camila-visita': 'v'.repeat(40) };
  const enWeb = (e: Escenario, texto: string, token?: string) =>
    e.m.llamar('POST', '/datos/camila/mensaje', { texto, canal: 'web' }, token, {
      ...visita,
      ...otraIp(),
    });

  it('lo pide en la web sin sesión y después entra con su cuenta: la marca pasa, y quitarla vale', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await enWeb(e, PIDE);
    await enWeb(e, PREGUNTA, u.token);
    expect(e.llamadas).toHaveLength(0);
    expect(soloPersonas(await marca(e, u.id))).toBe(true);
    await e.wa(PREGUNTA);
    expect(e.llamadas).toHaveLength(0);
    // El equipo la quita: no vuelve sola por la ficha del navegador.
    const admin = (await e.m.cuenta('admin')).token;
    await e.m.llamar(
      'POST',
      `/datos/admin/camila/hilos/p-${u.id}/devolver`,
      { quitarMarca: true },
      admin,
    );
    await enWeb(e, PREGUNTA, u.token);
    expect(e.llamadas).toHaveLength(1);
  });

  it('dos cuentas en un celular: si la otra pasa a ser la del WhatsApp, sigue sin ir al modelo', async () => {
    const e = await escenario();
    const conductor = await e.cuenta('repartidor', 'Marina Ejemplo');
    const cliente = await e.cuenta('cliente', 'Marina Ejemplo');
    const confirmo = (id: string, cuando: string) =>
      e.m.DB.prepare('UPDATE usuarios SET telefono_verificado_en = ? WHERE id = ?')
        .bind(cuando, id)
        .run();
    await confirmo(conductor.id, '2026-11-01 10:00:00');
    await confirmo(cliente.id, '2026-12-01 10:00:00');
    await e.wa(PIDE);
    expect(soloPersonas(await marca(e, conductor.id))).toBe(true);
    await confirmo(conductor.id, '2026-12-20 10:00:00');
    await e.wa(PREGUNTA);
    await e.chat(conductor.token, PREGUNTA, 'web');
    expect(e.llamadas).toHaveLength(0);
  });

  it('la otra cuenta confirma el celular DESPUÉS de pedirlo: también vale', async () => {
    const e = await escenario();
    const cliente = await e.cuenta('cliente', 'Marina Ejemplo');
    await e.wa(PIDE);
    const conductor = await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.m.DB.prepare(
      "UPDATE usuarios SET telefono_verificado_en = datetime('now', '-1 day') WHERE id = ?",
    )
      .bind(cliente.id)
      .run();
    await e.wa(PREGUNTA);
    await e.chat(conductor.token, PREGUNTA, 'web');
    expect(e.llamadas).toHaveLength(0);
  });

  it('el equipo la pone a mano: vale en todos los canales y la puede quitar', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    const admin = (await e.m.cuenta('admin')).token;
    const ruta = `/datos/admin/camila/hilos/p-${u.id}`;
    expect((await e.m.llamar('POST', `${ruta}/solo-personas`, undefined, u.token)).estado).toBe(
      403,
    );
    expect(soloPersonas(await marca(e, u.id))).toBe(false);
    expect((await e.m.llamar('POST', `${ruta}/solo-personas`, undefined, admin)).estado).toBe(200);
    await e.wa(PREGUNTA);
    await e.correo(u.correo, PREGUNTA);
    await e.chat(u.token, PREGUNTA, 'web');
    expect(e.llamadas).toHaveLength(0);
    expect(await casos(e)).toMatchObject([{ motivo: 'solo_personas', estado: 'abierto' }]);
    await e.m.llamar('POST', `${ruta}/devolver`, { quitarMarca: true }, admin);
    await e.wa(PREGUNTA);
    expect(e.llamadas).toHaveLength(1);
  });
});

describe('el pedido vale aunque el mensaje pase el tope del día', () => {
  const alTope = {
    'WhatsApp, por número': async (e: Escenario) => {
      await e.wa('Hola');
      await e.m.DB.prepare('UPDATE whatsapp_entrantes SET intentos = 100000').run();
    },
    'correo, el de todos': async (e: Escenario) => {
      await e.m.DB.prepare(
        "INSERT INTO camila_correo_dia (dia, recibidos, atendidos) VALUES (date('now'), 100000, 100000)",
      ).run();
    },
    'correo, por persona': async (e: Escenario, u: { id: string }) => {
      for (let i = 0; i < 12; i++)
        await e.m.DB.prepare(
          "INSERT INTO camila_correos (id, persona_id, message_id, de, asunto, referencias) VALUES (?1, ?2, ?1, 'x', '', '')",
        )
          .bind(`tope-${i}`, `p-${u.id}`)
          .run();
    },
  };
  it.each(Object.keys(alTope) as (keyof typeof alTope)[])('%s', async (cual) => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await e.m.DB.prepare('UPDATE camila_personas SET correo = ? WHERE usuario_id = ?')
      .bind(u.correo, u.id)
      .run();
    await alTope[cual](e, u);
    e.llamadas.length = 0;
    e.whatsapps.length = 0;
    const manda = (texto: string) =>
      cual.startsWith('WhatsApp') ? e.wa(texto) : e.correo(u.correo, texto);
    await manda(PREGUNTA);
    expect(soloPersonas(await marca(e, u.id))).toBe(false);
    await manda(PIDE);
    await manda(PIDE);
    expect(soloPersonas(await marca(e, u.id))).toBe(true);
    const abiertos = await casos(e);
    expect(abiertos).toHaveLength(1);
    expect(abiertos[0]).toMatchObject({ motivo: 'solo_personas', estado: 'abierto' });
    // Insistir no repite nada, y el mensaje sigue sin atenderse: ni IA ni respuesta.
    expect(String(abiertos[0]!.resumen).match(/Pidió que/g)).toHaveLength(1);
    expect(e.llamadas).toHaveLength(0);
    expect(e.whatsapps).toHaveLength(0);
  });

  it('correo: si lo pide en el asunto, también', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await alTope['correo, el de todos'](e);
    await e.correo(u.correo, 'Gracias por su atención', PIDE);
    expect(await marcados(e)).toBeGreaterThan(0);
  });
});

describe('quitar la marca desde el panel lo deja todo en su sitio', () => {
  const visita = { 'x-camila-visita': 'v'.repeat(40) };
  const enWeb = (e: Escenario, texto: string, token?: string) =>
    e.m.llamar('POST', '/datos/camila/mensaje', { texto, canal: 'web' }, token, {
      ...visita,
      ...otraIp(),
    });
  const quitar = async (e: Escenario, persona: string) =>
    e.m.llamar(
      'POST',
      `/datos/admin/camila/hilos/${persona}/devolver`,
      { quitarMarca: true },
      (await e.m.cuenta('admin')).token,
    );
  const anonima = async (e: Escenario) =>
    (await e.m.DB.prepare(
      'SELECT id FROM camila_personas WHERE visitante_hash IS NOT NULL',
    ).first<string>('id'))!;

  it.each(['su cuenta', 'el navegador'])(
    'desde %s: cierra el caso del pedido y limpia la cuenta y la ficha del navegador',
    async (desde) => {
      const e = await escenario();
      const u = await e.cuenta('cliente', 'Marina Ejemplo');
      await enWeb(e, PIDE);
      // El equipo le contesta al visitante marcado: eso no borra a qué cuenta pasa después.
      await e.m.llamar(
        'POST',
        `/datos/admin/camila/hilos/${await anonima(e)}/responder`,
        { texto: 'Hola, te ayudo yo.' },
        (await e.m.cuenta('admin')).token,
      );
      await enWeb(e, PREGUNTA, u.token);
      await e.m.llamar(
        'POST',
        `/datos/admin/camila/hilos/${await anonima(e)}/responder`,
        { texto: 'Sigo aquí.' },
        (await e.m.cuenta('admin')).token,
      );
      expect(soloPersonas(await marca(e, u.id))).toBe(true);
      const r = await quitar(e, desde === 'su cuenta' ? `p-${u.id}` : await anonima(e));
      expect(r.estado).toBe(200);
      expect(await marcados(e)).toBe(0);
      expect((await casos(e)).filter((c) => c.estado === 'abierto')).toEqual([]);
      expect(e.llamadas).toHaveLength(0);
      await enWeb(e, PREGUNTA, u.token);
      await enWeb(e, `${PREGUNTA} Voy a la playa.`);
      expect(e.llamadas).toHaveLength(2);
    },
  );

  it('no cierra un caso suyo de otro tema, ni toca a otra persona', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    const otra = await e.cuenta('cliente', 'Zoraida Cliente');
    await e.m.DB.prepare("UPDATE usuarios SET telefono_canonico = '584149999999' WHERE id = ?")
      .bind(otra.id)
      .run();
    await e.m.DB.prepare(
      "INSERT INTO camila_casos (id, persona_id, resumen, motivo) VALUES ('k-otro', ?, 'Mi pago no llega', 'ayuda')",
    )
      .bind(`p-${u.id}`)
      .run();
    await e.chat(u.token, PIDE, 'web');
    await e.chat(otra.token, PIDE, 'web');
    await quitar(e, `p-${u.id}`);
    expect(soloPersonas(await marca(e, u.id))).toBe(false);
    expect(soloPersonas(await marca(e, otra.id))).toBe(true);
    const abiertos = (await casos(e)).filter((c) => c.estado === 'abierto');
    expect(abiertos).toHaveLength(2);
  });
});

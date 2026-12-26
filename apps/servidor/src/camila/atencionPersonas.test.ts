import { afterEach, describe, expect, it, vi } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import type { Env } from '../env';
import { darPermisoIa } from '../pruebas/ayuda';
import { PREGUNTA, enviado, escenario } from '../pruebas/soporteCamila';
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

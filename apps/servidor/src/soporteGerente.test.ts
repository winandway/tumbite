import { describe, expect, it, vi } from 'vitest';
import { PERMISO_SOPORTE, permisoGerente } from '@tumbite/compartido';
import { PIN_PRUEBA, type Mundo, mundo } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';
import { HORAS_SUBE_A_DIVOOX, esperaDe, subeADivoox } from './soporteGerente';

/**
 * C-SOPORTE-GERENTE (13 dic 2026, Richard por Gerencia: «que cada gerente de zona tenga esa bandeja
 * de entrada con los mensajes para responder… yo lo sigo viendo, porque si ellos no responden, yo
 * debo responder») — todos los países. La bandeja nace cerrada; con el permiso, el gerente ve SOLO lo
 * de sus ciudades que necesita a una persona; responde por el canal de la persona; marca resuelto; y lo
 * que no responde en unas horas sube solo al superadministrador.
 */
const VALENCIA = 'VE-CAR-VALENCIA';
const OP_TEL = '0414-9990023';
const PIN_OP = '3692';

async function escenario() {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, activa) VALUES (?, 'Valencia', 'VE', 'USD', 'America/Caracas', 10.16, -68.0, 1)",
  )
    .bind(VALENCIA)
    .run();
  const a = await m.agente('Gerente De Ejemplo');
  return { m, a };
}

let n = 0;
/**
 * Una conversación con Camila: la persona escribió hace `horas` horas, Camila respondió y dejó un caso
 * abierto para el equipo. Sin ciudad propia, toma la de su cuenta de conductor (`cuentaEn`).
 */
async function conversacion(
  m: Mundo,
  o: {
    zona?: string | null;
    cuentaEn?: string;
    horas?: number;
    caso?: boolean;
    canal?: 'web' | 'app' | 'correo' | 'whatsapp';
  },
) {
  n++;
  const id = `persona-soporte-${n}`;
  let usuario: string | null = null;
  if (o.cuentaEn) {
    usuario = `usuario-soporte-${n}`;
    await m.DB.prepare(
      `INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, ?, 'repartidor', 'x')`,
    )
      .bind(usuario, `${usuario}@ejemplo.com`, `Conductor De Ejemplo ${n}`)
      .run();
    await m.DB.prepare('INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?)')
      .bind(usuario, o.cuentaEn)
      .run();
  }
  const hace = (h: number) => `-${Math.round(h * 60)} minutes`;
  const horas = o.horas ?? 1;
  const canal = o.canal ?? 'web';
  await m.DB.batch([
    m.DB.prepare(
      `INSERT INTO camila_personas (id, usuario_id, nombre, idioma, zona_id, canal_ultimo, mensajes, actualizado_en)
       VALUES (?, ?, ?, 'es', ?, ?, 2, datetime('now', ?))`,
    ).bind(id, usuario, `Persona De Ejemplo ${n}`, o.zona ?? null, canal, hace(horas)),
    m.DB.prepare(
      `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en)
       VALUES (?, ?, ?, 'persona', 'Necesito ayuda con mi cuenta', datetime('now', ?))`,
    ).bind(`${id}-m1`, id, canal, hace(horas)),
    m.DB.prepare(
      `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en)
       VALUES (?, ?, ?, 'camila', 'Le paso tu caso al equipo.', datetime('now', ?))`,
    ).bind(`${id}-m2`, id, canal, hace(horas - 0.01)),
    ...(o.caso === false
      ? []
      : [
          m.DB.prepare(
            `INSERT INTO camila_casos (id, persona_id, resumen, motivo, creado_en)
             VALUES (?, ?, 'No puede entrar a su cuenta', 'ayuda', datetime('now', ?))`,
          ).bind(`${id}-caso`, id, hace(horas - 0.01)),
        ]),
  ]);
  return id;
}

const encender = async (m: Mundo, id: string, tipo = 'gerente') => {
  const r = await m.admin('PUT', 'permisos-gerentes', {
    tipo,
    id,
    permiso: PERMISO_SOPORTE,
    activo: true,
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
};

type Conv = { id: string; esperando: boolean; subioADivoox: boolean; ciudad: string };

describe('C-SOPORTE-GERENTE: el permiso', () => {
  it('está construido, sirve al Gerente de Zona y al de operaciones, y nace cerrado', async () => {
    const p = permisoGerente(PERMISO_SOPORTE);
    expect(p?.construido).toBe(true);
    expect(p?.papeles).toEqual(['gerente', 'operaciones']);
    const { m, a } = await escenario();
    expect((await m.como(a.cookie, 'GET', 'me')).datos.agente.permisos[PERMISO_SOPORTE]).toBe(
      false,
    );
    const persona = await conversacion(m, { zona: EL_VIGIA.id });
    for (const [metodo, ruta, cuerpo] of [
      ['GET', 'support'],
      ['GET', `support/${persona}`],
      ['GET', `support/${persona}/media/m1`],
      ['POST', `support/${persona}/reply`, { texto: 'Hola' }],
      ['POST', `support/${persona}/solve`],
    ] as const) {
      const r = await m.como(a.cookie, metodo, ruta, cuerpo);
      expect(r.estado, ruta).toBe(403);
      expect(r.datos.codigo, ruta).toBe('sin_permiso_gerente');
    }
    // Sin permiso no se escribió nada en la conversación.
    const f = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM camila_mensajes WHERE persona_id = ? AND autor = 'equipo'",
    )
      .bind(persona)
      .first<{ n: number }>();
    expect(Number(f?.n)).toBe(0);
  });
});

describe('C-SOPORTE-GERENTE: la bandeja', () => {
  it('solo descarga bajo demanda en la conversación correcta y rechaza formatos activos', async () => {
    const { m, a } = await escenario();
    await encender(m, a.id);
    const persona = await conversacion(m, { zona: EL_VIGIA.id, canal: 'whatsapp' });
    const otra = await conversacion(m, { zona: EL_VIGIA.id, canal: 'whatsapp' });
    await m.DB.prepare(
      "INSERT INTO soporte_medios_wa(mensaje_id,tipo,media_id) VALUES (?,'audio','solo-servidor')",
    )
      .bind(persona + '-m1')
      .run();
    const media = await import('./whatsappMedia');
    const archivo = vi
      .spyOn(media, 'bajarMediaWhatsapp')
      .mockResolvedValue({ mime: 'audio/ogg; codecs=opus', bytes: new Uint8Array([1, 2]) });
    try {
      const hilo = await m.como(a.cookie, 'GET', 'support/' + persona);
      expect(hilo.datos.mensajes[0].medio).toBe('audio');
      expect(JSON.stringify(hilo.datos)).not.toContain('solo-servidor');
      const abrir = (id: string) =>
        m.e.m.crudo('/datos/agent/support/' + id + '/media/' + persona + '-m1', {
          method: 'GET',
          headers: { cookie: a.cookie },
        });
      expect((await abrir(otra)).status).toBe(404);
      expect(archivo).not.toHaveBeenCalled();
      const r = await abrir(persona);
      expect(r.status).toBe(200);
      expect(r.headers.get('content-type')).toContain('audio/ogg');
      expect(r.headers.get('cache-control')).toContain('no-store');
      expect(Array.from(new Uint8Array(await r.arrayBuffer()))).toEqual([1, 2]);
      // C-QUIEN-ABRIO-ARCHIVO: queda con su nombre en el registro del equipo; nunca el archivo.
      const visto = await m.DB.prepare('SELECT usuario_id, objeto FROM accesos_sensibles').all();
      expect(visto.results).toEqual([
        { usuario_id: `gerente:${a.id}`, objeto: `mensaje:${persona}-m1` },
      ]);
      const jefe = await m.e.m.cuenta('admin', 'Soporte Total');
      const accesos = await m.e.m.llamar(
        'GET',
        '/datos/admin/equipo/registro?tipo=accesos',
        undefined,
        jefe.token,
      );
      expect(accesos.datos.registro[0]).toMatchObject({
        nombre: expect.stringMatching(/./),
        que: 'archivo_conversacion',
      });
      archivo.mockResolvedValueOnce({ mime: 'text/html', bytes: new Uint8Array([1]) });
      expect((await abrir(persona)).status).toBe(415);
      archivo.mockResolvedValueOnce(null);
      expect((await abrir(persona)).status).toBe(410);
      const registro = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        archivo.mockRejectedValueOnce(new Error('solo-servidor'));
        const temporal = await abrir(persona);
        expect(temporal.status).toBe(503);
        expect(await temporal.text()).not.toContain('solo-servidor');
        expect(registro).toHaveBeenCalled();
        expect(JSON.stringify(registro.mock.calls)).not.toContain('solo-servidor');
      } finally {
        registro.mockRestore();
      }
    } finally {
      archivo.mockRestore();
    }
  });
  it('ve SOLO lo de su ciudad que necesita a una persona, también por la ciudad de la cuenta', async () => {
    const { m, a } = await escenario();
    await encender(m, a.id);
    const suya = await conversacion(m, { zona: EL_VIGIA.id });
    const porCuenta = await conversacion(m, { zona: null, cuentaEn: EL_VIGIA.id });
    const ajena = await conversacion(m, { zona: VALENCIA });
    const sinCiudad = await conversacion(m, { zona: null });
    const r = await m.como(a.cookie, 'GET', 'support');
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const ids = (r.datos.conversaciones as Conv[]).map((c) => c.id);
    expect(ids.sort()).toEqual([suya, porCuenta].sort());
    expect(ids).not.toContain(ajena);
    expect(ids).not.toContain(sinCiudad);
    expect(r.datos.esperando).toBe(2);
    expect((await m.como(a.cookie, 'GET', `support/${ajena}/media/${ajena}-m1`)).estado).toBe(404);
    // Ni la cabecera de zona ni la ruta abren otra ciudad.
    const otra = await m.e.m.llamar('GET', `/datos/agent/support/${ajena}`, undefined, undefined, {
      cookie: a.cookie,
    });
    expect(otra.estado).toBe(404);
    const resp = await m.como(a.cookie, 'POST', `support/${ajena}/reply`, { texto: 'Hola' });
    expect(resp.estado).toBe(404);
    expect((await m.como(a.cookie, 'POST', `support/${ajena}/solve`)).estado).toBe(404);
  });

  it('responde por el canal de la persona, y el número se vacía al atender', async () => {
    const { m, a } = await escenario();
    await encender(m, a.id);
    const persona = await conversacion(m, { zona: EL_VIGIA.id, canal: 'app' });
    const hilo = await m.como(a.cookie, 'GET', `support/${persona}`);
    expect(hilo.estado).toBe(200);
    expect(hilo.datos.mensajes).toHaveLength(2);
    expect(hilo.datos.casos).toHaveLength(1);
    // Sin datos de contacto: se responde desde aquí.
    expect(JSON.stringify(hilo.datos)).not.toMatch(/ejemplo\.com/);
    const r = await m.como(a.cookie, 'POST', `support/${persona}/reply`, {
      texto: 'Ya revisé tu cuenta, intenta entrar de nuevo.',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.enviado).toBe(true);
    const m3 = await m.DB.prepare(
      "SELECT canal, texto, herramienta FROM camila_mensajes WHERE persona_id = ? AND autor = 'equipo'",
    )
      .bind(persona)
      .first<{ canal: string; texto: string; herramienta: string }>();
    expect(m3?.canal).toBe('app');
    expect(m3?.texto).toBe('Ya revisé tu cuenta, intenta entrar de nuevo.');
    expect(m3?.herramienta).toBe(`gerencia:gerente:${a.id}`);
    const p = await m.DB.prepare(
      "SELECT humano_hasta > datetime('now') AS tomada FROM camila_personas WHERE id = ?",
    )
      .bind(persona)
      .first<{ tomada: number }>();
    expect(Number(p?.tomada)).toBe(1);
    const lista = await m.como(a.cookie, 'GET', 'support');
    expect(lista.datos.esperando).toBe(0);
  });

  it('C-RESPUESTA-FUERA-DE-VENTANA: a quien escribió por WhatsApp hace más de un día, la respuesta del gerente le llega por el correo de su cuenta', async () => {
    const { m, a } = await escenario();
    await encender(m, a.id);
    const persona = await conversacion(m, {
      zona: EL_VIGIA.id,
      cuentaEn: EL_VIGIA.id,
      canal: 'whatsapp',
      horas: 30,
    });
    const r = await m.como(a.cookie, 'POST', `support/${persona}/reply`, {
      texto: 'Ya activé tu cuenta, entra de nuevo.',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    // Antes: enviado=false «fuera_de_ventana» y la persona nunca lo recibía.
    expect(r.datos.enviado).toBe(true);
    expect(r.datos.por).toContain('correo');
    const m3 = await m.DB.prepare(
      "SELECT herramienta FROM camila_mensajes WHERE persona_id = ? AND autor = 'equipo'",
    )
      .bind(persona)
      .first<{ herramienta: string }>();
    expect(m3?.herramienta).toBe(`gerencia:gerente:${a.id}`);
  });

  it('«Resuelto» cierra sus casos, le devuelve la conversación a Camila y sale de la bandeja', async () => {
    const { m, a } = await escenario();
    await encender(m, a.id);
    const persona = await conversacion(m, { zona: EL_VIGIA.id });
    await m.como(a.cookie, 'POST', `support/${persona}/reply`, { texto: 'Listo.' });
    const r = await m.como(a.cookie, 'POST', `support/${persona}/solve`);
    expect(r.estado).toBe(200);
    expect(r.datos.cerrados).toBe(1);
    const k = await m.DB.prepare(
      'SELECT estado, cerrado_por FROM camila_casos WHERE persona_id = ?',
    )
      .bind(persona)
      .first<{ estado: string; cerrado_por: string }>();
    expect(k).toEqual({ estado: 'cerrado', cerrado_por: `gerencia:gerente:${a.id}` });
    const p = await m.DB.prepare('SELECT humano_hasta FROM camila_personas WHERE id = ?')
      .bind(persona)
      .first<{ humano_hasta: string | null }>();
    expect(p?.humano_hasta).toBeNull();
    const lista = await m.como(a.cookie, 'GET', 'support');
    expect((lista.datos.conversaciones as Conv[]).map((c) => c.id)).not.toContain(persona);
  });

  it('C-SOPORTE-RESUELTO-QUEDA: si la persona escribió de último («Gracias») y se marca resuelto, sale de pendientes y no vuelve sola', async () => {
    const { m, a } = await escenario();
    await encender(m, a.id);
    const persona = await conversacion(m, { zona: EL_VIGIA.id, horas: 3 });
    await m.DB.prepare(
      `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en)
       VALUES (?, ?, 'web', 'persona', 'Gracias', datetime('now', '-60 minutes'))`,
    )
      .bind(`${persona}-gracias`, persona)
      .run();
    const antes = await m.como(a.cookie, 'GET', 'support');
    expect((antes.datos.conversaciones as Conv[]).map((c) => c.id)).toContain(persona);
    expect((await m.como(a.cookie, 'POST', `support/${persona}/solve`)).estado).toBe(200);
    // Una segunda vez, ya sin caso abierto, también cuenta (antes no dejaba huella).
    expect((await m.como(a.cookie, 'POST', `support/${persona}/solve`)).estado).toBe(200);
    const lista = await m.como(a.cookie, 'GET', 'support');
    expect((lista.datos.conversaciones as Conv[]).map((c) => c.id)).not.toContain(persona);
    expect(lista.datos.esperando).toBe(0);
    // Lo mismo en la bandeja del superadministrador.
    const sa = await m.admin('GET', 'camila/hilos?filtro=esperando');
    const hilos = (sa.datos.hilos ?? sa.datos.personas ?? []) as Array<{
      id: string;
      esperando?: boolean;
    }>;
    expect(hilos.filter((h) => h.id === persona && h.esperando)).toHaveLength(0);
    // Si la persona vuelve a escribir después, sí vuelve a la bandeja.
    await m.DB.prepare(
      `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en)
       VALUES (?, ?, 'web', 'persona', 'Otra cosa', datetime('now', '+1 minutes'))`,
    )
      .bind(`${persona}-otra`, persona)
      .run();
    const despues = await m.como(a.cookie, 'GET', 'support');
    expect((despues.datos.conversaciones as Conv[]).map((c) => c.id)).toContain(persona);
  });

  it('el gerente de operaciones con el permiso ve la ciudad de su Gerente y responde con su ficha', async () => {
    const { m, a } = await escenario();
    const lista = await m.como(a.cookie, 'GET', 'operations');
    const ag = await m.como(a.cookie, 'POST', 'operations', {
      nombre: 'Operaciones De Ejemplo',
      telefono: OP_TEL,
      zonaId: lista.datos.ciudades[0].id,
      parteBp: 1_000,
      pin: PIN_PRUEBA,
    });
    expect(ag.estado, JSON.stringify(ag.datos)).toBe(201);
    const ent = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono: OP_TEL });
    const v = await m.e.m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: ent.datos.codigoPrueba },
      undefined,
      { cookie: m.galleta(ent.res) },
    );
    const op = m.galleta(v.res);
    expect((await m.como(op, 'POST', 'pin', { pin: PIN_OP })).estado).toBe(200);
    const persona = await conversacion(m, { zona: EL_VIGIA.id });
    // El permiso del Gerente no se lo da a su equipo: cada quien el suyo.
    await encender(m, a.id);
    expect((await m.como(op, 'GET', 'support')).estado).toBe(403);
    await encender(m, ag.datos.id as string, 'operaciones');
    const r = await m.como(op, 'GET', 'support');
    expect(r.estado).toBe(200);
    expect((r.datos.conversaciones as Conv[]).map((c) => c.id)).toContain(persona);
    await m.como(op, 'POST', `support/${persona}/reply`, { texto: 'Te ayudo.' });
    const h = await m.admin('GET', `camila/hilos/${persona}`);
    const delEquipo = (h.datos.mensajes as { autor: string; autor_nombre: string | null }[]).find(
      (x) => x.autor === 'equipo',
    );
    expect(delEquipo?.autor_nombre).toBe('Operaciones De Ejemplo');
  });
});

describe('C-SOPORTE-GERENTE: lo que no responde sube a Divoox', () => {
  it(`pasadas ${HORAS_SUBE_A_DIVOOX} horas sin respuesta del gerente, el superadministrador lo ve marcado y arriba`, async () => {
    const { m, a } = await escenario();
    await encender(m, a.id);
    const reciente = await conversacion(m, { zona: EL_VIGIA.id, horas: 1 });
    const vieja = await conversacion(m, { zona: EL_VIGIA.id, horas: HORAS_SUBE_A_DIVOOX + 1 });
    // En Valencia nadie tiene la bandeja: ese caso es del equipo central desde el principio.
    const sinGerente = await conversacion(m, { zona: VALENCIA, horas: HORAS_SUBE_A_DIVOOX + 1 });
    const g = await m.como(a.cookie, 'GET', 'support');
    const delGerente = new Map((g.datos.conversaciones as Conv[]).map((c) => [c.id, c]));
    expect(delGerente.get(vieja)?.subioADivoox).toBe(true);
    expect(delGerente.get(reciente)?.subioADivoox).toBe(false);
    // El que más lleva esperando va primero en la bandeja del gerente.
    expect((g.datos.conversaciones as Conv[])[0]?.id).toBe(vieja);
    const r = await m.admin('GET', 'camila/hilos');
    expect(r.estado).toBe(200);
    const hilos = r.datos.hilos as { id: string; subioADivoox: boolean }[];
    const marca = new Map(hilos.map((h) => [h.id, h.subioADivoox]));
    expect(marca.get(vieja)).toBe(true);
    expect(marca.get(reciente)).toBe(false);
    expect(marca.get(sinGerente)).toBe(false);
    expect(hilos[0]?.id).toBe(vieja);
    // Cuando el gerente responde, deja de estar subido.
    await m.como(a.cookie, 'POST', `support/${vieja}/reply`, { texto: 'Perdón la demora.' });
    const despues = await m.admin('GET', 'camila/hilos');
    expect(
      (despues.datos.hilos as { id: string; subioADivoox: boolean }[]).find((h) => h.id === vieja)
        ?.subioADivoox,
    ).toBe(false);
  });

  it('la espera cuenta desde que se abrió el caso, no desde mensajes viejos ya atendidos', () => {
    const hace = (h: number) =>
      new Date(Date.now() - h * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
    const e = esperaDe({
      ultimo_autor: 'camila',
      ultimo_persona: hace(1.1),
      ultimo_equipo: null,
      ultima_respuesta: hace(1),
      caso_desde: hace(1),
      tras_equipo: hace(300),
      tras_respuesta: null,
      caso_abierto: true,
    });
    expect(e.esperando).toBe(true);
    expect(subeADivoox(e.desde)).toBe(false);
    expect(
      esperaDe({
        ultimo_autor: 'equipo',
        ultimo_persona: hace(5),
        ultimo_equipo: hace(4),
        ultima_respuesta: hace(4),
        caso_desde: hace(6),
        tras_equipo: null,
        tras_respuesta: null,
        caso_abierto: true,
      }).esperando,
    ).toBe(false);
  });
});

it.each([429, 500, 503])(
  'la descarga de soporte señala %i como temporal en ambas etapas',
  async (status) => {
    const { bajarMediaWhatsapp } = await import('./whatsappMedia');
    const env = { META_WHATSAPP_TOKEN: 'simulado' } as Parameters<typeof bajarMediaWhatsapp>[0];
    const pedir = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status }))
      .mockResolvedValueOnce(Response.json({ url: 'https://lookaside.fbsbx.com/temporal' }))
      .mockResolvedValueOnce(new Response(null, { status }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', pedir);
    try {
      await expect(bajarMediaWhatsapp(env, 'archivo', 'soporte')).rejects.toThrow();
      await expect(bajarMediaWhatsapp(env, 'archivo', 'soporte')).rejects.toThrow();
      await expect(bajarMediaWhatsapp(env, 'archivo', 'soporte')).resolves.toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  },
);

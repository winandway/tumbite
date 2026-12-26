import { afterEach, describe, expect, it, vi } from 'vitest';
import { nombrePropio } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { alRegistrarseConductor, textoBienvenida } from './camila/bienvenida';
import { TAREAS_RELOJ } from './rutas/operacion';
import { TAREA_COMPLETAR_DATOS_GERENTE, normalizarGrupoWhatsapp } from './gerenteContacto';

/**
 * C-GERENTE-CONTACTO (6 dic 2026, Richard por Gerencia: «Tu Gerente de Zona», borrador aprobado tal
 * cual) — todos los países; el pago móvil, solo donde el país lo usa (Venezuela).
 *
 * El Gerente de Zona carga una vez sus datos para el equipo (teléfono, WhatsApp, el enlace del grupo,
 * dónde vende saldo y cómo se le paga) y cada conductor de su equipo los ve en Driver. El grupo del
 * equipo lo ven SOLO los conductores de la zona del Gerente: nunca uno de otra zona. Sin Gerente, el
 * conductor ve a Soporte Divoox.
 */
const NORTE = 'VE-EJ-NORTE';
const SUR = 'VE-EJ-SUR';
const GRUPO = 'https://chat.whatsapp.com/EJEMPLO00000000000000';

afterEach(() => vi.unstubAllGlobals());

async function conGerente(extra: Record<string, unknown> = {}) {
  const m = mundo(
    { ADMIN_CORREOS: 'dueno@ejemplo.com', ...extra },
    { host: 'staging.tumbite.com' },
  );
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  for (const [id, nombre] of [
    [NORTE, 'Zona Norte Ejemplo'],
    [SUR, 'Zona Sur Ejemplo'],
  ])
    await m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, lat, lng, activa) VALUES (?, ?, 'VE', 'USD', 8.6, -71.6, 1)",
    )
      .bind(id, nombre)
      .run();
  const gerente = await m.cuenta('repartidor', 'Mariana Ejemplo');
  const r = await m.llamar(
    'POST',
    '/datos/admin/gerentes-zona',
    { usuarioId: gerente.id, zonaId: NORTE },
    admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const codigo = r.datos.gerente.equipo.codigo as string;
  /** Un conductor de `zona`; con `unirse`, entra al equipo del Gerente con su código. */
  const conductor = async (nombre: string, zona: string, unirse: boolean) => {
    const c = await m.cuenta('repartidor', nombre);
    await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(zona, c.id).run();
    if (unirse) {
      const u = await m.llamar('POST', '/datos/repartidor/invitacion', { codigo }, c.token);
      expect(u.estado, JSON.stringify(u.datos)).toBe(201);
    }
    return c;
  };
  const guardar = (cuerpo: Record<string, unknown>) =>
    m.llamar('PUT', '/datos/gerente-zona/datos-equipo', cuerpo, gerente.token);
  const miGerente = async (token: string) => {
    const x = await m.llamar('GET', '/datos/repartidor/mi-gerente', undefined, token);
    expect(x.estado, JSON.stringify(x.datos)).toBe(200);
    return x.datos;
  };
  return { m, admin, gerente, codigo, conductor, guardar, miGerente };
}

const DATOS = {
  telefono: '0412-000-0001',
  whatsapp: '0412-000-0002',
  grupoUrl: `${GRUPO}?mode=ems_copy_t`,
  venta: {
    direccion: 'Calle Principal 120, local 3, frente a la plaza',
    lat: 8.61,
    lng: -71.61,
    horario: 'Lunes a sábado, 8:00 a. m. a 6:00 p. m.',
  },
  pagoMovil: { banco: '0102', telefono: '0412-000-0003', documento: 'V-12.345.678' },
};

describe('C-GERENTE-CONTACTO: «Tu Gerente de Zona»', () => {
  it('el Gerente guarda sus datos; el enlace del grupo se guarda sin «?mode=…»', async () => {
    const { guardar, m, gerente } = await conGerente();
    const r = await guardar(DATOS);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.datos).toMatchObject({
      telefono: '0412-000-0001',
      whatsapp: '0412-000-0002',
      grupoUrl: GRUPO,
      venta: { direccion: DATOS.venta.direccion, horario: DATOS.venta.horario },
      pagoMovil: { banco: '0102', telefono: '0412-000-0003', documento: 'V-12345678' },
    });
    const g = await m.llamar('GET', '/datos/gerente-zona/datos-equipo', undefined, gerente.token);
    expect(g.estado).toBe(200);
    expect(g.datos).toMatchObject({
      zona: { id: NORTE, pais: 'VE' },
      pagoMovilDelPais: true,
      datos: { grupoUrl: GRUPO },
    });
  });

  it('el enlace del grupo se valida: un chat (wa.me) o cualquier otro enlace da 400', async () => {
    const { guardar } = await conGerente();
    for (const malo of [
      'https://wa.me/10000000000',
      'https://ejemplo.com/grupo',
      'chat.whatsapp.com/',
      'https://chat.whatsapp.com.ejemplo.com/EJEMPLO00000000000000',
    ]) {
      const r = await guardar({ ...DATOS, grupoUrl: malo });
      expect(r.estado, malo).toBe(400);
      expect(JSON.stringify(r.datos)).toContain('chat.whatsapp.com');
    }
    expect(normalizarGrupoWhatsapp(` ${GRUPO}?mode=ems_copy_t `)).toBe(GRUPO);
    expect(normalizarGrupoWhatsapp('https://wa.me/10000000000')).toBeNull();
  });

  it('el pago móvil exige un banco de la lista y una cédula o RIF válidos', async () => {
    const { guardar } = await conGerente();
    expect(
      (await guardar({ ...DATOS, pagoMovil: { ...DATOS.pagoMovil, banco: '9999' } })).estado,
    ).toBe(400);
    expect(
      (await guardar({ ...DATOS, pagoMovil: { ...DATOS.pagoMovil, documento: 'abc' } })).estado,
    ).toBe(400);
  });

  it('un conductor de su equipo y de su zona ve todo: teléfono, WhatsApp, el grupo, dónde comprar y el pago móvil', async () => {
    const { guardar, conductor, miGerente } = await conGerente();
    await guardar(DATOS);
    const c = await conductor('Andrés Ejemplo', NORTE, true);
    const d = await miGerente(c.token);
    expect(d.tipo).toBe('gerente');
    expect(d.gerente).toMatchObject({
      nombre: 'Mariana Ejemplo',
      iniciales: 'ME',
      conductores: 1,
      telefono: '0412-000-0001',
      whatsappUrl: 'https://wa.me/584120000002',
      grupoUrl: GRUPO,
      venta: { direccion: DATOS.venta.direccion, lat: 8.61, lng: -71.61 },
      pagoMovil: { banco: '0102', bancoNombre: 'Banco de Venezuela', documento: 'V-12345678' },
    });
  });

  it('EN ROJO: un conductor de OTRA zona nunca ve el grupo del equipo, aunque esté en el equipo', async () => {
    const { guardar, conductor, miGerente, m } = await conGerente();
    await guardar(DATOS);
    const c = await conductor('Pedro Ejemplo', NORTE, true);
    // Se mudó: su zona ya no es la del Gerente. Sigue viendo a su Gerente, pero el grupo NO.
    await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(SUR, c.id).run();
    await m.DB.prepare('UPDATE repartidores SET zona_id = ? WHERE usuario_id = ?')
      .bind(SUR, c.id)
      .run();
    const d = await miGerente(c.token);
    expect(d.tipo).toBe('gerente');
    expect(d.gerente.grupoUrl).toBeNull();
    expect(JSON.stringify(d)).not.toContain('chat.whatsapp.com');
    // Uno de otra zona y sin equipo: Soporte Divoox, y tampoco el grupo.
    const otro = await conductor('Luis Ejemplo', SUR, false);
    const s = await miGerente(otro.token);
    expect(s.tipo).toBe('soporte');
    expect(JSON.stringify(s)).not.toContain('chat.whatsapp.com');
  });

  it('un conductor de su zona sin equipo ve al Gerente de la zona (con el grupo)', async () => {
    const { guardar, conductor, miGerente } = await conGerente();
    await guardar(DATOS);
    const c = await conductor('Sofía Ejemplo', NORTE, false);
    const d = await miGerente(c.token);
    expect(d.tipo).toBe('gerente');
    expect(d.gerente.grupoUrl).toBe(GRUPO);
  });

  it('sin Gerente en su zona, el conductor ve a Soporte Divoox, nunca una tarjeta vacía', async () => {
    const { conductor, miGerente } = await conGerente();
    const c = await conductor('Luis Ejemplo', SUR, false);
    const d = await miGerente(c.token);
    expect(d).toMatchObject({ tipo: 'soporte' });
    expect(d.gerente ?? null).toBeNull();
  });

  it('solo un Gerente de Zona con cargo activo edita estos datos', async () => {
    const { m, conductor } = await conGerente();
    const c = await conductor('Andrés Ejemplo', NORTE, true);
    const r = await m.llamar('PUT', '/datos/gerente-zona/datos-equipo', DATOS, c.token);
    expect(r.estado).toBe(403);
  });

  it('el aviso «Completa los datos para tu equipo» llega UNA sola vez al Gerente con campos vacíos, y no al que ya los llenó', async () => {
    const { m, gerente, guardar } = await conGerente();
    expect(TAREAS_RELOJ.map((t) => t.nombre)).toContain(TAREA_COMPLETAR_DATOS_GERENTE.nombre);
    const env = { DB: m.DB } as never;
    await TAREA_COMPLETAR_DATOS_GERENTE.correr(env, m.DB);
    await TAREA_COMPLETAR_DATOS_GERENTE.correr(env, m.DB);
    const avisos = await m.DB.prepare(
      "SELECT titulo_es, cuerpo_es, datos_json FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'gerente_completar_datos'",
    )
      .bind(gerente.id)
      .all<{ titulo_es: string; cuerpo_es: string; datos_json: string }>();
    expect(avisos.results).toHaveLength(1);
    expect(avisos.results[0]?.cuerpo_es).toContain(
      'Completa los datos para tu equipo: pago móvil, WhatsApp y dónde vendes saldo',
    );
    expect(JSON.parse(avisos.results[0]?.datos_json ?? '{}')).toMatchObject({
      ruta: '/panel/team-details',
    });
    // Otro Gerente que ya llenó todo no recibe nada.
    await guardar(DATOS);
    const otros = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM avisos_enviados WHERE tipo = 'gerente_completar_datos'",
    ).first<{ n: number }>();
    expect(otros?.n).toBe(1);
  });

  it('EN ROJO: la bienvenida de Camila lleva el grupo y el WhatsApp de SU Gerente, nunca los de otro; el nombre con mayúscula inicial', async () => {
    const { m, admin, guardar, conductor } = await conGerente();
    await guardar(DATOS);
    // Un segundo Gerente, en la zona sur, con su propio grupo (nombre guardado en mayúsculas).
    const otro = await m.cuenta('repartidor', 'LUCIA EJEMPLO');
    const r = await m.llamar(
      'POST',
      '/datos/admin/gerentes-zona',
      { usuarioId: otro.id, zonaId: SUR },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const GRUPO_SUR = 'https://chat.whatsapp.com/EJEMPLOSUR000000000000';
    const g2 = await m.llamar(
      'PUT',
      '/datos/gerente-zona/datos-equipo',
      { ...DATOS, whatsapp: '0414-000-0009', grupoUrl: GRUPO_SUR },
      otro.token,
    );
    expect(g2.estado, JSON.stringify(g2.datos)).toBe(200);
    const codigoSur = r.datos.gerente.equipo.codigo as string;

    const norte = await conductor('Andrés Ejemplo', NORTE, true);
    const sur = await m.cuenta('repartidor', 'Bruno Ejemplo');
    await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(SUR, sur.id).run();
    expect(
      (await m.llamar('POST', '/datos/repartidor/invitacion', { codigo: codigoSur }, sur.token))
        .estado,
    ).toBe(201);

    const bienvenida = async (c: { id: string; token: string }, nombre: string) => {
      await alRegistrarseConductor(m.extra as never, m.DB, { id: c.id, nombre, idioma: 'es' });
      const hilo = await m.llamar('GET', '/datos/camila/hilo', undefined, c.token);
      return (
        (hilo.datos.mensajes as { texto: string }[])
          .map((x) => x.texto)
          .find((t) => t.includes('te doy la bienvenida')) ?? ''
      );
    };
    const tNorte = await bienvenida(norte, 'andrés ejemplo');
    expect(tNorte).toMatch(/^Hola, Andrés, te doy la bienvenida/);
    expect(tNorte).toMatch(
      new RegExp(
        `Si te trabas en algún paso, escríbeme por aquí\\.\\n\\nÚnete al grupo de WhatsApp del equipo de Mariana: ${GRUPO}\\nTu Gerente de Zona: Mariana, WhatsApp \\+584120000002$`,
      ),
    );
    expect(tNorte).not.toContain(GRUPO_SUR);

    const tSur = await bienvenida(sur, 'Bruno Ejemplo');
    expect(tSur).toContain(`Únete al grupo de WhatsApp del equipo de Lucia: ${GRUPO_SUR}`);
    expect(tSur).toContain('Tu Gerente de Zona: Lucia, WhatsApp +584140000009');
    expect(tSur).not.toContain(GRUPO);
    expect(tSur).not.toContain('LUCIA');
  });

  it('EN ROJO: por WhatsApp (dentro de las 24 horas) la bienvenida lleva el grupo de SU Gerente, nunca el de otro', async () => {
    const salidas: { para: string; texto: string }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (String(url).includes('graph.facebook.com') && init?.method === 'POST') {
        const b = JSON.parse(String(init.body)) as { to: string; text?: { body: string } };
        salidas.push({ para: b.to, texto: b.text?.body ?? '' });
        return new Response(JSON.stringify({ messages: [{ id: `wamid.${salidas.length}` }] }), {
          status: 200,
        });
      }
      return new Response('{}', { status: 200 });
    });
    const { m, admin, guardar, conductor } = await conGerente({
      META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
      META_WHATSAPP_PHONE_ID: '1000000000000001',
    });
    await guardar(DATOS);
    const otro = await m.cuenta('repartidor', 'LUCIA EJEMPLO');
    const r = await m.llamar(
      'POST',
      '/datos/admin/gerentes-zona',
      { usuarioId: otro.id, zonaId: SUR },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const GRUPO_SUR = 'https://chat.whatsapp.com/EJEMPLOSUR000000000000';
    await m.llamar(
      'PUT',
      '/datos/gerente-zona/datos-equipo',
      { ...DATOS, whatsapp: '0414-000-0009', grupoUrl: GRUPO_SUR },
      otro.token,
    );
    const norte = await conductor('Andrés Ejemplo', NORTE, true);
    const sur = await m.cuenta('repartidor', 'Bruno Ejemplo');
    await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(SUR, sur.id).run();
    await m.llamar(
      'POST',
      '/datos/repartidor/invitacion',
      { codigo: r.datos.gerente.equipo.codigo },
      sur.token,
    );
    // Los dos nos escribieron por WhatsApp hace un rato (la ventana de 24 horas está abierta).
    const escribio = async (id: string, tel: string) => {
      // C-CAMILA-SOPORTE-SIN-PERMISO: con su celular confirmado; a uno sin confirmar no se le escribe.
      await m.DB.prepare(
        "UPDATE usuarios SET telefono = ?, telefono_canonico = ?, telefono_verificado_en = datetime('now') WHERE id = ?",
      )
        .bind(`+${tel}`, tel, id)
        .run();
      await m.DB.prepare(
        `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto)
         SELECT ?, id, 'whatsapp', 'persona', 'Hola' FROM camila_personas WHERE usuario_id = ?`,
      )
        .bind(crypto.randomUUID(), id)
        .run();
    };
    await escribio(norte.id, '584120000101');
    await escribio(sur.id, '584140000202');
    salidas.length = 0;
    await alRegistrarseConductor(m.extra as never, m.DB, {
      id: norte.id,
      nombre: 'Andrés Ejemplo',
      idioma: 'es',
    });
    await alRegistrarseConductor(m.extra as never, m.DB, {
      id: sur.id,
      nombre: 'Bruno Ejemplo',
      idioma: 'es',
    });
    const aNorte = salidas.find((x) => x.para.endsWith('584120000101'))?.texto ?? '';
    const aSur = salidas.find((x) => x.para.endsWith('584140000202'))?.texto ?? '';
    expect(aNorte).toContain('Si te trabas en algún paso, escríbeme por aquí.');
    expect(aNorte).toContain(`Únete al grupo de WhatsApp del equipo de Mariana: ${GRUPO}`);
    expect(aNorte).toContain('Tu Gerente de Zona: Mariana, WhatsApp +584120000002');
    expect(aNorte).not.toContain(GRUPO_SUR);
    expect(aSur).toContain(`Únete al grupo de WhatsApp del equipo de Lucia: ${GRUPO_SUR}`);
    expect(aSur).toContain('Tu Gerente de Zona: Lucia, WhatsApp +584140000009');
    expect(aSur).not.toContain(GRUPO);
    expect(aSur).not.toContain('LUCIA');
  });

  it('la bienvenida sin enlace del grupo no trae esa línea; sin Gerente, termina como siempre', async () => {
    const solo = textoBienvenida('Ana', 'es', null, {
      nombre: 'Mariana',
      grupoUrl: null,
      whatsapp: '584120000002',
    });
    expect(solo).not.toContain('Únete al grupo');
    expect(solo).toMatch(
      /escríbeme por aquí\.\n\nTu Gerente de Zona: Mariana, WhatsApp \+584120000002$/,
    );
    expect(textoBienvenida('Ana', 'es')).toMatch(/escríbeme por aquí\.$/);
    expect(
      textoBienvenida('Megan', 'en', 'YUSWALDO', {
        nombre: 'Yuswaldo',
        grupoUrl: GRUPO,
        whatsapp: null,
      }),
    ).toMatch(
      /signed up on Yuswaldo's team[\s\S]*write to me here\.\n\nJoin the WhatsApp group of Yuswaldo's team: \S+\nYour Zone Manager: Yuswaldo$/,
    );
    expect(nombrePropio('YUSWALDO')).toBe('Yuswaldo');
    expect(nombrePropio('  maría   josé ')).toBe('María José');
  });
});

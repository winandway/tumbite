import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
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

async function conGerente() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' }, { host: 'staging.tumbite.com' });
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
});

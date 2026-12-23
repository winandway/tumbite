import { describe, expect, it } from 'vitest';
import { avisosParaCentral, sincronizarAvisosZona } from './avisosZona';
import { grupoDeZona, grupoPublicoDeZona } from './grupoZona';
import { PIN_PRUEBA, type Mundo, mundo } from './pruebas/agentesMundo';
import { RESTAURANTE_BASE } from './pruebas/ayuda';
import { EL_VIGIA } from './pruebas/comidaVe';
import { conductorDeMoto } from './pruebas/conductorMoto';

/**
 * C-AVISOS-ZONA-LOCALES (12 dic 2026, Richard: «deberían ya descentralizarse en cada punto. No
 * centralizarlo conmigo») — todos los países. El aviso de una zona le sale a quien puede resolverlo ahí:
 * tarea al Gerente de Operaciones, reporte al Gerente de Zona. Al superadmin solo le sube si la zona no
 * tiene gerente local o nadie lo atendió en 24 horas, y resumido.
 */

const OTRA = 'VE-EJ-OTRA';
const OP_TEL = '0414-9990011';

/**
 * Un conductor real (correo de verdad, vehículo aprobado) en la zona: con él, la zona cuenta. Con
 * `verificado` su identidad ya está aprobada (no deja tarea de verificación).
 */
async function conductorReal(m: Mundo, zona: string, { verificado = true } = {}) {
  const c = await conductorDeMoto(m.e.m, { lat: EL_VIGIA.lat, lng: EL_VIGIA.lng }, zona);
  await m.DB.prepare('UPDATE usuarios SET correo = ?, es_prueba = 0 WHERE id = ?')
    .bind(`real.${c.id.slice(0, 8)}@gmail.com`, c.id)
    .run();
  if (verificado)
    await m.DB.prepare(
      "INSERT OR REPLACE INTO kyc (usuario_id, estado, enviado_en, revisado_en) VALUES (?, 'aprobado', datetime('now'), datetime('now'))",
    )
      .bind(c.id)
      .run();
  return c.id;
}

/** El grupo de WhatsApp de la zona ya cargado (para que las pruebas del pánico miren solo el pánico). */
const conGrupo = (m: Mundo, zona: string) =>
  m.DB.prepare(
    "INSERT OR REPLACE INTO zona_grupo_whatsapp (zona_id, grupo_url, fuente, cargado_por, actualizado_en) VALUES (?, 'https://chat.whatsapp.com/EJEMPLO0000000000000001', 'equipo', 'x', datetime('now'))",
  )
    .bind(zona)
    .run()
    .then(() => conGruposPublico(m, zona));

/** C-GRUPOS-POR-PUBLICO: los grupos de clientes y de comercios ya cargados. */
const conGruposPublico = (m: Mundo, zona: string, publicos = ['clientes', 'comercios']) =>
  m.DB.batch(
    publicos.map((p) =>
      m.DB.prepare(
        `INSERT OR REPLACE INTO zona_grupos_publico (zona_id, publico, grupo_url, fuente, cargado_por, actualizado_en)
         VALUES (?, ?, 'https://chat.whatsapp.com/EJEMPLO000000000000000' || ?, 'equipo', 'x', datetime('now'))`,
      ).bind(zona, p, p.length),
    ),
  );

async function entrarOperador(m: Mundo) {
  const r = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono: OP_TEL });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  const v = await m.e.m.llamar(
    'POST',
    '/datos/agent/verify',
    { codigo: r.datos.codigoPrueba, pin: PIN_PRUEBA },
    undefined,
    { cookie: m.galleta(r.res) },
  );
  expect(v.estado, JSON.stringify(v.datos)).toBe(200);
  return m.galleta(v.res);
}

async function escenario({ conOperaciones = true, grupo = true } = {}) {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  await m.DB.prepare(
    "UPDATE zonas SET responsable_nombre = '', responsable_telefono = '', responsable_heredado_de = '' WHERE id = ?",
  )
    .bind(EL_VIGIA.id)
    .run();
  const a = await m.agente('José Martínez');
  await conductorReal(m, EL_VIGIA.id);
  if (grupo) await conGrupo(m, EL_VIGIA.id);
  let op = '';
  if (conOperaciones) {
    const lista = await m.como(a.cookie, 'GET', 'operations');
    const alta = await m.como(a.cookie, 'POST', 'operations', {
      nombre: 'Ana Ejemplo',
      telefono: OP_TEL,
      zonaId: lista.datos.ciudades[0].id,
      parteBp: 1_000,
      pin: PIN_PRUEBA,
    });
    expect(alta.estado, JSON.stringify(alta.datos)).toBe(201);
    op = await entrarOperador(m);
  }
  return { m, a, op };
}

/** Una zona con un contacto de pánico copiado de otra ciudad (de antes de C-PANICO-SIN-COPIA). */
const copiado = (m: Mundo, zona: string) =>
  m.DB.prepare(
    "UPDATE zonas SET responsable_nombre = 'Copiado', responsable_telefono = '+584121112233', responsable_heredado_de = ? WHERE id = ?",
  )
    .bind(OTRA, zona)
    .run();

const telefonoZona = async (m: Mundo, id: string) =>
  m.DB.prepare(
    'SELECT responsable_telefono AS t, responsable_por AS por, responsable_aceptado_en AS en FROM zonas WHERE id = ?',
  )
    .bind(id)
    .first<{ t: string; por: string; en: string | null }>();

describe('C-AVISOS-ZONA-LOCALES: el aviso de una zona va a su gente, no al superadmin', () => {
  it('C-SIN-AVISO-PANICO-SIN-RESPONSABLE: una zona sin contacto de pánico no da tarea, reporte ni aviso', async () => {
    const { m, a, op } = await escenario();
    const deOp = await m.como(op, 'GET', 'zone-tasks');
    expect(deOp.estado, JSON.stringify(deOp.datos)).toBe(200);
    expect(deOp.datos.tareas).toEqual([]);
    expect(deOp.datos.reporte).toEqual([]);
    const deGerente = await m.como(a.cookie, 'GET', 'zone-tasks');
    expect(deGerente.datos.tareas).toEqual([]);
    expect(deGerente.datos.reporte).toEqual([]);
    const central = await m.admin('GET', 'avisos-zona');
    expect(central.estado, JSON.stringify(central.datos)).toBe(200);
    expect(central.datos.escalados).toEqual([]);
    expect(central.datos.enManosLocales).toBe(0);
    expect(await sincronizarAvisosZona(m.DB)).toEqual({ nuevos: 0, resueltos: 0 });
    expect(JSON.stringify(central.datos)).not.toContain('panico_sin_responsable');
  });

  it('un contacto copiado de otra ciudad: tarea al Gerente de Operaciones, reporte al Gerente de Zona', async () => {
    const { m, a, op } = await escenario();
    await copiado(m, EL_VIGIA.id);
    const deOp = await m.como(op, 'GET', 'zone-tasks');
    expect(deOp.datos.tareas.map((t: { tipo: string }) => t.tipo)).toEqual(['panico_copiado']);
    const deGerente = await m.como(a.cookie, 'GET', 'zone-tasks');
    expect(deGerente.datos.reporte).toEqual([
      { tipo: 'panico_copiado', horas: 0, plazoHoras: 24, aCargo: ['Ana E.'] },
    ]);
    expect((await m.admin('GET', 'avisos-zona')).datos.enManosLocales).toBe(1);
  });

  it('el Gerente de Operaciones se pone como contacto con su casilla y su propio número; puede quitarse', async () => {
    const { m, op } = await escenario();
    await copiado(m, EL_VIGIA.id);
    const sin = await m.como(op, 'POST', 'zone-tasks/panic-contact', { acepto: false });
    expect(sin.estado).toBe(400);
    expect((await telefonoZona(m, EL_VIGIA.id))?.t ?? '').toBe('+584121112233');
    const si = await m.como(op, 'POST', 'zone-tasks/panic-contact', { acepto: true });
    expect(si.estado, JSON.stringify(si.datos)).toBe(200);
    expect(si.datos.tareas).toEqual([]);
    expect(si.datos.contactoPanico).toEqual({ nombre: 'Ana E.', esMio: true });
    const z = await telefonoZona(m, EL_VIGIA.id);
    expect(z?.t).toBe('+584149990011');
    expect(z?.por).toMatch(/^op:/);
    expect(z?.en).toBeTruthy();
    const fuera = await m.como(op, 'DELETE', 'zone-tasks/panic-contact');
    expect(fuera.estado).toBe(200);
    expect((await telefonoZona(m, EL_VIGIA.id))?.t).toBe('');
  });

  it('nadie quita ni reemplaza el número que puso otro desde su panel; el Gerente no ve el número', async () => {
    const { m, a, op } = await escenario();
    expect((await m.como(op, 'POST', 'zone-tasks/panic-contact', { acepto: true })).estado).toBe(
      200,
    );
    expect((await m.como(a.cookie, 'DELETE', 'zone-tasks/panic-contact')).estado).toBe(403);
    const g = await m.como(a.cookie, 'GET', 'zone-tasks');
    expect(g.datos.contactoPanico).toEqual({ nombre: 'Ana E.', esMio: false });
    expect(JSON.stringify(g.datos)).not.toContain('9990011');
  });

  it('sin Gerentes de Operaciones, la tarea es del Gerente de Zona', async () => {
    const { m, a } = await escenario({ conOperaciones: false });
    await copiado(m, EL_VIGIA.id);
    const g = await m.como(a.cookie, 'GET', 'zone-tasks');
    expect(g.datos.tareas.map((t: { tipo: string }) => t.tipo)).toEqual(['panico_copiado']);
    expect(g.datos.reporte).toEqual([]);
  });

  it('a las 24 horas sin atender sube al superadmin, una sola tarjeta resumida', async () => {
    const { m } = await escenario();
    await copiado(m, EL_VIGIA.id);
    expect(await sincronizarAvisosZona(m.DB)).toEqual({ nuevos: 1, resueltos: 0 });
    expect(await sincronizarAvisosZona(m.DB)).toEqual({ nuevos: 0, resueltos: 0 });
    await m.DB.prepare("UPDATE avisos_zona SET desde = datetime('now', '-25 hours')").run();
    const c = await avisosParaCentral(m.DB);
    expect(c.escalados).toMatchObject([
      { zonaId: EL_VIGIA.id, tipo: 'panico_copiado', motivo: 'sin_atender' },
    ]);
    expect(c.escalados[0]!.horas).toBeGreaterThanOrEqual(24);
  });

  it('una zona sin ningún gerente local sube directo, y al resolverse el aviso se borra', async () => {
    const { m } = await escenario({ conOperaciones: false });
    await m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'Zona Otra', 'VE', 'USD', 'America/Caracas', 9, -70, 20, 1)",
    )
      .bind(OTRA)
      .run();
    await conductorReal(m, OTRA);
    const c = await avisosParaCentral(m.DB);
    const deOtra = c.escalados.filter((e) => e.zonaId === OTRA).map((e) => [e.tipo, e.motivo]);
    expect(deOtra).toEqual([
      ['zona_sin_gerente', 'solo_central'],
      ['grupo_sin_cargar', 'sin_gerente_local'],
      ['grupo_clientes_sin_cargar', 'sin_gerente_local'],
      ['grupo_comercios_sin_cargar', 'sin_gerente_local'],
    ]);
    await sincronizarAvisosZona(m.DB);
    await conGruposPublico(m, OTRA, ['clientes']);
    expect((await sincronizarAvisosZona(m.DB)).resueltos).toBe(1);
  });

  // ─── Segunda parte: verificaciones y grupo de WhatsApp (Gerencia, 12 dic 2026) ───

  it('conductor nuevo sin verificar: tarea del Gerente de Operaciones con la palanca, reporte sin nombres al Gerente', async () => {
    const { m, a, op } = await escenario();
    await m.DB.prepare(
      "UPDATE zonas SET responsable_nombre = 'Ana', responsable_telefono = '+584149990011' WHERE id = ?",
    )
      .bind(EL_VIGIA.id)
      .run();
    const nuevo = await conductorReal(m, EL_VIGIA.id, { verificado: false });
    // Sin la palanca el Gerente de Operaciones no la ve: la tiene el Gerente (que sí la tiene).
    const sinPalanca = await m.como(op, 'GET', 'zone-tasks');
    expect(sinPalanca.datos.tareas).toEqual([]);
    const g0 = await m.como(a.cookie, 'GET', 'zone-tasks');
    expect(g0.datos.tareas.map((t: { tipo: string }) => t.tipo)).toEqual([
      'verificacion_por_completar',
    ]);
    // Con la palanca encendida, la tarea es suya y el Gerente recibe el reporte.
    await m.DB.prepare('UPDATE gerentes_operaciones SET puede_kyc = 1').run();
    const deOp = await m.como(op, 'GET', 'zone-tasks');
    expect(deOp.datos.tareas).toMatchObject([
      {
        tipo: 'verificacion_por_completar',
        plazoHoras: 48,
        cuantos: 1,
        conductores: [{ id: nuevo, que: 'identidad' }],
      },
    ]);
    const g = await m.como(a.cookie, 'GET', 'zone-tasks');
    expect(g.datos.tareas).toEqual([]);
    expect(g.datos.reporte).toEqual([
      {
        tipo: 'verificacion_por_completar',
        horas: 0,
        plazoHoras: 48,
        aCargo: ['Ana E.'],
        cuantos: 1,
      },
    ]);
    expect(JSON.stringify(g.datos)).not.toContain(nuevo);
    // Al centro, nada hasta las 48 horas; después, solo ese conductor, en una línea.
    expect((await avisosParaCentral(m.DB)).escalados).toEqual([]);
    await m.DB.prepare("UPDATE usuarios SET creado_en = datetime('now', '-49 hours') WHERE id = ?")
      .bind(nuevo)
      .run();
    expect((await avisosParaCentral(m.DB)).escalados).toMatchObject([
      { tipo: 'verificacion_por_completar', cuantos: 1, motivo: 'sin_atender' },
    ]);
    // Lo que ya espera la decisión del equipo no es tarea de la zona.
    await m.DB.prepare(
      "INSERT OR REPLACE INTO kyc (usuario_id, estado, enviado_en) VALUES (?, 'pendiente', datetime('now'))",
    )
      .bind(nuevo)
      .run();
    expect((await m.como(op, 'GET', 'zone-tasks')).datos.tareas).toEqual([]);
  });

  it('si nadie de la zona tiene la palanca de verificar, sube directo al centro', async () => {
    const { m, a } = await escenario();
    await m.DB.prepare(
      "UPDATE zonas SET responsable_nombre = 'Ana', responsable_telefono = '+584149990011' WHERE id = ?",
    )
      .bind(EL_VIGIA.id)
      .run();
    await m.DB.prepare('UPDATE agentes SET puede_kyc = 0').run();
    await conductorReal(m, EL_VIGIA.id, { verificado: false });
    const g = await m.como(a.cookie, 'GET', 'zone-tasks');
    expect(g.datos.tareas).toEqual([]);
    expect(g.datos.reporte).toMatchObject([{ tipo: 'verificacion_por_completar', aCargo: [] }]);
    expect((await avisosParaCentral(m.DB)).escalados).toMatchObject([
      { tipo: 'verificacion_por_completar', cuantos: 1, motivo: 'sin_gerente_local' },
    ]);
  });

  it('zona sin grupo de WhatsApp: tarea del Gerente de Zona, que lo pega ahí; al centro a las 72 horas', async () => {
    const { m, a, op } = await escenario({ grupo: false });
    await conGruposPublico(m, EL_VIGIA.id);
    await m.DB.prepare(
      "UPDATE zonas SET responsable_nombre = 'Ana', responsable_telefono = '+584149990011' WHERE id = ?",
    )
      .bind(EL_VIGIA.id)
      .run();
    expect((await m.como(op, 'GET', 'zone-tasks')).datos.tareas).toEqual([]);
    const g = await m.como(a.cookie, 'GET', 'zone-tasks');
    expect(g.datos.tareas).toMatchObject([{ tipo: 'grupo_sin_cargar', plazoHoras: 72 }]);
    // A las 25 horas sigue siendo de la zona (su plazo es de 72).
    await sincronizarAvisosZona(m.DB);
    await m.DB.prepare("UPDATE avisos_zona SET desde = datetime('now', '-25 hours')").run();
    expect((await avisosParaCentral(m.DB)).escalados).toEqual([]);
    await m.DB.prepare("UPDATE avisos_zona SET desde = datetime('now', '-73 hours')").run();
    expect((await avisosParaCentral(m.DB)).escalados).toMatchObject([
      { tipo: 'grupo_sin_cargar', motivo: 'sin_atender' },
    ]);
    // Solo el Gerente lo carga, y solo un enlace de grupo.
    expect(
      (
        await m.como(op, 'POST', 'zone-tasks/group', {
          url: 'https://chat.whatsapp.com/EJEMPLO0000000000000002',
        })
      ).estado,
    ).toBe(403);
    expect(
      (await m.como(a.cookie, 'POST', 'zone-tasks/group', { url: 'https://wa.me/584140000000' }))
        .estado,
    ).toBe(400);
    const ok = await m.como(a.cookie, 'POST', 'zone-tasks/group', {
      url: 'https://chat.whatsapp.com/EJEMPLO0000000000000002',
    });
    expect(ok.estado, JSON.stringify(ok.datos)).toBe(200);
    expect(ok.datos.tareas).toEqual([]);
    expect((await grupoDeZona(m.DB, EL_VIGIA.id))?.url).toBe(
      'https://chat.whatsapp.com/EJEMPLO0000000000000002',
    );
    expect((await sincronizarAvisosZona(m.DB)).resueltos).toBe(1);
  });

  it('C-GRUPOS-POR-PUBLICO: «Carga el grupo de clientes» y «Carga el grupo de comercios», cada una con su enlace', async () => {
    const { m, a, op } = await escenario({ grupo: false });
    await m.DB.prepare(
      "INSERT OR REPLACE INTO zona_grupo_whatsapp (zona_id, grupo_url, fuente, cargado_por, actualizado_en) VALUES (?, 'https://chat.whatsapp.com/EJEMPLO0000000000000001', 'equipo', 'x', datetime('now'))",
    )
      .bind(EL_VIGIA.id)
      .run();
    await m.DB.prepare(
      "UPDATE zonas SET responsable_nombre = 'Ana', responsable_telefono = '+584149990011' WHERE id = ?",
    )
      .bind(EL_VIGIA.id)
      .run();
    const g = await m.como(a.cookie, 'GET', 'zone-tasks');
    expect(g.datos.tareas).toMatchObject([
      { tipo: 'grupo_clientes_sin_cargar', plazoHoras: 72 },
      { tipo: 'grupo_comercios_sin_cargar', plazoHoras: 72 },
    ]);
    const CLIENTES = 'https://chat.whatsapp.com/EJEMPLOCLIENTES0000000';
    const ok = await m.como(a.cookie, 'POST', 'zone-tasks/group', {
      url: CLIENTES,
      publico: 'clientes',
    });
    expect(ok.estado, JSON.stringify(ok.datos)).toBe(200);
    expect(ok.datos.tareas).toMatchObject([{ tipo: 'grupo_comercios_sin_cargar' }]);
    // Cada grupo va a su lugar: el de conductores sigue igual y el de comercios sigue vacío.
    expect((await grupoDeZona(m.DB, EL_VIGIA.id))?.url).toBe(
      'https://chat.whatsapp.com/EJEMPLO0000000000000001',
    );
    expect((await grupoPublicoDeZona(m.DB, EL_VIGIA.id, 'clientes'))?.url).toBe(CLIENTES);
    expect(await grupoPublicoDeZona(m.DB, EL_VIGIA.id, 'comercios')).toBeNull();
    // Solo el Gerente de Zona; el operador no.
    expect(
      (await m.como(op, 'POST', 'zone-tasks/group', { url: CLIENTES, publico: 'comercios' }))
        .estado,
    ).toBe(403);
  });

  // ─── Tercera parte: comercios por aprobar (Richard por Gerencia, 12 dic 2026) ───

  /** Un comercio real por aprobar en la zona, con lo que el revisor le pidió. */
  async function comercioPorAprobar(m: Mundo, zona: string, nombre = 'Pizzería Ejemplo') {
    const d = await m.e.m.cuenta('restaurante');
    const r = await m.e.m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      { ...RESTAURANTE_BASE, nombre, telefono: '+584145550123' },
      d.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = String(r.datos.restaurante.id);
    await m.DB.prepare('UPDATE restaurantes SET zona_id = ? WHERE id = ?').bind(zona, id).run();
    return id;
  }

  it('comercio nuevo por aprobar: tarea del Gerente de Zona con lo que le falta; al centro a las 24 horas', async () => {
    const { m, a, op } = await escenario();
    await m.DB.prepare(
      "UPDATE zonas SET responsable_nombre = 'Ana', responsable_telefono = '+584149990011' WHERE id = ?",
    )
      .bind(EL_VIGIA.id)
      .run();
    const id = await comercioPorAprobar(m, EL_VIGIA.id);
    // Al Gerente de Operaciones no le toca (es del Gerente de Zona).
    const deOp = (await m.como(op, 'GET', 'zone-tasks')).datos;
    expect(deOp.tareas).toEqual([]);
    expect(deOp.reporte).toEqual([]);
    const g = await m.como(a.cookie, 'GET', 'zone-tasks');
    expect(g.datos.tareas).toEqual([
      {
        tipo: 'comercio_por_aprobar',
        desde: expect.any(String),
        horas: 0,
        plazoHoras: 24,
        cuantos: 1,
        comercios: [
          {
            id,
            nombre: 'Pizzería Ejemplo',
            telefono: '+584145550123',
            faltan: ['foto', 'horario'],
            horas: 0,
          },
        ],
      },
    ]);
    // Dentro de su plazo no le llega al centro; a las 25 horas, sí, resumido.
    expect((await avisosParaCentral(m.DB)).escalados).toEqual([]);
    await m.DB.prepare(
      "UPDATE restaurantes SET creado_en = datetime('now', '-25 hours') WHERE id = ?",
    )
      .bind(id)
      .run();
    expect((await avisosParaCentral(m.DB)).escalados).toMatchObject([
      { tipo: 'comercio_por_aprobar', cuantos: 1, horas: 25, motivo: 'sin_atender' },
    ]);
    // El reloj no lo anota (sale de la fecha del comercio) y al aprobarlo desaparece.
    await sincronizarAvisosZona(m.DB);
    expect(await m.DB.prepare('SELECT COUNT(*) AS n FROM avisos_zona').first()).toEqual({ n: 0 });
    await m.DB.prepare("UPDATE restaurantes SET estado = 'aprobado' WHERE id = ?").bind(id).run();
    expect((await m.como(a.cookie, 'GET', 'zone-tasks')).datos.tareas).toEqual([]);
    expect((await avisosParaCentral(m.DB)).escalados).toEqual([]);
  });

  it('comercio de una zona sin Gerente: sube directo al centro; el de prueba no cuenta', async () => {
    const { m } = await escenario({ conOperaciones: false });
    await m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'Zona Otra', 'VE', 'USD', 'America/Caracas', 9, -70, 20, 1)",
    )
      .bind(OTRA)
      .run();
    await comercioPorAprobar(m, OTRA);
    const prueba = await comercioPorAprobar(m, OTRA, 'Comercio de prueba');
    await m.DB.prepare(
      'UPDATE usuarios SET es_prueba = 1 WHERE id = (SELECT dueno_id FROM restaurantes WHERE id = ?)',
    )
      .bind(prueba)
      .run();
    const c = await avisosParaCentral(m.DB);
    expect(c.escalados.filter((e) => e.tipo === 'comercio_por_aprobar')).toMatchObject([
      { zonaId: OTRA, cuantos: 1, motivo: 'sin_gerente_local' },
    ]);
  });

  it('cada gerente solo ve y toca su zona', async () => {
    const { m, op } = await escenario();
    await m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'Zona Otra', 'VE', 'USD', 'America/Caracas', 9, -70, 20, 1)",
    )
      .bind(OTRA)
      .run();
    await conductorReal(m, OTRA);
    const t = await m.como(op, 'GET', 'zone-tasks');
    expect(t.datos.zona.id).toBe(EL_VIGIA.id);
    expect(JSON.stringify(t.datos)).not.toContain(OTRA);
    await m.como(op, 'POST', 'zone-tasks/panic-contact', { acepto: true });
    expect((await telefonoZona(m, OTRA))?.t ?? '').toBe('');
  });

  it('un gerente de operaciones o de zona no puede abrir las rutas del superadmin', async () => {
    const { m, op } = await escenario();
    const r = await m.e.m.llamar('GET', '/datos/admin/avisos-zona', undefined, undefined, {
      cookie: op,
    });
    expect([401, 403]).toContain(r.estado);
  });
});

it('seguimiento de registro: solo el responsable, vence y se reactiva por actividad', async () => {
  const { m, a, op } = await escenario();
  const id = await conductorReal(m, EL_VIGIA.id, { verificado: false });
  await m.DB.prepare('UPDATE gerentes_operaciones SET puede_kyc=1').run();
  const ruta = 'zone-tasks/follow-up';
  const pedir = (cookie: string, dias: number) =>
    m.como(cookie, 'POST', ruta, { id, dias, motivo: 'sin_respuesta' });
  expect((await pedir(a.cookie, 1)).estado).toBe(403);
  expect((await pedir(op, 2)).estado).toBe(400);
  const aplazado = await pedir(op, 1);
  expect(aplazado.estado).toBe(200);
  // La tarea aplazada sigue disponible al cruzar el límite de dos semanas.
  await m.DB.prepare("UPDATE usuarios SET creado_en=datetime('now','-15 days') WHERE id=?")
    .bind(id)
    .run();
  expect(JSON.stringify(aplazado.datos.tareas)).not.toContain(id);
  await m.DB.prepare(
    "UPDATE agente_acciones SET creado_en=datetime('now','-2 days') WHERE objeto=?",
  )
    .bind(id)
    .run();
  expect(JSON.stringify((await m.como(op, 'GET', 'zone-tasks')).datos.tareas)).toContain(id);
  expect((await pedir(op, 0)).estado).toBe(200);
  await m.DB.prepare(
    "UPDATE repartidores SET ubicacion_en=datetime('now','+1 minute') WHERE usuario_id=?",
  )
    .bind(id)
    .run();
  expect(JSON.stringify((await m.como(op, 'GET', 'zone-tasks')).datos.tareas)).toContain(id);
});
it('el resumen incluye al conductor 201 y distingue camión, moto y señal vencida', async () => {
  const { resumirFlota } = await import('./flotaZona');
  const filas = Array.from({ length: 201 }, (_, i) => ({
    tipo: i ? 'moto' : 'carro',
    carroceria: i ? '' : 'camion_350',
    conectado: 1,
    ubicacion_en: i === 200 ? '2020-01-01 00:00:00' : '2026-12-23 10:00:00',
    ocupado: i === 0 ? 1 : 0,
  }));
  const r = resumirFlota(filas, Date.parse('2026-12-23T10:01:00Z'));
  expect(r.camion).toEqual([1, 1, 1]);
  expect(r.moto).toEqual([200, 199, 0]);
});
it('una van y una pickup de carga no se suman a los camiones', async () => {
  const { resumirFlota } = await import('./flotaZona');
  const r = resumirFlota(
    ['van', 'pickup_doble', 'camion_cerrado', 'camioneta'].map((carroceria) => ({
      tipo: 'carro',
      carroceria,
      conectado: 0,
      ubicacion_en: null,
      ocupado: 0,
    })),
  );
  expect(r.camion).toEqual([1, 0, 0]);
  expect(r.pickup_doble).toEqual([1, 0, 0]);
  expect(r.van).toEqual([1, 0, 0]);
  expect(r.camioneta).toEqual([1, 0, 0]);
});

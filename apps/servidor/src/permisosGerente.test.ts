import { describe, expect, it } from 'vitest';
import {
  PERMISOS_GERENTE,
  PERMISO_KYC,
  PERMISO_REGISTROS,
  PERMISO_REGISTROS_CONTACTO,
} from '@tumbite/compartido';
import { PIN_PRUEBA, type Mundo, mundo } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';
import { desfaseMinutos } from './registrosCiudad';

/**
 * C-PALANCAS-GERENTE (12 dic 2026, Richard por Gerencia: «que nazca cerrado y que con el toggle yo
 * pueda poner qué ve y qué no ve cualquier gerente») — todos los países. Todo permiso nace cerrado;
 * solo el superadministrador lo mueve, con bitácora; el servidor rechaza la ruta sin él; con él, el
 * gerente ve SOLO su ciudad aunque manipule la petición; y la verificación de conductores (KYC) no
 * cambia de valor ni de comportamiento.
 */
const VALENCIA = 'VE-CAR-VALENCIA';
const OP_TEL = '0414-9990022';
const PIN_OP = '3691';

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
/** Una cuenta real registrada hace `dias` días (hora de Caracas), en esa ciudad. */
async function persona(
  m: Mundo,
  rol: 'cliente' | 'repartidor' | 'restaurante',
  zona: string,
  dias: number,
  extra: { celular?: boolean; aprobado?: boolean; prueba?: boolean } = {},
) {
  n++;
  const id = `persona-${n}`;
  // Mediodía en Caracas de hace `dias` días, en la hora del servidor (UTC).
  const local = Date.now() + desfaseMinutos('America/Caracas') * 60_000 - dias * 86_400_000;
  const dia = new Date(local).toISOString().slice(0, 10);
  const creado =
    dias === 0 ? new Date().toISOString().slice(0, 19).replace('T', ' ') : `${dia} 16:00:00`;
  await m.DB.prepare(
    `INSERT INTO usuarios (id, correo, nombre, telefono, rol, zona_id, clave_hash, es_prueba, creado_en, telefono_verificado_en)
     VALUES (?, ?, ?, ?, ?, ?, 'x', ?, ?, ?)`,
  )
    .bind(
      id,
      `${id}@ejemplo.com`,
      `Persona De Ejemplo ${n}`,
      `+58414000${String(1000 + n)}`,
      rol,
      rol === 'cliente' ? zona : null,
      extra.prueba ? 1 : 0,
      creado,
      extra.celular ? creado : null,
    )
    .run();
  if (rol === 'repartidor') {
    await m.DB.prepare('INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?)')
      .bind(id, zona)
      .run();
    if (extra.aprobado)
      await m.DB.prepare("INSERT INTO kyc (usuario_id, estado) VALUES (?, 'aprobado')")
        .bind(id)
        .run();
  }
  if (rol === 'restaurante')
    await m.DB.prepare(
      'INSERT INTO restaurantes (id, dueno_id, nombre, zona_id) VALUES (?, ?, ?, ?)',
    )
      .bind(`tienda-${id}`, id, 'Comercio De Ejemplo', zona)
      .run();
  return id;
}

const poner = (m: Mundo, cuerpo: Record<string, unknown>) =>
  m.admin('PUT', 'permisos-gerentes', cuerpo);
const encender = async (m: Mundo, id: string, permiso = PERMISO_REGISTROS, tipo = 'gerente') => {
  const r = await poner(m, { tipo, id, permiso, activo: true });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
};

async function conOperador() {
  const e = await escenario();
  const { m, a } = e;
  const lista = await m.como(a.cookie, 'GET', 'operations');
  const ag = await m.como(a.cookie, 'POST', 'operations', {
    nombre: 'Operaciones De Ejemplo',
    telefono: OP_TEL,
    zonaId: lista.datos.ciudades[0].id,
    parteBp: 1_000,
    pin: PIN_PRUEBA,
  });
  expect(ag.estado, JSON.stringify(ag.datos)).toBe(201);
  const r = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono: OP_TEL });
  const v = await m.e.m.llamar(
    'POST',
    '/datos/agent/verify',
    { codigo: r.datos.codigoPrueba },
    undefined,
    { cookie: m.galleta(r.res) },
  );
  expect(v.estado, JSON.stringify(v.datos)).toBe(200);
  const op = m.galleta(v.res);
  expect((await m.como(op, 'POST', 'pin', { pin: PIN_OP })).estado).toBe(200);
  return { ...e, op, opId: ag.datos.id as string };
}

describe('C-PALANCAS-GERENTE: el catálogo', () => {
  it('cada permiso tiene clave única, nombre y descripción en español e inglés, y a quién aplica', () => {
    const claves = PERMISOS_GERENTE.map((p) => p.clave);
    expect(new Set(claves).size).toBe(claves.length);
    for (const p of PERMISOS_GERENTE) {
      expect(p.nombre.es.length, p.clave).toBeGreaterThan(5);
      expect(p.nombre.en.length, p.clave).toBeGreaterThan(5);
      expect(p.descripcion.es.length, p.clave).toBeGreaterThan(20);
      expect(p.descripcion.en.length, p.clave).toBeGreaterThan(20);
      expect(p.papeles.length, p.clave).toBeGreaterThan(0);
      if (p.requiere) expect(claves).toContain(p.requiere);
    }
  });

  it('un permiso declarado sin pantalla no se puede encender: sigue cerrado para todos', async () => {
    const { m, a } = await escenario();
    const pendientes = PERMISOS_GERENTE.filter((p) => !p.construido);
    expect(pendientes.length).toBeGreaterThan(0);
    for (const p of pendientes) {
      const r = await poner(m, { tipo: 'gerente', id: a.id, permiso: p.clave, activo: true });
      expect(r.estado, p.clave).toBe(409);
    }
    expect(
      (await poner(m, { tipo: 'gerente', id: a.id, permiso: 'no.existe', activo: true })).estado,
    ).toBe(404);
    const filas = await m.DB.prepare('SELECT COUNT(*) AS n FROM permisos_gerente').first<{
      n: number;
    }>();
    expect(filas?.n).toBe(0);
    // Y el panel del superadministrador solo ofrece los que ya tienen pantalla.
    const lista = await m.admin('GET', 'permisos-gerentes');
    expect((lista.datos.permisos as { clave: string }[]).map((p) => p.clave)).toEqual(
      PERMISOS_GERENTE.filter((p) => p.construido).map((p) => p.clave),
    );
  });
});

describe('C-PALANCAS-GERENTE: nace cerrado y solo lo mueve el superadministrador', () => {
  it('el Gerente de Zona nace SIN el permiso: su panel lo sabe y el servidor rechaza la ruta con 403', async () => {
    const { m, a } = await escenario();
    await persona(m, 'cliente', EL_VIGIA.id, 0);
    const yo = await m.como(a.cookie, 'GET', 'me');
    expect(yo.datos.agente.permisos[PERMISO_REGISTROS]).toBe(false);
    expect(yo.datos.agente.permisos[PERMISO_REGISTROS_CONTACTO]).toBe(false);
    const r = await m.como(a.cookie, 'GET', 'signups');
    expect(r.estado).toBe(403);
    expect(r.datos.codigo).toBe('sin_permiso_gerente');
    expect(r.datos.error).toMatch(
      /no tiene permiso para ver esta sección|permission to see this section/,
    );
    expect(r.datos.totales).toBeUndefined();
  });

  it('el gerente de operaciones nace sin él aunque su Gerente lo tenga; cada quien con el suyo', async () => {
    const { m, a, op, opId } = await conOperador();
    await encender(m, a.id);
    expect((await m.como(a.cookie, 'GET', 'signups')).estado).toBe(200);
    expect((await m.como(op, 'GET', 'me')).datos.agente.permisos[PERMISO_REGISTROS]).toBe(false);
    expect((await m.como(op, 'GET', 'signups')).estado).toBe(403);
    await encender(m, opId, PERMISO_REGISTROS, 'operaciones');
    expect((await m.como(op, 'GET', 'me')).datos.agente.permisos[PERMISO_REGISTROS]).toBe(true);
    expect((await m.como(op, 'GET', 'signups')).estado).toBe(200);
    // Y al revés: apagar al Gerente no apaga al de operaciones.
    await poner(m, { tipo: 'gerente', id: a.id, permiso: PERMISO_REGISTROS, activo: false });
    expect((await m.como(a.cookie, 'GET', 'signups')).estado).toBe(403);
    expect((await m.como(op, 'GET', 'signups')).estado).toBe(200);
  });

  it('el gerente no se lo enciende a sí mismo ni ve la lista: las rutas son del superadministrador', async () => {
    const { m, a } = await escenario();
    for (const [metodo, ruta, cuerpo] of [
      [
        'PUT',
        'permisos-gerentes',
        { tipo: 'gerente', id: a.id, permiso: PERMISO_REGISTROS, activo: true },
      ],
      [
        'PUT',
        'permisos-gerentes/todos',
        { permiso: PERMISO_REGISTROS, activo: true, papel: 'gerente' },
      ],
      ['GET', 'permisos-gerentes', undefined],
    ] as const) {
      const r = await m.e.m.llamar(metodo, `/datos/admin/${ruta}`, cuerpo, undefined, {
        cookie: a.cookie,
      });
      expect(r.estado, ruta).toBe(401);
    }
    // Tampoco un cliente cualquiera con su sesión.
    const cliente = await m.e.m.llamar(
      'PUT',
      '/datos/admin/permisos-gerentes',
      { tipo: 'gerente', id: a.id, permiso: PERMISO_REGISTROS, activo: true },
      m.e.cliente.token,
    );
    expect(cliente.estado).toBe(403);
    expect((await m.como(a.cookie, 'GET', 'signups')).estado).toBe(403);
  });

  it('cada cambio queda en la bitácora: quién, a quién, qué, antes y después', async () => {
    const { m, a } = await escenario();
    await encender(m, a.id);
    await poner(m, { tipo: 'gerente', id: a.id, permiso: PERMISO_REGISTROS, activo: false });
    const { results } = await m.DB.prepare(
      "SELECT actor_id, objeto, antes_json, despues_json, creado_en FROM auditoria_admin WHERE accion = 'gerente.permiso' ORDER BY id",
    ).all<{
      actor_id: string;
      objeto: string;
      antes_json: string;
      despues_json: string;
      creado_en: string;
    }>();
    expect(results).toHaveLength(2);
    expect(results[0]?.actor_id).toBe(m.e.admin.id);
    expect(results[0]?.objeto).toBe(`agente:${a.id}`);
    expect(results[0]?.creado_en).toBeTruthy();
    expect(JSON.parse(results[0]!.antes_json)).toMatchObject({
      permiso: PERMISO_REGISTROS,
      activo: false,
    });
    expect(JSON.parse(results[0]!.despues_json)).toMatchObject({
      permiso: PERMISO_REGISTROS,
      activo: true,
      tipo: 'gerente',
      persona: a.id,
      nombre: 'Gerente De Ejemplo',
    });
    expect(JSON.parse(results[1]!.antes_json)).toMatchObject({ activo: true });
    expect(JSON.parse(results[1]!.despues_json)).toMatchObject({ activo: false });
    const fila = await m.DB.prepare(
      'SELECT activo, cambiado_por FROM permisos_gerente WHERE sujeto_id = ? AND permiso = ?',
    )
      .bind(a.id, PERMISO_REGISTROS)
      .first<{ activo: number; cambiado_por: string }>();
    expect(fila).toEqual({ activo: 0, cambiado_por: m.e.admin.id });
  });
});

describe('C-PALANCAS-GERENTE: «Ver registros de su ciudad»', () => {
  async function conGente() {
    const e = await escenario();
    const { m, a } = e;
    // El Vigía (su ciudad).
    await persona(m, 'cliente', EL_VIGIA.id, 0, { celular: true });
    await persona(m, 'cliente', EL_VIGIA.id, 0);
    await persona(m, 'cliente', EL_VIGIA.id, 1, { celular: true });
    await persona(m, 'cliente', EL_VIGIA.id, 5);
    await persona(m, 'cliente', EL_VIGIA.id, 20);
    await persona(m, 'cliente', EL_VIGIA.id, 90);
    await persona(m, 'repartidor', EL_VIGIA.id, 0, { aprobado: true, celular: true });
    await persona(m, 'repartidor', EL_VIGIA.id, 1);
    await persona(m, 'restaurante', EL_VIGIA.id, 3);
    // Una cuenta de prueba del equipo: no cuenta.
    await persona(m, 'cliente', EL_VIGIA.id, 0, { prueba: true });
    // Valencia (otra ciudad): nunca debe verla.
    await persona(m, 'cliente', VALENCIA, 0);
    await persona(m, 'cliente', VALENCIA, 0);
    await persona(m, 'repartidor', VALENCIA, 0, { aprobado: true });
    await persona(m, 'restaurante', VALENCIA, 0);
    await encender(m, a.id);
    // Las cuentas que el propio escenario creó en El Vigía antes de medir.
    return e;
  }

  it('con el permiso ve hoy, ayer, siete y treinta días, el total, el celular confirmado y los aprobados', async () => {
    const { m, a } = await conGente();
    const r = await m.como(a.cookie, 'GET', 'signups');
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const propios = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM usuarios WHERE id LIKE 'persona-%' AND es_prueba = 0 AND rol = 'cliente' AND zona_id = ?",
    )
      .bind(EL_VIGIA.id)
      .first<{ n: number }>();
    expect(propios?.n).toBe(6);
    const t = r.datos.totales;
    // Los clientes del escenario (el Gerente mismo es una cuenta de cliente) pueden sumar al total
    // de su ciudad: se compara contra la base, con la misma regla.
    const base = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM usuarios WHERE es_prueba = 0 AND rol = 'cliente' AND zona_id = ?",
    )
      .bind(EL_VIGIA.id)
      .first<{ n: number }>();
    expect(t.clientes.total).toBe(base?.n);
    const extra = Number(base?.n) - 6;
    expect(t.clientes.hoy).toBe(2 + extra);
    expect(t.clientes.ayer).toBe(1);
    expect(t.clientes.dias7).toBe(4 + extra);
    expect(t.clientes.dias30).toBe(5 + extra);
    expect(t.clientes.celular).toBeGreaterThanOrEqual(2);
    expect(t.conductores).toMatchObject({
      hoy: 1,
      ayer: 1,
      dias7: 2,
      dias30: 2,
      total: 2,
      aprobados: 1,
      celular: 1,
    });
    expect(t.comercios).toMatchObject({ hoy: 0, ayer: 0, dias7: 1, dias30: 1, total: 1 });
    // La curva: treinta días seguidos, el último es hoy.
    expect(r.datos.porDia).toHaveLength(30);
    expect(r.datos.porDia[29]).toMatchObject({
      dia: r.datos.hoy,
      clientes: 2 + extra,
      conductores: 1,
    });
    expect(r.datos.porDia[28]).toMatchObject({ clientes: 1, conductores: 1, comercios: 0 });
    expect(r.datos.porDia[26].comercios).toBe(1);
    expect(r.datos.zonas).toEqual([{ id: EL_VIGIA.id, nombre: expect.any(String) }]);
  });

  it('ve SOLO su ciudad: ni con un parámetro, ni con la cabecera de zona, ni con un cuerpo entra otra', async () => {
    const { m, a } = await conGente();
    const limpio = await m.como(a.cookie, 'GET', 'signups');
    const total = (d: { totales: Record<string, { total: number }> }) =>
      d.totales.clientes!.total + d.totales.conductores!.total + d.totales.comercios!.total;
    for (const ruta of [
      `signups?zona=${VALENCIA}`,
      `signups?zonaId=${VALENCIA}&alcance=pais`,
      `signups?zonas=${VALENCIA}&pais=VE&scope=country`,
    ]) {
      const r = await m.como(a.cookie, 'GET', ruta);
      expect(r.estado, ruta).toBe(200);
      expect(total(r.datos), ruta).toBe(total(limpio.datos));
      expect(r.datos.zonas, ruta).toEqual(limpio.datos.zonas);
      expect(r.datos.alcance, ruta).toBe('zonas');
      expect(JSON.stringify(r.datos), ruta).not.toContain('Valencia');
    }
    // La cabecera con una zona que no es suya: el panel entero la rechaza.
    const ajena = await m.e.m.llamar('GET', '/datos/agent/signups', undefined, undefined, {
      cookie: a.cookie,
      'x-divoox-zona': VALENCIA,
    });
    expect(ajena.estado).toBe(403);
    // Ninguna persona de Valencia en la lista.
    const nombresValencia = await m.DB.prepare(
      `SELECT u.nombre FROM usuarios u WHERE u.zona_id = ?1
          OR EXISTS (SELECT 1 FROM repartidores r WHERE r.usuario_id = u.id AND r.zona_id = ?1)
          OR EXISTS (SELECT 1 FROM restaurantes t WHERE t.dueno_id = u.id AND t.zona_id = ?1)`,
    )
      .bind(VALENCIA)
      .all<{ nombre: string }>();
    expect(nombresValencia.results).toHaveLength(4);
    const vistos = new Set((limpio.datos.recientes as { nombre: string }[]).map((x) => x.nombre));
    for (const p of nombresValencia.results) expect(vistos.has(p.nombre)).toBe(false);
    for (const x of limpio.datos.recientes as { ciudad: string }[])
      expect(x.ciudad).not.toBe('Valencia');
  });

  it('la lista trae nombre, papel, ciudad y fecha; el celular y el correo SOLO con su permiso aparte', async () => {
    const { m, a } = await conGente();
    const sin = await m.como(a.cookie, 'GET', 'signups');
    expect(sin.datos.conContacto).toBe(false);
    expect(sin.datos.recientes.length).toBeGreaterThan(5);
    for (const x of sin.datos.recientes as Record<string, unknown>[]) {
      expect(Object.keys(x).sort()).toEqual([
        'celularConfirmado',
        'ciudad',
        'cuando',
        'nombre',
        'papel',
      ]);
    }
    expect(JSON.stringify(sin.datos)).not.toMatch(/@ejemplo\.com|\+58414000/);
    await encender(m, a.id, PERMISO_REGISTROS_CONTACTO);
    const con = await m.como(a.cookie, 'GET', 'signups');
    expect(con.datos.conContacto).toBe(true);
    const una = (
      con.datos.recientes as { nombre: string; telefono: string; correo: string }[]
    ).find((x) => x.nombre.startsWith('Persona De Ejemplo'));
    expect(una?.telefono).toMatch(/^\+58414000/);
    expect(una?.correo).toMatch(/@ejemplo\.com$/);
    // El de contacto solo, sin el de registros, no abre nada.
    await poner(m, { tipo: 'gerente', id: a.id, permiso: PERMISO_REGISTROS, activo: false });
    expect(
      (await m.como(a.cookie, 'GET', 'me')).datos.agente.permisos[PERMISO_REGISTROS_CONTACTO],
    ).toBe(false);
    expect((await m.como(a.cookie, 'GET', 'signups')).estado).toBe(403);
  });

  it('mirar no escribe: ni permisos, ni bitácora, ni nada en las cuentas', async () => {
    const { m, a } = await conGente();
    const contar = async () =>
      await m.DB.prepare(
        `SELECT (SELECT COUNT(*) FROM permisos_gerente) AS p, (SELECT COUNT(*) FROM auditoria_admin) AS b,
                  (SELECT COUNT(*) FROM usuarios) AS u, (SELECT COUNT(*) FROM agente_acciones) AS x`,
      ).first();
    const antes = await contar();
    for (let i = 0; i < 3; i++) expect((await m.como(a.cookie, 'GET', 'signups')).estado).toBe(200);
    expect(await contar()).toEqual(antes);
  });

  it('con dos ciudades ve las dos, con su desglose; con alcance «país», todo su país y nunca otro', async () => {
    const { m, a } = await conGente();
    // Mismo Gerente, además con cargo en Valencia.
    await m.DB.prepare(
      "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, inicio_en) VALUES ('gz-2', ?, ?, 'equipo-x', datetime('now'))",
    )
      .bind(a.usuarioId, VALENCIA)
      .run();
    const dos = await m.como(a.cookie, 'GET', 'signups');
    expect((dos.datos.zonas as { id: string }[]).map((z) => z.id).sort()).toEqual(
      [VALENCIA, EL_VIGIA.id].sort(),
    );
    const valencia = (
      dos.datos.porCiudad as {
        zonaId: string;
        clientes: { hoy: number };
        comercios: { total: number };
      }[]
    ).find((c) => c.zonaId === VALENCIA);
    expect(valencia?.clientes.hoy).toBe(2);
    expect(valencia?.comercios.total).toBe(1);
    await m.DB.prepare("DELETE FROM gerentes_zona WHERE id = 'gz-2'").run();
    // Alcance país: lo decide el superadministrador, no la petición.
    await persona(m, 'cliente', 'US-FL-MIAMI', 0);
    const r = await poner(m, {
      tipo: 'gerente',
      id: a.id,
      permiso: PERMISO_REGISTROS,
      activo: true,
      alcance: 'pais',
    });
    expect(r.datos.alcance).toBe('pais');
    const pais = await m.como(a.cookie, 'GET', 'signups');
    expect(pais.datos.alcance).toBe('pais');
    const ids = (pais.datos.zonas as { id: string }[]).map((z) => z.id);
    expect(ids).toContain(VALENCIA);
    expect(ids).toContain(EL_VIGIA.id);
    expect(ids).not.toContain('US-FL-MIAMI');
    expect(ids.every((id) => id.startsWith('VE-'))).toBe(true);
  });
});

describe('C-PALANCAS-GERENTE: la pantalla del superadministrador', () => {
  it('lista a los gerentes por ciudad y papel con cada palanca, y enciende para toda una ciudad o un papel', async () => {
    const { m, a, opId } = await conOperador();
    const otro = await m.agente('Gerente De Valencia', VALENCIA, false);
    const lista = await m.admin('GET', 'permisos-gerentes');
    expect(lista.estado).toBe(200);
    const ciudades = lista.datos.ciudades as {
      zonaId: string;
      personas: {
        tipo: string;
        id: string;
        permisos: Record<string, boolean>;
        gerente: string | null;
      }[];
    }[];
    const vigia = ciudades.find((c) => c.zonaId === EL_VIGIA.id)!;
    expect(vigia.personas.map((p) => `${p.tipo}:${p.id}`).sort()).toEqual(
      [`gerente:${a.id}`, `operaciones:${opId}`].sort(),
    );
    expect(vigia.personas.find((p) => p.id === opId)?.gerente).toBe('Gerente De Ejemplo');
    for (const p of ciudades.flatMap((c) => c.personas)) {
      expect(p.permisos[PERMISO_REGISTROS]).toBe(false);
      expect(p.permisos[PERMISO_REGISTROS_CONTACTO]).toBe(false);
    }
    // Toda una ciudad.
    const ciudad = await m.admin('PUT', 'permisos-gerentes/todos', {
      permiso: PERMISO_REGISTROS,
      activo: true,
      zonaId: EL_VIGIA.id,
    });
    expect(ciudad.datos).toEqual({ cambiados: 2, personas: 2 });
    const tras = (await m.admin('GET', 'permisos-gerentes')).datos.ciudades as typeof ciudades;
    const de = (id: string) => tras.flatMap((c) => c.personas).find((p) => p.id === id)!;
    expect(de(a.id).permisos[PERMISO_REGISTROS]).toBe(true);
    expect(de(opId).permisos[PERMISO_REGISTROS]).toBe(true);
    expect(de(otro.id).permisos[PERMISO_REGISTROS]).toBe(false);
    // Todo un papel: apaga a los Gerentes de Zona y no toca al de operaciones.
    const papel = await m.admin('PUT', 'permisos-gerentes/todos', {
      permiso: PERMISO_REGISTROS,
      activo: false,
      papel: 'gerente',
    });
    expect(papel.datos.cambiados).toBe(1);
    const fin = (await m.admin('GET', 'permisos-gerentes')).datos.ciudades as typeof ciudades;
    const de2 = (id: string) => fin.flatMap((c) => c.personas).find((p) => p.id === id)!;
    expect(de2(a.id).permisos[PERMISO_REGISTROS]).toBe(false);
    expect(de2(opId).permisos[PERMISO_REGISTROS]).toBe(true);
    // Cada persona tocada tiene su propia fila en la bitácora.
    const b = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'gerente.permiso'",
    ).first<{ n: number }>();
    expect(b?.n).toBe(3);
    // Sin ciudad ni papel no hay «todos».
    expect(
      (
        await m.admin('PUT', 'permisos-gerentes/todos', {
          permiso: PERMISO_REGISTROS,
          activo: true,
        })
      ).estado,
    ).toBe(422);
  });
});

describe('C-PALANCAS-GERENTE: la verificación de conductores (KYC) no cambia', () => {
  const foto = (m: Mundo) =>
    Promise.all([
      m.DB.prepare('SELECT id, puede_kyc FROM agentes ORDER BY id').all(),
      m.DB.prepare('SELECT id, puede_kyc FROM gerentes_operaciones ORDER BY id').all(),
    ]).then(([a, o]) => JSON.stringify([a.results, o.results]));

  it('nadie gana ni pierde KYC: los valores de fábrica siguen y mover otros permisos no los toca', async () => {
    const { m, a, opId } = await conOperador();
    const antes = await foto(m);
    // De fábrica: el Gerente de Zona encendido, el de operaciones apagado.
    expect(JSON.parse(antes)).toEqual([[{ id: a.id, puede_kyc: 1 }], [{ id: opId, puede_kyc: 0 }]]);
    // La pantalla nueva muestra exactamente esos valores.
    const personas = (
      (await m.admin('GET', 'permisos-gerentes')).datos.ciudades as {
        personas: { id: string; permisos: Record<string, boolean> }[];
      }[]
    ).flatMap((c) => c.personas);
    expect(personas.find((p) => p.id === a.id)?.permisos[PERMISO_KYC]).toBe(true);
    expect(personas.find((p) => p.id === opId)?.permisos[PERMISO_KYC]).toBe(false);
    // Mover los permisos nuevos, uno por uno y en bloque, no toca el KYC de nadie.
    await encender(m, a.id);
    await encender(m, a.id, PERMISO_REGISTROS_CONTACTO);
    await m.admin('PUT', 'permisos-gerentes/todos', {
      permiso: PERMISO_REGISTROS,
      activo: true,
      papel: 'operaciones',
    });
    await m.admin('PUT', 'permisos-gerentes/todos', {
      permiso: PERMISO_REGISTROS,
      activo: false,
      zonaId: EL_VIGIA.id,
    });
    expect(await foto(m)).toBe(antes);
    // El KYC no se guarda en la tabla nueva.
    const enTabla = await m.DB.prepare(
      'SELECT COUNT(*) AS n FROM permisos_gerente WHERE permiso = ?',
    )
      .bind(PERMISO_KYC)
      .first<{ n: number }>();
    expect(enTabla?.n).toBe(0);
  });

  it('desde la pantalla nueva el KYC se mueve por su pieza de siempre: mismas columnas, misma bitácora, mismo rechazo', async () => {
    const { m, a, op, opId } = await conOperador();
    const c = await m.conductor('Conductor De Ejemplo');
    const r = await poner(m, { tipo: 'gerente', id: a.id, permiso: PERMISO_KYC, activo: false });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect((await m.como(a.cookie, 'GET', 'me')).datos.agente.puedeKyc).toBe(false);
    const ver = await m.como(a.cookie, 'GET', `drivers/${c.id}/verification`);
    expect(ver.estado).toBe(403);
    expect(ver.datos.codigo).toBe('sin_permiso_kyc');
    await poner(m, { tipo: 'operaciones', id: opId, permiso: PERMISO_KYC, activo: true });
    expect((await m.como(op, 'GET', 'me')).datos.agente.puedeKyc).toBe(true);
    const acciones = await m.DB.prepare(
      "SELECT accion FROM auditoria_admin WHERE accion LIKE 'agente.%kyc' ORDER BY id",
    ).all<{ accion: string }>();
    expect(acciones.results.map((x) => x.accion)).toEqual(['agente.kyc', 'agente.operaciones.kyc']);
    // Y las rutas de siempre siguen funcionando igual.
    expect((await m.admin('PUT', `agentes/${a.id}/kyc`, { puede: true })).estado).toBe(200);
    expect((await m.como(a.cookie, 'GET', 'me')).datos.agente.puedeKyc).toBe(true);
  });
});
it('monitoreo por separado y revocable, sin teléfonos ni GPS viejo o de otra zona', async () => {
  const { m, op, opId } = await conOperador();
  const leer = (vista: string) => m.como(op, 'GET', 'city-monitor?vista=' + vista);
  expect((await leer('mapa')).estado).toBe(403);
  await encender(m, opId, 'viajes.activos', 'operaciones');
  expect((await leer('viajes')).datos).toMatchObject({ total: 0, curso: 0 });
  expect((await leer('mapa')).estado).toBe(403);
  await encender(m, opId, 'flota.mapa', 'operaciones');
  for (const [zona, edad] of [
    [EL_VIGIA.id, 10],
    [VALENCIA, 10],
    [EL_VIGIA.id, 100],
  ] as const) {
    const id = await persona(m, 'repartidor', zona, 0);
    await m.DB.prepare(
      "UPDATE repartidores SET conectado=1, lat=8.12345,lng=-71.12345,ubicacion_en=datetime('now',?) WHERE usuario_id=?",
    )
      .bind('-' + edad + ' seconds', id)
      .run();
  }
  expect((await leer('mapa')).datos).toEqual({
    zona: EL_VIGIA.id,
    puntos: [{ lat: 8.123, lng: -71.123 }],
    limitado: false,
  });
  await poner(m, { tipo: 'operaciones', id: opId, permiso: 'flota.mapa', activo: false });
  expect((await leer('mapa')).estado).toBe(403);
});

import { afterEach, beforeEach, expect, it } from 'vitest';
import { autorizarTodoEnPruebasAutomaticas, cambiarAutorizado } from '../destinosDePruebas';
import { usarTransporteAvisos } from '../notificaciones';
import { mundo } from '../pruebas/ayuda';
import { olvidarCatalogos } from '../rutas/servicios';
// @ts-expect-error -- guion en JavaScript, sin tipos
import { CIUDAD, demoCamiones } from '../../../../scripts/staging/camionesDemo.mjs';

/** El guion que monta Camiones en el sitio de pruebas (Venezuela), contra el servidor de verdad en memoria. */
/** Los avisos no salen a internet: se anota a qué aparato iban. */
let sono: string[] = [];
beforeEach(() => {
  sono = [];
  usarTransporteAvisos(async (_url: unknown, init?: { body?: unknown }) => {
    const van = [JSON.parse(String(init?.body))].flat() as Array<{ to: string }>;
    sono.push(...van.map((v) => v.to));
    return Response.json({ data: van.map(() => ({ status: 'ok', id: 'x' })) });
  });
});
afterEach(() => usarTransporteAvisos(null));

const q = (v: unknown) => (v == null ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
async function sitio(extra: Record<string, unknown> = {}) {
  olvidarCatalogos();
  const m = mundo(extra, { host: 'staging.tumbite.com' });
  const equipo = await m.cuenta('admin', 'Soporte Divoox');
  await m.DB.prepare(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, ?, 'VE', 'USD', 'America/Caracas', ?, ?, 15, 1)`,
  )
    .bind(CIUDAD.id, CIUDAD.nombre, CIUDAD.lat, CIUDAD.lng)
    .run();
  let archivo: string | null = null;
  const dicho: string[] = [];
  const correoEquipo = (
    await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(equipo.id)
      .first<{ correo: string }>()
  )?.correo;
  // Corta el guion en la llamada número `corte` que cambia algo (la llamada SÍ llegó al sitio).
  const estado = { corte: Infinity, cambios: 0, sinFilas: false, cortada: false };
  const contar = () => {
    if (++estado.cambios >= estado.corte) throw new Error('se cortó');
  };
  const demo = demoCamiones({
    pedir: async (metodo: string, ruta: string, cuerpo: unknown, token?: string) => {
      const r = await m.llamar(metodo, ruta, cuerpo, token);
      if (r.estado >= 300) throw new Error(`${metodo} ${ruta}: ${r.estado} ${r.datos.error}`);
      if (metodo !== 'GET') contar();
      return r.datos;
    },
    sql: async (consulta: string) => {
      const lee = /^\s*SELECT/i.test(consulta);
      const { results } = await m.DB.prepare(consulta).all();
      if (!lee) contar();
      // Una lista que llega cortada: se pierde la última fila, pero cada una dice cuántas eran.
      if (estado.cortada && results[0] && 'total' in results[0]) return results.slice(0, -1);
      return lee && estado.sinFilas ? [] : results;
    },
    ...{
      q,
      correoEquipo,
      equipo: equipo.token,
      url: 'staging',
      decir: (t: string) => dicho.push(t),
    },
    salud: async () => (await m.llamar('GET', '/datos/salud')).datos,
    leer: () => (archivo ? JSON.parse(archivo) : null),
    guardar: (d: unknown) => (archivo = JSON.stringify(d)),
  });
  const uno = async (s: string) => (await m.DB.prepare(s).first<{ n: number | string }>())?.n;
  return {
    ...{ m, demo, dicho, estado, uno },
    general: () => uno("SELECT estado AS n FROM servicios WHERE id = 'camiones'"),
    aLaVista: () =>
      uno(`SELECT COUNT(*) AS n FROM vehiculos v JOIN kyc k ON k.usuario_id = v.conductor_id
             LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
            WHERE v.estado = 'aprobado' AND k.estado = 'aprobado' AND COALESCE(f.visible, 1) = 1`),
    cuentas: () => uno("SELECT COUNT(*) AS n FROM usuarios WHERE correo LIKE '%@prueba.invalid'"),
    correoEquipo,
    correo: (papel: string) => JSON.parse(archivo ?? '{}')[papel]?.correo as string,
    telefono: (token: string, correo?: string) =>
      m.DB.prepare(
        'INSERT INTO dispositivos (token, usuario_id) SELECT ?, id FROM usuarios WHERE correo = ?',
      )
        .bind(token, correo)
        .run(),
    clave: () => JSON.parse(archivo ?? '{}').conductor?.clave as string,
  };
}

it('monta, publica avisando solo al conductor de ejemplo y lo deja todo apagado como estaba', async () => {
  const s = await sitio();
  const antes = await s.general();
  expect(antes).not.toBe('disponible');
  await s.demo.montar();
  expect([await s.general(), await s.aLaVista()]).toEqual(['disponible', 1]);
  // Se escribe a mano en el teléfono: corta, sin letras que se confundan, y la app en español.
  expect(s.clave()).toMatch(/^[a-hjkmnp-z2-9]{9}$/);
  expect(
    await s.uno(`SELECT idioma AS n FROM usuarios WHERE correo = ${q(s.correo('conductor'))}`),
  ).toBe('es');
  await s.telefono('xiaomi', s.correo('conductor'));
  expect(await s.demo.carga()).toBe(true);
  expect(await s.demo.desmontar()).toBe(true);
  expect([await s.general(), await s.aLaVista()]).toEqual([antes, 0]);
  expect(await s.uno("SELECT COUNT(*) AS n FROM camiones_cargas WHERE estado = 'abierta'")).toBe(0);
  // Otra vez: las mismas dos cuentas, y también se retira.
  await s.demo.montar();
  expect([await s.cuentas(), await s.aLaVista()]).toEqual([2, 1]);
  expect(await s.demo.desmontar()).toBe(true);
  expect(s.dicho.join(' ')).not.toContain(s.clave());
});

it('aunque la ciudad ya estuviera encendida, termina apagada', async () => {
  const s = await sitio();
  await s.demo.montar();
  await s.m.DB.prepare("UPDATE servicios_zona SET estado = 'disponible'").run();
  expect(await s.demo.desmontar()).toBe(true);
  expect(
    await s.uno(
      `SELECT estado AS n FROM servicios_zona WHERE servicio_id = 'camiones' AND zona_id = ${q(CIUDAD.id)}`,
    ),
  ).toBe('suspendido');
});

it('cortado en cualquier punto, se retira entero, y también se puede retomar sin repetir cuentas', async () => {
  const medida = await sitio();
  await medida.demo.montar();
  const total = medida.estado.cambios;
  expect(total).toBeGreaterThan(10);
  for (let corte = 1; corte <= total; corte++) {
    const s = await sitio();
    const antes = await s.general();
    s.estado.corte = corte;
    await expect(s.demo.montar(), `corte ${corte}`).rejects.toThrow('se cortó');
    s.estado.corte = Infinity;
    expect(await s.demo.desmontar(), `corte ${corte}: ${s.dicho.at(-1)}`).toBe(true);
    expect([await s.general(), await s.aLaVista()], `corte ${corte}`).toEqual([antes, 0]);
    await s.demo.montar();
    expect([await s.cuentas(), await s.aLaVista()], `corte ${corte}`).toEqual([2, 1]);
  }
}, 120_000);

/** Otro conductor con camión a la vista, de los que no son de nadie. */
async function otroCamion(s: Awaited<ReturnType<typeof sitio>>) {
  const o = await s.m.cuenta('repartidor', 'Otro Conductor');
  const poner = (sql: string, ...v: unknown[]) =>
    s.m.DB.prepare(sql)
      .bind(...v)
      .run();
  await poner(
    'INSERT OR IGNORE INTO repartidores (usuario_id, zona_id) VALUES (?, ?)',
    o.id,
    CIUDAD.id,
  );
  await poner('UPDATE repartidores SET zona_id = ? WHERE usuario_id = ?', CIUDAD.id, o.id);
  await poner(
    `INSERT INTO vehiculos (id, conductor_id, tipo, carroceria, marca, modelo, anio, color, placa, plazas, estado)
     VALUES ('otro', ?, 'carro', 'camion_mudanza', 'Ford', 'Cargo', 2015, 'Azul', 'ZZ00001', 2, 'aprobado')`,
    o.id,
  );
  await poner(
    `INSERT INTO kyc (usuario_id, estado, doc_tipo) VALUES (?, 'aprobado', 'identificacion')
     ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado'`,
    o.id,
  );
  return { ...o, poner };
}

it('a otro conductor de la ciudad con su teléfono abierto no le llega nada', async () => {
  const s = await sitio();
  const o = await otroCamion(s);
  await s.telefono(
    'otro',
    (await s.uno(`SELECT correo AS n FROM usuarios WHERE id = ${q(o.id)}`)) as string,
  );
  await s.demo.montar();
  await s.telefono('xiaomi', s.correo('conductor'));
  expect(await s.demo.carga()).toBe(true);
  expect(await s.uno('SELECT COUNT(DISTINCT conductor_id) AS n FROM camiones_avisos')).toBe(1);
  for (const t of [
    'camiones_avisos WHERE conductor_id',
    "avisos_enviados WHERE tipo LIKE 'camiones%' AND usuario_id",
  ])
    expect(await s.uno(`SELECT COUNT(*) AS n FROM ${t} = ${q(o.id)}`), t).toBe(0);
  expect(await s.uno("SELECT COUNT(*) AS n FROM avisos_enviados WHERE tipo LIKE 'camiones%'")).toBe(
    1,
  );
  expect(sono).toEqual(['xiaomi']);
  // Si el servidor avisara a otra cuenta, el recuento de después lo dice y para.
  await s.m.DB.prepare(
    `CREATE TRIGGER colado AFTER INSERT ON camiones_avisos WHEN NEW.conductor_id != ${q(o.id)} BEGIN
       INSERT INTO camiones_avisos (id, carga_id, cliente_id, conductor_id, zona_id, canal, conectado)
       VALUES (NEW.id || 'x', NEW.carga_id, NEW.cliente_id, ${q(o.id)}, NEW.zona_id, NEW.canal, 0); END`,
  ).run();
  await expect(s.demo.carga()).rejects.toThrow('a otra cuenta');
});

it('sin el teléfono de la prueba, con dos, o si la base no contesta, no publica', async () => {
  const s = await sitio();
  await s.demo.montar();
  await expect(s.demo.carga()).rejects.toThrow('0 aparatos');
  await s.telefono('xiaomi', s.correo('conductor'));
  s.estado.sinFilas = true;
  await expect(s.demo.carga()).rejects.toThrow('PARADA');
  s.estado.sinFilas = false;
  await s.telefono('otro', s.correo('conductor'));
  await expect(s.demo.carga()).rejects.toThrow('más de un teléfono');
  expect(await s.uno('SELECT COUNT(*) AS n FROM camiones_cargas')).toBe(0);
});

it('si al encender se abriera otra ciudad, no monta', async () => {
  const s = await sitio();
  await s.m.DB.prepare(
    `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('VE-OTRA', 'Otra', 'VE', 'USD', 'America/Caracas', 9, -70, 5, 1)`,
  ).run();
  await s.m.DB.prepare(
    `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('camiones', 'VE-OTRA', 'disponible')
     ON CONFLICT DO UPDATE SET estado = 'disponible'`,
  ).run();
  const antes = await s.general();
  await expect(s.demo.montar()).rejects.toThrow('ciudad(es) más');
  expect([await s.general(), await s.cuentas()]).toEqual([antes, 0]);
});

it('un teléfono en la cuenta del equipo no deja montar; en el cliente, no deja publicar', async () => {
  const e = await sitio();
  await e.telefono('a', e.correoEquipo);
  await expect(e.demo.montar()).rejects.toThrow('equipo');
  expect(await e.cuentas()).toBe(0);
  const s = await sitio();
  await s.demo.montar();
  await s.telefono('xiaomi', s.correo('conductor'));
  expect(await s.demo.carga()).toBe(true);
  await s.telefono('b', s.correo('cliente'));
  await expect(s.demo.carga()).rejects.toThrow('cliente');
  await s.m.DB.prepare("DELETE FROM dispositivos WHERE token = 'b'").run();
  await s.m.DB.prepare("UPDATE usuarios SET telefono = '+584120000000' WHERE correo = ?")
    .bind(s.correo('cliente'))
    .run();
  await expect(s.demo.carga()).rejects.toThrow('celular');
  expect(await s.uno('SELECT COUNT(*) AS n FROM camiones_cargas')).toBe(1);
});

it('para todos: la reciben los dos camiones y solo suena el aparato autorizado de la prueba', async () => {
  const s = await sitio();
  const o = await otroCamion(s);
  const TOKEN = (n: string) => `ExponentPushToken[${n.padEnd(12, 'x')}]`;
  const lista = (accion: 'autorizar' | 'retirar', n: string) =>
    cambiarAutorizado(
      { DB: s.m.DB, SITIO_DE_PRUEBAS: 'si' },
      { accion, tipo: 'expo', destino: TOKEN(n) },
    );
  const correoOtro = (c: string) =>
    o.poner(
      "UPDATE usuarios SET correo = ?, correo_confirmado_en = datetime('now') WHERE id = ?",
      ...[c, o.id],
    );
  await correoOtro('otro@prueba.invalid');
  await s.telefono(TOKEN('otro'), 'otro@prueba.invalid');
  await s.demo.montar();
  await s.telefono(TOKEN('xiaomi'), s.correo('conductor'));
  autorizarTodoEnPruebasAutomaticas(false);
  // Con la lista vacía, con el aparato de otro en la lista o con un correo real, no publica.
  await expect(s.demo.publica()).rejects.toThrow('y autorizado');
  await lista('autorizar', 'xiaomi');
  await lista('autorizar', 'otro');
  await expect(s.demo.publica()).rejects.toThrow('le sonaría');
  await lista('retirar', 'otro');
  // También cuenta el navegador de otro, aunque su teléfono no esté autorizado.
  const web = { tipo: 'web', destino: 'https://aviso.invalid/1' } as const;
  await o.poner(
    `INSERT INTO suscripciones_web (endpoint, usuario_id, app, p256dh, auth)
     VALUES (?, ?, 'repartidor', 'x', 'x')`,
    ...[web.destino, o.id],
  );
  const env = { DB: s.m.DB, SITIO_DE_PRUEBAS: 'si' };
  await cambiarAutorizado(env, { accion: 'autorizar', ...web });
  await expect(s.demo.publica()).rejects.toThrow('le sonaría');
  await cambiarAutorizado(env, { accion: 'retirar', ...web });
  await correoOtro('alguien@gmail.com');
  await expect(s.demo.publica()).rejects.toThrow('un correo');
  await correoOtro('otro@prueba.invalid');
  s.estado.sinFilas = true;
  await expect(s.demo.publica()).rejects.toThrow('PARADA');
  Object.assign(s.estado, { sinFilas: false, cortada: true });
  await expect(s.demo.publica()).rejects.toThrow('lista entera');
  s.estado.cortada = false;
  expect(await s.uno('SELECT COUNT(*) AS n FROM camiones_cargas')).toBe(0);
  expect(await s.demo.publica()).toBe(true);
  expect(s.dicho).toContain('avisada a 2 camión(es)');
  expect(sono).toEqual([TOKEN('xiaomi')]);
  expect(await s.demo.desmontar()).toBe(true);
});

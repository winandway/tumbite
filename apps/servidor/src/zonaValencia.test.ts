import { describe, expect, it } from 'vitest';
import type { LugarCuenta } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { cobertura } from './territorio';
import { pasarEsperasPedidas } from './esperaPedida';
import { activacionesPedidas, activarZona } from './zonaActivacion';
import { zonaRecibeConductores } from './zonaRecibeConductores';
import { type Paso, km, planActivacion, planApertura, verificacion } from './zonas/aperturaZona';
import { DATOS_VALENCIA, MODELO_VALENCIA } from './zonas/datosValencia';
import { DATOS_MARACAY, MODELO_MARACAY } from './zonas/datosMaracay';

/**
 * C-ZONA-VALENCIA y C-ZONA-SIN-PANICO-SIN-CONDUCTORES (6 dic 2026, Richard por Gerencia) — Venezuela.
 * La apertura de Valencia por guion: el plan se corre dos veces y la segunda no cambia ni una fila; el
 * polígono cubre los cinco municipios y deja fuera Guacara y Puerto Cabello; mientras la zona no tiene
 * contacto de pánico ningún conductor entra (queda en espera), los clientes sí; el paso único de
 * activación crea la cuenta del Gerente, su equipo y lo marca oficial, y desde ahí todo conductor de
 * Valencia sin código entra a su equipo.
 */
type M = ReturnType<typeof mundo>;
const Z = DATOS_VALENCIA.id;
const CELULAR_GERENTE = '+584121234567';

/** La zona modelo (Guayana) con lo que se copia, con los números de producción del 6 dic 2026. */
async function modeloGuayana(m: M) {
  // La primera petición pone al día el esquema (las columnas que se agregaron después del lanzamiento).
  await m.cuenta('admin', 'Soporte Divoox');
  const db = m.DB;
  await db
    .prepare(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, 'Puerto Ordaz y San Félix (Ciudad Guayana)', 'VE', 'USD', 'America/Caracas', 8.296, -62.711, 30, 1)`,
    )
    .bind(MODELO_VALENCIA)
    .run();
  // En producción Moto, Carro y Comida ya están implementados (Guayana los tiene disponibles).
  for (const s of ['moto', 'carro', 'comida'])
    await db
      .prepare(
        'INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES (?, 1)',
      )
      .bind(s)
      .run();
  for (const [s, estado] of [
    ['moto', 'disponible'],
    ['carro', 'disponible'],
    ['comida', 'disponible'],
    ['envios', 'proximamente'],
  ])
    await db
      .prepare(
        `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES (?, ?, ?)
         ON CONFLICT(servicio_id, zona_id) DO UPDATE SET estado = excluded.estado`,
      )
      .bind(s, MODELO_VALENCIA, estado)
      .run();
  const tarifa = (
    s: string,
    base: number,
    porKm: number,
    porMin: number,
    minimo: number,
    nsp: number,
  ) =>
    db
      .prepare(
        `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo, espera_gratis_s,
           por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento, tope_dinamico_pb, redondeo)
         VALUES (?, ?, ?, 'USD', ?, ?, ?, ?, 180, 5, 120, 50, ?, 10000, 1)`,
      )
      .bind(`modelo-${s}`, s, MODELO_VALENCIA, base, porKm, porMin, minimo, nsp)
      .run();
  await tarifa('moto', 50, 22, 3, 100, 75);
  await tarifa('carro', 150, 45, 6, 250, 150);
  await db
    .prepare(
      `INSERT OR IGNORE INTO agentes_ciudad (zona_id, activo, paga_en, minimo, tope_conductor_dia, comision_bp)
       VALUES (?, 1, 'USD', 1000, 20000, 1000)`,
    )
    .bind(MODELO_VALENCIA)
    .run();
  await db
    .prepare(
      `INSERT OR IGNORE INTO regalo_comercio_nuevo (zona_id, monto, presupuesto, activo, vigencia_dias)
       VALUES (?, 500, 10000, 1, 30)`,
    )
    .bind(MODELO_VALENCIA)
    .run();
}

async function columnasTarifa(m: M) {
  const f = await m.DB.prepare('SELECT * FROM tarifas_viaje WHERE zona_id = ? LIMIT 1')
    .bind(MODELO_VALENCIA)
    .first<Record<string, unknown>>();
  return Object.keys(f ?? {});
}

/** Corre los pasos como el guion (una sentencia por paso) y devuelve las filas que cambió cada uno. */
async function correr(m: M, pasos: Paso[]) {
  const cambios: number[] = [];
  for (const p of pasos) {
    const r = await m.DB.prepare(p.sql)
      .bind(...p.params)
      .run()
      .catch((e: unknown) => {
        throw new Error(`${p.que}: ${String(e)}`);
      });
    cambios.push(Number(r.meta.changes ?? 0));
  }
  return cambios;
}

async function abrirValencia(m: M) {
  await modeloGuayana(m);
  const pasos = planApertura(DATOS_VALENCIA, {
    modelo: MODELO_VALENCIA,
    columnasTarifa: await columnasTarifa(m),
  });
  return { pasos, cambios: await correr(m, pasos) };
}

/** Un lugar del catálogo dentro de Valencia (la ciudad, municipio Valencia). */
const VALENCIA_LUGAR: LugarCuenta = {
  pais: 'VE',
  estado: 'G',
  municipio: 'Valencia',
  ciudad: 'Valencia',
  lugarId: 'gn:3625549',
  lat: 10.162,
  lng: -68.0,
};

async function registrar(m: M, rol: 'repartidor' | 'cliente', nombre: string) {
  const r = await m.llamar('POST', '/datos/cuentas/registro', {
    nombre,
    correo: `${rol}-${Math.random().toString(36).slice(2)}@ejemplo.com`,
    clave: 'clave-segura-1',
    rol,
    idioma: 'es',
    lugar: VALENCIA_LUGAR,
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  return { id: r.datos.usuario.id as string, token: r.datos.token as string };
}

const cuenta = (m: M, id: string) =>
  m.DB.prepare(
    `SELECT u.zona_id, u.lugar_espera, (SELECT m.equipo_id FROM miembros_equipo m WHERE m.usuario_id = u.id) AS equipo
       FROM usuarios u WHERE u.id = ?`,
  )
    .bind(id)
    .first<{ zona_id: string | null; lugar_espera: number | null; equipo: string | null }>();

/** Cuántas filas tiene cada tabla que toca la apertura (para comparar dos pasadas). */
async function conteo(m: M) {
  const tablas = [
    'zonas',
    'areas',
    'servicios_zona',
    'tarifas_viaje',
    'tabulador_salidas',
    'rutas_precio_zona',
    'tabulador_propuestas',
    'agentes_ciudad',
    'regalo_comercio_nuevo',
    'campana_cupos',
    'auditoria_admin',
    'config',
    'usuarios',
  ];
  const r: Record<string, number> = {};
  for (const t of tablas)
    r[t] = Number(
      (await m.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first<{ n: number }>())?.n ?? 0,
    );
  return r;
}

describe('C-ZONA-VALENCIA', () => {
  it('el guion es idempotente: la segunda pasada no cambia ni una fila y todo queda como la verificación pide', async () => {
    const m = mundo();
    const { pasos, cambios } = await abrirValencia(m);
    expect(cambios.reduce((a, b) => a + b, 0)).toBeGreaterThan(100);
    const antes = await conteo(m);
    const segunda = await correr(m, pasos);
    const conCambios = pasos.filter((_, i) => segunda[i]! > 0).map((p) => p.que);
    expect(conCambios).toEqual([]);
    expect(await conteo(m)).toEqual(antes);
    for (const v of verificacion(DATOS_VALENCIA)) {
      const f = await m.DB.prepare(v.sql)
        .bind(...v.params)
        .first<{ n: number }>();
      expect(Number(f?.n), v.que).toBeGreaterThanOrEqual(v.minimo);
    }
    // Cada «hecho» del ensayo dice que el paso ya está hecho.
    for (const p of pasos.filter((x) => x.hecho)) {
      const f = await m.DB.prepare(p.hecho!.sql)
        .bind(...p.hecho!.params)
        .first<{ n: number }>();
      expect(Number(f?.n), p.que).toBeGreaterThan(0);
    }
  });

  it('copia del modelo: tarifas con «no se presentó», servicios, agente; regalo de los negocios y cupos apagados', async () => {
    const m = mundo();
    await abrirValencia(m);
    const moto = await m.DB.prepare(
      "SELECT base, por_km, minimo, cargo_no_se_presento FROM tarifas_viaje WHERE zona_id = ? AND servicio_id = 'moto' AND activa = 1",
    )
      .bind(Z)
      .first();
    expect(moto).toMatchObject({ base: 50, por_km: 22, minimo: 100, cargo_no_se_presento: 75 });
    const servicios = await m.DB.prepare(
      "SELECT servicio_id, estado FROM servicios_zona WHERE zona_id = ? AND servicio_id IN ('moto', 'carro', 'comida', 'envios') ORDER BY servicio_id",
    )
      .bind(Z)
      .all();
    expect(servicios.results).toEqual([
      { servicio_id: 'carro', estado: 'disponible' },
      { servicio_id: 'comida', estado: 'disponible' },
      { servicio_id: 'envios', estado: 'proximamente' },
      { servicio_id: 'moto', estado: 'disponible' },
    ]);
    expect(
      await m.DB.prepare('SELECT activo FROM regalo_comercio_nuevo WHERE zona_id = ?')
        .bind(Z)
        .first(),
    ).toEqual({ activo: 0 });
    const cupos = await m.DB.prepare(
      'SELECT tipo, monto, cupo, encendido FROM campana_cupos WHERE zona_id = ? ORDER BY tipo',
    )
      .bind(Z)
      .all();
    expect(cupos.results).toEqual([
      { tipo: 'autos', monto: 500, cupo: 500, encendido: 0 },
      { tipo: 'clientes', monto: 500, cupo: 200, encendido: 0 },
      { tipo: 'motos', monto: 500, cupo: 500, encendido: 0 },
    ]);
    // El tabulador: la moto siempre más barata que el carro, ida y vuelta por cada sector.
    const caras = await m.DB.prepare(
      `SELECT a.hasta_nombre FROM rutas_precio_zona a JOIN rutas_precio_zona b
          ON b.zona_id = a.zona_id AND b.hasta_nombre = a.hasta_nombre AND b.servicio_id = 'carro'
        WHERE a.zona_id = ? AND a.servicio_id = 'moto' AND a.precio >= b.precio`,
    )
      .bind(Z)
      .all();
    expect(caras.results).toEqual([]);
  });

  it('el polígono cubre Valencia, Naguanagua, San Diego, Los Guayos y Libertador, y deja fuera Guacara y Puerto Cabello', async () => {
    const m = mundo();
    await abrirValencia(m);
    const dentro: [string, number, number][] = [
      ['Valencia (catálogo)', 10.162, -68.0],
      ['Naguanagua', 10.2683, -68.0179],
      ['San Diego', 10.259, -67.963],
      ['Los Guayos', 10.1804, -67.9313],
      ['Tocuyito (Libertador)', 10.1069, -68.0816],
      ['Sambil Valencia', 10.2391, -68.0001],
      ['Universidad de Carabobo, Bárbula', 10.2764, -68.0172],
      ['Aeropuerto Arturo Michelena', 10.1541, -67.9224],
      ...DATOS_VALENCIA.sectores.map((s) => [s.nombre, s.lat, s.lng] as [string, number, number]),
    ];
    for (const [nombre, lat, lng] of dentro) {
      const c = await cobertura(m.DB, lat, lng);
      expect(c.zona?.id, nombre).toBe(Z);
    }
    for (const [nombre, lat, lng] of [
      ['Guacara', 10.2647, -67.8927],
      ['Puerto Cabello', 10.473, -68.012],
    ] as [string, number, number][]) {
      const c = await cobertura(m.DB, lat, lng);
      expect(c.zona?.id ?? null, nombre).not.toBe(Z);
    }
    // Cada sector cae en la banda de su distancia a la salida.
    expect(km(DATOS_VALENCIA.salida, { lat: 10.2683, lng: -68.0179 })).toBeGreaterThan(8);
  });
});

describe('C-ZONA-SIN-PANICO-SIN-CONDUCTORES', () => {
  it('sin contacto de pánico, el conductor de Valencia queda en espera (el cliente sí entra); al activar, entra solo', async () => {
    const m = mundo();
    await abrirValencia(m);
    expect(await zonaRecibeConductores(m.DB, Z)).toBe(false);
    const conductor = await registrar(m, 'repartidor', 'Carlos Pérez');
    const cliente = await registrar(m, 'cliente', 'María Gómez');
    expect(await cuenta(m, conductor.id)).toMatchObject({ zona_id: null, lugar_espera: 1 });
    expect((await cuenta(m, cliente.id))?.zona_id).toBe(Z);
    // Tampoco por el camino de cambiar su lugar.
    const r = await m.llamar(
      'PUT',
      '/datos/cuentas/lugar',
      { lugar: VALENCIA_LUGAR },
      conductor.token,
    );
    expect(r.estado).toBe(200);
    expect(await cuenta(m, conductor.id)).toMatchObject({ zona_id: null, lugar_espera: 1 });

    // El paso único de activación (como lo pide el guion) y el paso de los que esperan.
    await correr(m, planActivacion(Z, 'José Martínez', CELULAR_GERENTE));
    const hechas = await activacionesPedidas(m.extra as never, m.DB);
    expect(hechas).toHaveLength(1);
    expect(hechas[0]).not.toHaveProperty('error');
    expect(await zonaRecibeConductores(m.DB, Z)).toBe(true);
    await pasarEsperasPedidas(m.extra as never, m.DB, false);
    const equipo = await m.DB.prepare(
      'SELECT equipo_id FROM gerentes_zona WHERE zona_id = ? AND fin_en IS NULL',
    )
      .bind(Z)
      .first<{ equipo_id: string }>();
    expect(await cuenta(m, conductor.id)).toMatchObject({
      zona_id: Z,
      equipo: equipo?.equipo_id,
    });
  });

  it('una zona sin la marca sigue como siempre (recibe conductores aunque no tenga contacto)', async () => {
    const m = mundo();
    await modeloGuayana(m);
    expect(await zonaRecibeConductores(m.DB, MODELO_VALENCIA)).toBe(true);
  });
});

describe('C-ZONA-VALENCIA: el Gerente oficial', () => {
  it('la activación crea la cuenta de José, su equipo y lo marca oficial; repetirla no duplica nada', async () => {
    const m = mundo();
    await abrirValencia(m);
    const r1 = await activarZona(m.extra as never, m.DB, Z, {
      nombre: 'José Martínez',
      telefono: CELULAR_GERENTE,
    });
    expect(r1.cuentaNueva).toBe(true);
    expect(r1.codigo).toMatch(/^EQUIPO[A-Z0-9]{3}$/);
    const r2 = await activarZona(m.extra as never, m.DB, Z, {
      nombre: 'José Martínez',
      telefono: CELULAR_GERENTE,
    });
    expect(r2).toMatchObject({
      usuarioId: r1.usuarioId,
      gerenteId: r1.gerenteId,
      cuentaNueva: false,
    });
    const n = async (sql: string, ...p: string[]) =>
      Number(
        (
          await m.DB.prepare(sql)
            .bind(...p)
            .first<{ n: number }>()
        )?.n,
      );
    expect(
      await n('SELECT COUNT(*) AS n FROM usuarios WHERE telefono_canonico = ?', '584121234567'),
    ).toBe(1);
    expect(await n('SELECT COUNT(*) AS n FROM gerentes_zona WHERE zona_id = ?', Z)).toBe(1);
    expect(await n('SELECT COUNT(*) AS n FROM equipos WHERE zona_id = ? AND activo = 1', Z)).toBe(
      1,
    );
    expect(
      await m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
        .bind(`gerente_oficial:${Z}`)
        .first(),
    ).toEqual({ valor: r1.usuarioId });
    expect(
      await m.DB.prepare('SELECT responsable_nombre, responsable_telefono FROM zonas WHERE id = ?')
        .bind(Z)
        .first(),
    ).toEqual({ responsable_nombre: 'José Martínez', responsable_telefono: CELULAR_GERENTE });
    // C-REGALOS-TOPE-ZONA: los cupos de campaña y el regalo de los negocios quedan APAGADOS, esperando
    // la firma del dueño, y la campana del superadmin lo avisa una sola vez.
    expect(
      await n('SELECT COUNT(*) AS n FROM campana_cupos WHERE zona_id = ? AND encendido = 1', Z),
    ).toBe(0);
    expect(
      await n(
        'SELECT COUNT(*) AS n FROM regalo_comercio_nuevo WHERE zona_id = ? AND activo = 1',
        Z,
      ),
    ).toBe(0);
    expect(
      await n(
        "SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'regalo_firma' AND codigo = ?",
        `activacion:${Z}`,
      ),
    ).toBe(1);
  });

  it('un conductor nuevo de Valencia sin código queda en el equipo de su Gerente', async () => {
    const m = mundo();
    await abrirValencia(m);
    const g = await activarZona(m.extra as never, m.DB, Z, {
      nombre: 'José Martínez',
      telefono: CELULAR_GERENTE,
    });
    const nuevo = await registrar(m, 'repartidor', 'Luis Rodríguez');
    expect(await cuenta(m, nuevo.id)).toMatchObject({ zona_id: Z, equipo: g.equipoId });
  });

  it('el celular mal escrito no activa nada y queda su fallo en la auditoría', async () => {
    const m = mundo();
    await abrirValencia(m);
    expect(() => planActivacion(Z, 'José Martínez', '0412')).toThrow();
    await m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
      .bind(`zona_activar:${Z}`, JSON.stringify({ nombre: 'José Martínez', telefono: '+58412' }))
      .run();
    const r = await activacionesPedidas(m.extra as never, m.DB);
    expect(r[0]).toHaveProperty('error');
    expect(await zonaRecibeConductores(m.DB, Z)).toBe(false);
    expect(
      await m.DB.prepare(
        "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'zona.activar_fallo'",
      ).first(),
    ).toEqual({ n: 1 });
  });
});

/**
 * C-ZONA-MARACAY y C-GERENTE-DOS-ZONAS (8 dic 2026, Richard por Gerencia) — Venezuela. Maracay se abre
 * con el MISMO plan, copiando de Valencia; su polígono no pisa Valencia; y activar Maracay con el mismo
 * celular de José le AGREGA la zona (dos cargos, dos códigos, un solo panel), no falla por «ya es Gerente».
 */
describe('C-ZONA-MARACAY', () => {
  async function abrirLasDos(m: M) {
    await abrirValencia(m);
    const pasos = planApertura(DATOS_MARACAY, {
      modelo: MODELO_MARACAY,
      columnasTarifa: await columnasTarifa(m),
    });
    return { pasos, cambios: await correr(m, pasos) };
  }

  it('se abre como Valencia: idempotente, con lo mismo de Valencia y su polígono propio', async () => {
    const m = mundo();
    const { pasos } = await abrirLasDos(m);
    expect(MODELO_MARACAY).toBe(DATOS_VALENCIA.id);
    expect(DATOS_MARACAY.id).toMatch(/^VE-[A-Z]{3}-[A-Z]+$/);
    // La segunda pasada no cambia ni una fila.
    expect((await correr(m, pasos)).every((n) => n === 0)).toBe(true);
    for (const v of verificacion(DATOS_MARACAY)) {
      const n = Number(
        (
          await m.DB.prepare(v.sql)
            .bind(...v.params)
            .first<{ n: number }>()
        )?.n ?? 0,
      );
      expect(n, v.que).toBeGreaterThanOrEqual(v.minimo);
    }
    // Mismos servicios y misma moneda que Valencia.
    const servicios = async (z: string) =>
      (
        await m.DB.prepare(
          'SELECT servicio_id, estado FROM servicios_zona WHERE zona_id = ? ORDER BY servicio_id',
        )
          .bind(z)
          .all()
      ).results;
    expect(await servicios(DATOS_MARACAY.id)).toEqual(await servicios(DATOS_VALENCIA.id));
    expect(DATOS_MARACAY.moneda).toBe(DATOS_VALENCIA.moneda);
    // Cada sector de Maracay cae en Maracay; Valencia sigue siendo Valencia.
    for (const s of DATOS_MARACAY.sectores)
      expect((await cobertura(m.DB, s.lat, s.lng)).zona?.id, s.nombre).toBe(DATOS_MARACAY.id);
    for (const s of DATOS_VALENCIA.sectores)
      expect((await cobertura(m.DB, s.lat, s.lng)).zona?.id, s.nombre).toBe(Z);
  });

  it('un Gerente con celular de otro país (España) se activa en las dos zonas', async () => {
    const m = mundo();
    await abrirLasDos(m);
    const pedido = { nombre: 'José Martínez', telefono: '+34 600 00 00 02' };
    const v = await activarZona(m.extra as never, m.DB, Z, pedido);
    const a = await activarZona(m.extra as never, m.DB, DATOS_MARACAY.id, pedido);
    expect(a.usuarioId).toBe(v.usuarioId);
    expect(
      await m.DB.prepare('SELECT telefono_canonico FROM usuarios WHERE id = ?')
        .bind(v.usuarioId)
        .first(),
    ).toEqual({ telefono_canonico: '34600000002' });
  });

  it('activar Maracay con el celular de José le agrega la zona: dos cargos, dos códigos, un panel', async () => {
    const m = mundo();
    await abrirLasDos(m);
    const v = await activarZona(m.extra as never, m.DB, Z, {
      nombre: 'José Martínez',
      telefono: CELULAR_GERENTE,
    });
    const a = await activarZona(m.extra as never, m.DB, DATOS_MARACAY.id, {
      nombre: 'José Martínez',
      telefono: CELULAR_GERENTE,
    });
    expect(a.usuarioId).toBe(v.usuarioId);
    expect(a.gerenteId).not.toBe(v.gerenteId);
    expect(a.codigo).not.toBe(v.codigo);
    const cargos = (
      await m.DB.prepare(
        'SELECT zona_id FROM gerentes_zona WHERE usuario_id = ? AND fin_en IS NULL ORDER BY zona_id',
      )
        .bind(v.usuarioId)
        .all<{ zona_id: string }>()
    ).results.map((r) => r.zona_id);
    expect(cargos).toEqual([DATOS_MARACAY.id, Z].sort());
    const panel = await m.DB.prepare('SELECT zona_id FROM agentes WHERE usuario_id = ?')
      .bind(v.usuarioId)
      .all<{ zona_id: string }>();
    expect(panel.results).toEqual([{ zona_id: Z }]);
    // Repetir la activación de Maracay no duplica nada.
    const otra = await activarZona(m.extra as never, m.DB, DATOS_MARACAY.id, {
      nombre: 'José Martínez',
      telefono: CELULAR_GERENTE,
    });
    expect(otra.gerenteId).toBe(a.gerenteId);
  });
});

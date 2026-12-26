import { afterEach, describe, expect, it, vi } from 'vitest';
import { PERMISO_PROBAR_TIMBRE } from '@tumbite/compartido';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import { mundo as mundoGerente } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';
import { conductorDeMoto } from './pruebas/conductorMoto';
import {
  AUTOMATICAS_POR_VUELTA,
  CIERRES_POR_VUELTA,
  ESCRITURAS_POR_CIERRE,
  ESCRITURAS_POR_PRUEBA,
  PRESUPUESTO_CARRERA_DE_PRUEBA,
  cerrarCarrerasVencidas,
  mandarCarreraDePrueba,
  pruebasAutomaticas,
  relojCarreraDePrueba,
  turnoAutomatica,
} from './carreraDePrueba';
import type { Env } from './env';
import { TAREAS_RELOJ } from './rutas/operacion';
import { guardarAjustesTrabadas, leerAjustesTrabadas } from './trabadasAjustes';
import { resultadoPruebaTimbre } from './pruebaTimbre';

/**
 * C-CARRERA-DE-PRUEBA (26 dic 2026, Richard) — todos los países. «Mandarle a esa persona una carrera de
 * prueba… cuando la acepte, que les diga que era de prueba». Lo que no se puede romper:
 * - sale solo a UNA persona que puede trabajar, conectada, libre y con celular; si no, se dice por qué;
 * - NO es un viaje: operaciones, viajes, ofertas, ocupación, libro y movimientos quedan iguales;
 * - aceptarla NO se contesta como éxito (Driver mediría «conductor activado») ni con texto en `error`
 *   (Driver lo pinta en rojo, y salió bien): el «Salió bien» va por el aviso y la campana;
 * - al vencer se le avisa UNA vez; si una oferta de verdad la tapó, no se le molesta;
 * - aceptarla no cierra su caso de «Cuentas trabadas»;
 * - el Gerente solo con su permiso (nace apagado) y solo en su ciudad;
 * - la automática nace apagada, sale de día, 10 por vuelta y una por conductor cada 24 horas.
 */
const ZONA = 'US-FL-MIAMI';
const AQUI = { lat: 25.7617, lng: -80.1918 };
/** 10:25 de la mañana en Miami. */
const DE_DIA = new Date('2026-12-26T15:25:00Z');
const DE_NOCHE = new Date('2026-12-27T03:25:00Z');

afterEach(() => vi.unstubAllGlobals());

type Mensaje = { to: string; title: string; body: string; channelId?: string };
function capturarAvisos() {
  const avisos: Mensaje[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (!String(url).includes('exp.host')) return new Response('{}', { status: 200 });
    const cuerpo = JSON.parse(String(init?.body)) as Mensaje[];
    avisos.push(...cuerpo);
    return Response.json({
      data: cuerpo.map((_, i) => ({ status: 'ok', id: `t-${avisos.length}-${i}` })),
    });
  });
  return avisos;
}

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  // Con Moto abierta y con tarifa en su ciudad: si no, nadie «puede trabajar» y no habría qué probar.
  for (const [metodo, r, cuerpo] of [
    ['PUT', 'servicios/moto', { estado: 'disponible' }],
    ['PUT', `servicios/moto/zonas/${ZONA}`, { estado: 'disponible' }],
    [
      'POST',
      'viajes/tarifas',
      {
        servicio: 'moto',
        zona: ZONA,
        tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800, cargoCancelacion: 500 },
        motivo: 'Tarifa de prueba',
      },
    ],
  ] as const) {
    const x = await m.llamar(metodo, `/datos/admin/${r}`, cuerpo, admin.token);
    expect(x.estado, r).toBeLessThan(300);
  }
  const env = { ...(m.extra as object), DB: m.DB } as unknown as Env;
  return { m, admin, env };
}
type E = Awaited<ReturnType<typeof escenario>>;
const q = (e: { m: E['m'] }, sql: string, ...v: unknown[]) =>
  e.m.DB.prepare(sql)
    .bind(...v)
    .run();

async function conductor(e: E, o: { telefono?: boolean } = {}) {
  const c = await conductorDeMoto(e.m, AQUI);
  if (o.telefono !== false)
    await q(
      e,
      "INSERT INTO dispositivos (token, usuario_id, plataforma, idioma, app, version, capacidades) VALUES (?, ?, 'android', 'es', 'repartidor', '0.1.200', 'ofertas-bucle')",
      `ExponentPushToken[${c.id}]`,
      c.id,
    );
  return c;
}
const ruta = (id: string) => `/datos/admin/repartidores/${id}/prueba-timbre`;
const mandar = (e: E, id: string, idioma = 'es') =>
  e.m.llamar('POST', ruta(id), {}, e.admin.token, { 'x-idioma': idioma });
const responder = (e: E, c: { token: string }, id: string, que: string, idioma = 'es') =>
  e.m.llamar('POST', `/datos/conductor/operaciones/${id}/${que}`, {}, c.token, {
    'x-idioma': idioma,
  });
const n = async (e: E, sql: string, ...v: unknown[]) =>
  Number(
    (
      await e.m.DB.prepare(sql)
        .bind(...v)
        .first<{ n: number }>()
    )?.n ?? 0,
  );
const pruebas = (e: E) => n(e, 'SELECT COUNT(*) AS n FROM pruebas_timbre');
const campana = async (e: E, id: string) =>
  (
    await e.m.DB.prepare(
      "SELECT cuerpo_es, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'prueba_app'",
    )
      .bind(id)
      .all<{ cuerpo_es: string; cuerpo_en: string }>()
  ).results;
const vencer = (e: E, id: string) =>
  q(
    e,
    "UPDATE pruebas_timbre SET creada_en = datetime('now', '-120 seconds'), expira_en = datetime('now', '-85 seconds') WHERE id = ?",
    id,
  );
const trabar = (e: E, conductorId: string, motivo = 'ofertas_sin_respuesta', resuelta = false) =>
  q(
    e,
    `INSERT INTO cuentas_trabadas (id, conductor_id, motivo, zona_id, desde, resuelta_en)
     VALUES (?, ?, ?, ?, datetime('now', '-2 hours'), ${resuelta ? "datetime('now', '-10 minutes')" : 'NULL'})`,
    `tr-${conductorId}-${motivo}`,
    conductorId,
    motivo,
    ZONA,
  );
async function ofertaReal(e: E, conductorId: string) {
  const cliente = await e.m.cuenta('cliente', 'Pasajero Prueba');
  const op = `op-${conductorId}`;
  await q(
    e,
    "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES (?, 'moto', 'viaje_pasajero', ?, ?, 'buscando')",
    op,
    cliente.id,
    ZONA,
  );
  await q(
    e,
    `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, creada_en, expira_en)
     SELECT ?, ?, vehiculo_activo_id, 'ofrecida', datetime('now'), datetime('now', '+30 seconds') FROM repartidores WHERE usuario_id = ?`,
    op,
    conductorId,
    conductorId,
  );
}
/** Una oferta de comida viva (la tabla `ofertas`, no `ofertas_operacion`). */
async function ofertaDeComida(e: E, repartidorId: string) {
  const cliente = await e.m.cuenta('cliente', 'Cliente Prueba');
  const dueno = await e.m.cuenta('restaurante', 'Comercio Prueba');
  const r = await e.m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
  const pedido = `pe-${repartidorId}`;
  await q(
    e,
    `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio,
       cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion)
     VALUES (?, ?, ?, 'listo', '[]', 100, 0, 0, 0, 0, 100, 0, 0, 0, 0, 0, 'inicial', 'Calle 1')`,
    pedido,
    cliente.id,
    r.datos.restaurante.id,
  );
  await q(
    e,
    "INSERT INTO ofertas (pedido_id, repartidor_id, estado) VALUES (?, ?, 'ofrecida')",
    pedido,
    repartidorId,
  );
}
/** Una persona del equipo con esas plantillas y ese alcance: devuelve su sesión. */
async function empleado(e: E, plantillas: string[], alcance?: { zonas: string[] }) {
  const inv = await e.m.llamar(
    'POST',
    '/datos/admin/equipo/invitaciones',
    {
      correo: `emp-${Math.random().toString(36).slice(2)}@ejemplo.com`,
      nombre: 'Persona Equipo',
      plantillas,
      motivo: 'Alta de prueba',
      ...(alcance ? { alcance } : {}),
    },
    e.admin.token,
  );
  expect(inv.estado, JSON.stringify(inv.datos)).toBe(201);
  const a = await e.m.llamar('POST', '/datos/equipo-interno/invitacion/aceptar', {
    codigo: new URL(inv.datos.enlace as string).searchParams.get('code'),
    nombre: 'Persona Equipo',
    clave: 'clave-segura-1',
  });
  expect(a.estado, JSON.stringify(a.datos)).toBe(201);
  return a.datos.token as string;
}
const tablas = async (e: E) => {
  const r: Record<string, number> = {};
  for (const t of [
    'operaciones',
    'viajes',
    'ofertas_operacion',
    'conductor_ocupacion',
    'libro',
    'movimientos',
  ])
    r[t] = await n(e, `SELECT COUNT(*) AS n FROM ${t}`);
  return r;
};

describe('C-CARRERA-DE-PRUEBA: el equipo se la manda a UNA persona', () => {
  it('sale por el camino de una oferta real; al aceptar dice que era una prueba, NO contesta éxito y no crea ni mueve nada', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    const c = await conductor(e);
    const otro = await conductor(e);
    await trabar(e, c.id);
    const antes = await tablas(e);

    const r = await mandar(e, c.id);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const id = r.datos.carrera.ultima.id as string;
    expect(r.datos.carrera).toMatchObject({
      motivoNo: 'en_curso',
      ultima: { estado: 'en_curso', origen: 'equipo' },
    });
    // Un solo aviso, a su celular y por el canal de las ofertas. A nadie más.
    expect(avisos.map((a) => a.to)).toEqual([`ExponentPushToken[${c.id}]`]);
    expect(avisos[0]?.channelId).toContain('ofertas');
    const suyas = await e.m.llamar(
      'GET',
      '/datos/conductor/operaciones/ofertas',
      undefined,
      c.token,
    );
    expect(JSON.stringify(suyas.datos)).toContain(id);
    const ajenas = await e.m.llamar(
      'GET',
      '/datos/conductor/operaciones/ofertas',
      undefined,
      otro.token,
    );
    expect(JSON.stringify(ajenas.datos)).not.toContain(id);

    const a = await responder(e, c, id, 'aceptar');
    // 409 a propósito: con un 200, Driver mide «conductor activado» (medirConductorActivo).
    expect(a.estado).toBe(409);
    expect(a.datos.prueba).toBe(true);
    // Lo que va en `error`, Driver lo pinta en rojo: salió bien, así que va VACÍO (y presente: si faltara,
    // Driver pondría su «Algo salió mal»).
    expect(a.datos.error).toBe('');
    expect(a.datos.mensaje).toMatch(
      /^Era una prueba de tu app, no hay pasajero\. Salió bien: la aceptaste en \d+ segundos\.$/,
    );
    // Un segundo toque no manda otro mensaje.
    const otraVez = await responder(e, c, id, 'aceptar');
    expect(otraVez.estado).toBe(409);
    expect(otraVez.datos.error).toBe('');
    expect((await campana(e, c.id)).map((x) => x.cuerpo_es)).toEqual([a.datos.mensaje]);
    expect(avisos.at(-1)).toMatchObject({ title: 'Prueba de tu app', body: a.datos.mensaje });
    // Contestada, la oferta ya no vuelve: la pantalla se cierra en la siguiente carga.
    const despues = await e.m.llamar(
      'GET',
      '/datos/conductor/operaciones/ofertas',
      undefined,
      c.token,
    );
    expect(JSON.stringify(despues.datos)).not.toContain(id);

    expect(await tablas(e)).toEqual(antes);
    // El caso NO se cierra solo: la fila muestra el resultado y decide una persona.
    expect(await n(e, 'SELECT COUNT(*) AS n FROM cuentas_trabadas WHERE resuelta_en IS NULL')).toBe(
      1,
    );
    const lista = await e.m.llamar(
      'GET',
      '/datos/admin/cuentas-trabadas',
      undefined,
      e.admin.token,
    );
    const fila = (
      lista.datos.cuentas as {
        conductorId: string;
        carrera: { ultima: { estado: string; rechazada: boolean } };
      }[]
    ).find((x) => x.conductorId === c.id);
    expect(fila?.carrera.ultima).toMatchObject({ estado: 'bien', rechazada: false, causa: null });
    expect(
      await n(
        e,
        "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'conductor.carrera_de_prueba' AND actor_id = ?",
        e.admin.id,
      ),
    ).toBe(1);
    // Y no se mezcla con el resultado de «Probar timbre de la zona».
    const ciudad = await resultadoPruebaTimbre(e.m.DB, ZONA, 'moto');
    expect(ciudad.conductores.find((x) => x.conductorId === c.id)?.estado).toBe('sin_probar');
  });

  it('en inglés contesta en inglés; rechazar no es un error y no cuenta en contra', async () => {
    const e = await escenario();
    capturarAvisos();
    const c = await conductor(e);
    const id = (await mandar(e, c.id)).datos.carrera.ultima.id as string;
    const r = await responder(e, c, id, 'rechazar');
    expect(r.estado).toBe(200);
    expect(await campana(e, c.id)).toEqual([
      {
        cuerpo_es: 'Era una prueba de tu app. Te llegó bien. No cuenta en tu contra.',
        cuerpo_en: 'That was a test of your app. It reached you. It does not count against you.',
      },
    ]);
    const d = await conductor(e);
    const otra = (await mandar(e, d.id)).datos.carrera.ultima.id as string;
    const a = await responder(e, d, otra, 'aceptar', 'en');
    expect(a.estado).toBe(409);
    expect(a.datos.error).toBe('');
    expect(a.datos.mensaje).toMatch(/^That was a test of your app, there is no rider\. It worked/);
  });

  it('si no se puede, dice por qué y no anota ni avisa nada', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    const casos: [string, (c: { id: string }) => Promise<unknown>][] = [
      [
        'desconectado',
        (c) => q(e, 'UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?', c.id),
      ],
      ['sin_avisos', (c) => q(e, 'UPDATE dispositivos SET activo = 0 WHERE usuario_id = ?', c.id)],
      ['ocupado', (c) => ofertaReal(e, c.id)],
      ['no_puede_trabajar', (c) => q(e, 'DELETE FROM habilitaciones WHERE conductor_id = ?', c.id)],
    ];
    for (const [motivo, poner] of casos) {
      const c = await conductor(e);
      await poner(c);
      const r = await mandar(e, c.id);
      expect(r.estado, motivo).toBe(409);
      expect(r.datos.motivo).toBe(motivo);
      expect(String(r.datos.error).length, motivo).toBeGreaterThan(20);
      const v = await e.m.llamar('GET', ruta(c.id), undefined, e.admin.token);
      expect(v.datos, motivo).toEqual({ motivoNo: motivo, ultima: null });
    }
    expect(await pruebas(e)).toBe(0);
    expect(avisos).toHaveLength(0);
  });

  it('dos toques seguidos mandan una sola; tres al día como mucho', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    const c = await conductor(e);
    const dos = await Promise.all([mandar(e, c.id), mandar(e, c.id)]);
    expect(dos.map((r) => r.estado).sort()).toEqual([200, 409]);
    expect(await pruebas(e)).toBe(1);
    expect(avisos).toHaveLength(1);
    for (let i = 0; i < 2; i++) {
      await q(
        e,
        "UPDATE pruebas_timbre SET creada_en = datetime(creada_en, '-1 hour'), expira_en = datetime('now', '-1 hour')",
      );
      expect((await mandar(e, c.id)).estado).toBe(200);
    }
    await q(
      e,
      "UPDATE pruebas_timbre SET creada_en = datetime(creada_en, '-1 hour'), expira_en = datetime('now', '-1 hour')",
    );
    expect((await mandar(e, c.id)).datos.motivo).toBe('muchas_hoy');
  });

  it('solo el equipo con permiso y en su ciudad: ni un cliente, ni un conductor, ni sin sesión', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    // Está listo para recibirla: si alguien pasara la puerta, SALDRÍA (la prueba no es vacía).
    const c = await conductor(e);
    const cliente = await e.m.cuenta('cliente', 'Pasajero Prueba');
    const comercio = await e.m.cuenta('restaurante', 'Comercio Prueba');
    const sinPermiso = await empleado(e, ['soporte_1']);
    const otraZona = await empleado(e, ['soporte_2'], { zonas: ['US-MI-NOVI'] });
    const casos: [quien: string, token: string | undefined, ver: number, mandar: number][] = [
      ['sin sesión', undefined, 401, 401],
      ['cliente', cliente.token, 403, 403],
      ['conductor', c.token, 403, 403],
      ['comercio', comercio.token, 403, 403],
      // Puede ver conductores, no editarlos.
      ['equipo sin permiso', sinPermiso, 200, 403],
      // Fuera de su ciudad: como si no existiera.
      ['equipo de otra ciudad', otraZona, 404, 404],
    ];
    for (const [quien, token, ver, manda] of casos) {
      expect((await e.m.llamar('GET', ruta(c.id), undefined, token)).estado, `ver: ${quien}`).toBe(
        ver,
      );
      expect((await e.m.llamar('POST', ruta(c.id), {}, token)).estado, `mandar: ${quien}`).toBe(
        manda,
      );
    }
    expect(await pruebas(e)).toBe(0);
    expect(avisos).toHaveLength(0);
    const suya = await empleado(e, ['soporte_2'], { zonas: [ZONA] });
    expect((await e.m.llamar('POST', ruta(c.id), {}, suya)).estado).toBe(200);
  });

  it('si una oferta de verdad (viaje o comida) entra justo antes de anotarla, no sale y dice «ocupado»', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    for (const [que, entra] of [
      ['viaje', ofertaReal],
      ['comida', ofertaDeComida],
    ] as const) {
      const c = await conductor(e);
      // La oferta entra DESPUÉS de comprobar que estaba libre y ANTES de anotar la prueba.
      let entro = false;
      const DB = new Proxy(e.m.DB, {
        get(db, k) {
          if (k !== 'prepare') {
            const v = Reflect.get(db, k) as unknown;
            return typeof v === 'function' ? v.bind(db) : v;
          }
          return (sql: string) => {
            if (!sql.startsWith('INSERT INTO pruebas_timbre')) return db.prepare(sql);
            return {
              bind: (...v: unknown[]) => ({
                run: async () => {
                  await entra(e, c.id);
                  entro = true;
                  return db
                    .prepare(sql)
                    .bind(...v)
                    .run();
                },
              }),
            };
          };
        },
      });
      const r = await mandarCarreraDePrueba(e.env, DB, {
        conductorId: c.id,
        origen: 'equipo',
        porId: e.admin.id,
      });
      expect(entro, que).toBe(true);
      expect(r, que).toEqual({ ok: false, motivo: 'ocupado' });
    }
    expect(await pruebas(e)).toBe(0);
    expect(avisos).toHaveLength(0);
  });

  it('las pruebas de la ciudad y la de bienvenida contestan como siempre', async () => {
    const e = await escenario();
    capturarAvisos();
    const c = await conductor(e);
    for (const tanda of ['bv_x', 'tanda-de-ciudad']) {
      await q(
        e,
        "INSERT INTO pruebas_timbre (id, tanda, zona_id, servicio_id, conductor_id, expira_en, creada_por) VALUES (?, ?, ?, 'moto', ?, datetime('now', '+30 seconds'), ?)",
        `ptb_${tanda}`,
        tanda,
        ZONA,
        c.id,
        c.id,
      );
      const r = await responder(e, c, `ptb_${tanda}`, 'aceptar');
      expect(r.estado, tanda).toBe(200);
      expect(r.datos).toMatchObject({ ok: true, prueba: true });
    }
    expect(await campana(e, c.id)).toHaveLength(0);
  });
});

describe('C-CARRERA-DE-PRUEBA: cuando vence', () => {
  it('le dice qué revisar UNA sola vez, según si su app la trajo; tocar tarde también lo explica', async () => {
    const e = await escenario();
    capturarAvisos();
    const sinSenal = await conductor(e);
    const vista = await conductor(e);
    const a = (await mandar(e, sinSenal.id)).datos.carrera.ultima.id as string;
    const b = (await mandar(e, vista.id)).datos.carrera.ultima.id as string;
    await e.m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, vista.token);
    // Todavía abiertas: no se cierra nada.
    expect(await cerrarCarrerasVencidas(e.env, e.m.DB)).toBe(0);
    await vencer(e, a);
    await vencer(e, b);
    expect(await cerrarCarrerasVencidas(e.env, e.m.DB)).toBe(2);
    expect(await cerrarCarrerasVencidas(e.env, e.m.DB)).toBe(0);
    expect((await campana(e, sinSenal.id)).map((x) => x.cuerpo_es)).toEqual([
      expect.stringContaining('no vemos que te haya llegado'),
    ]);
    expect((await campana(e, vista.id)).map((x) => x.cuerpo_es)).toEqual([
      expect.stringContaining('Llegó y se acabó el tiempo'),
    ]);
    const v = await e.m.llamar('GET', ruta(vista.id), undefined, e.admin.token);
    expect(v.datos.ultima).toMatchObject({ estado: 'fallo', causa: 'vista_sin_aceptar' });
    const tarde = await responder(e, vista, b, 'aceptar');
    expect(tarde.estado).toBe(409);
    expect(tarde.datos.error).toBe(
      'Era una prueba de tu app y ya terminó. No hay pasajero y no cuenta en tu contra.',
    );
  });

  it('si una oferta de verdad la tapó queda «interrumpida»: no es un fallo de su celular ni se le escribe', async () => {
    const e = await escenario();
    capturarAvisos();
    const c = await conductor(e);
    const id = (await mandar(e, c.id)).datos.carrera.ultima.id as string;
    await ofertaReal(e, c.id);
    await q(
      e,
      "UPDATE pruebas_timbre SET creada_en = datetime('now', '-30 seconds'), expira_en = datetime('now') WHERE id = ?",
      id,
    );
    await cerrarCarrerasVencidas(e.env, e.m.DB);
    const v = await e.m.llamar('GET', ruta(c.id), undefined, e.admin.token);
    expect(v.datos.ultima).toMatchObject({ estado: 'interrumpida', causa: null });
    expect(await campana(e, c.id)).toHaveLength(0);
  });
});

describe('C-CARRERA-DE-PRUEBA: la automática', () => {
  const encender = async (e: E, pruebaAutomatica = true) =>
    guardarAjustesTrabadas(e.m.DB, { ...(await leerAjustesTrabadas(e.m.DB)), pruebaAutomatica });
  const cambios = async (e: E) => n(e, 'SELECT total_changes() AS n');

  it('nace apagada y, apagada o sin nadie a quien probar, no escribe ni una fila', async () => {
    const e = await escenario();
    const avisos = capturarAvisos();
    const c = await conductor(e);
    await trabar(e, c.id);
    expect((await leerAjustesTrabadas(e.m.DB)).pruebaAutomatica).toBe(false);
    let antes = await cambios(e);
    expect(await relojCarreraDePrueba(e.env, e.m.DB, DE_DIA)).toEqual({ cerradas: 0, enviadas: 0 });
    expect((await cambios(e)) - antes).toBe(0);

    await encender(e);
    await q(e, 'DELETE FROM cuentas_trabadas');
    antes = await cambios(e);
    expect((await relojCarreraDePrueba(e.env, e.m.DB, DE_DIA)).enviadas).toBe(0);
    expect((await cambios(e)) - antes).toBe(0);
    expect(avisos).toHaveLength(0);
  });

  it('encendida: a quien deja vencer ofertas y a quien acaba de salir de «sin avisos»; de día, en su turno y una vez cada 24 horas', async () => {
    const e = await escenario();
    capturarAvisos();
    await encender(e);
    const vence = await conductor(e);
    const recuperado = await conductor(e);
    const inactivo = await conductor(e);
    const desconectado = await conductor(e);
    const dePrueba = await conductor(e);
    await trabar(e, vence.id);
    await trabar(e, recuperado.id, 'sin_avisos', true);
    await trabar(e, inactivo.id, 'sin_conectarse');
    await trabar(e, desconectado.id);
    await trabar(e, dePrueba.id);
    await q(e, 'UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?', desconectado.id);
    await q(e, 'UPDATE usuarios SET es_prueba = 1 WHERE id = ?', dePrueba.id);

    expect((await pruebasAutomaticas(e.env, e.m.DB, DE_NOCHE)).enviadas).toBe(0);
    const antesDeSuTurno = new Date('2026-12-26T15:24:00Z');
    expect((await relojCarreraDePrueba(e.env, e.m.DB, antesDeSuTurno)).enviadas).toBe(0);

    expect((await relojCarreraDePrueba(e.env, e.m.DB, DE_DIA)).enviadas).toBe(2);
    const { results } = await e.m.DB.prepare(
      'SELECT conductor_id, substr(tanda, 1, 3) AS p, creada_por FROM pruebas_timbre',
    ).all<{ conductor_id: string; p: string; creada_por: string }>();
    expect(results.map((f) => f.conductor_id).sort()).toEqual([vence.id, recuperado.id].sort());
    expect(new Set(results.map((f) => `${f.p}${f.creada_por}`))).toEqual(new Set(['au_sistema']));
    // La misma gente, dos horas después: nadie recibe otra.
    await q(
      e,
      "UPDATE pruebas_timbre SET creada_en = datetime('now', '-2 hours'), expira_en = datetime('now', '-2 hours')",
    );
    const TURNO_SIGUIENTE = new Date('2026-12-26T15:40:00Z');
    expect((await pruebasAutomaticas(e.env, e.m.DB, TURNO_SIGUIENTE)).enviadas).toBe(0);
  });

  it('no depende de un minuto exacto: sale en la primera vuelta de su turno, una sola vez por turno', async () => {
    const e = await escenario();
    capturarAvisos();
    await encender(e);
    expect(turnoAutomatica(new Date('2026-12-26T15:24:59Z'))).toBeNull();
    expect(turnoAutomatica(new Date('2026-12-26T15:39:59Z'))).toBe('2026-12-26T15:25');
    expect(turnoAutomatica(new Date('2026-12-26T15:40:00Z'))).toBe('2026-12-26T15:40');
    expect(turnoAutomatica(new Date('2026-12-26T15:55:00Z'))).toBeNull();
    // Primera vuelta del turno sin nadie a quien probar: no lo gasta ni escribe.
    const antes = await cambios(e);
    expect(
      (await relojCarreraDePrueba(e.env, e.m.DB, new Date('2026-12-26T15:26:00Z'))).enviadas,
    ).toBe(0);
    expect((await cambios(e)) - antes).toBe(0);
    // El reloj se saltó el 25: en el 31 sale igual.
    await trabar(e, (await conductor(e)).id);
    expect(
      (await relojCarreraDePrueba(e.env, e.m.DB, new Date('2026-12-26T15:31:00Z'))).enviadas,
    ).toBe(1);
    // Otra persona, el mismo turno: espera al siguiente. Dos vueltas a la vez mandan una sola.
    await trabar(e, (await conductor(e)).id);
    expect(
      (await relojCarreraDePrueba(e.env, e.m.DB, new Date('2026-12-26T15:32:00Z'))).enviadas,
    ).toBe(0);
    const siguiente = new Date('2026-12-26T15:47:00Z');
    const dos = await Promise.all([
      pruebasAutomaticas(e.env, e.m.DB, siguiente),
      pruebasAutomaticas(e.env, e.m.DB, siguiente),
    ]);
    expect(dos.reduce((s, r) => s + r.enviadas, 0)).toBe(1);
    expect(await pruebas(e)).toBe(2);
  });

  it('diez por vuelta como mucho, dentro del presupuesto de escrituras declarado', async () => {
    const e = await escenario();
    capturarAvisos();
    await encender(e);
    for (let i = 0; i < AUTOMATICAS_POR_VUELTA + 2; i++) await trabar(e, (await conductor(e)).id);
    let antes = await cambios(e);
    expect((await pruebasAutomaticas(e.env, e.m.DB, DE_DIA)).enviadas).toBe(AUTOMATICAS_POR_VUELTA);
    expect((await cambios(e)) - antes).toBeLessThanOrEqual(
      1 + AUTOMATICAS_POR_VUELTA * ESCRITURAS_POR_PRUEBA,
    );
    await q(
      e,
      "UPDATE pruebas_timbre SET creada_en = datetime('now', '-5 minutes'), expira_en = datetime('now', '-4 minutes')",
    );
    antes = await cambios(e);
    expect(await cerrarCarrerasVencidas(e.env, e.m.DB)).toBe(AUTOMATICAS_POR_VUELTA);
    expect((await cambios(e)) - antes).toBeLessThanOrEqual(
      AUTOMATICAS_POR_VUELTA * ESCRITURAS_POR_CIERRE,
    );
    expect(PRESUPUESTO_CARRERA_DE_PRUEBA).toBe(
      1 +
        AUTOMATICAS_POR_VUELTA * ESCRITURAS_POR_PRUEBA +
        CIERRES_POR_VUELTA * ESCRITURAS_POR_CIERRE,
    );
    expect(TAREAS_RELOJ.find((t) => t.nombre === 'carrera_de_prueba')).toMatchObject({
      critica: false,
      fondo: true,
      turnoPropio: true,
      escriturasEsperadas: PRESUPUESTO_CARRERA_DE_PRUEBA,
    });
  });

  it('un panel abierto desde antes guarda sus ajustes sin apagarla ni encenderla', async () => {
    const e = await escenario();
    await encender(e);
    const r = await e.m.llamar(
      'PUT',
      '/datos/admin/viajes/trabadas-ajustes',
      { avisos: true, desconectar: true, ofertasSeguidas: 4 },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await leerAjustesTrabadas(e.m.DB)).toMatchObject({
      ofertasSeguidas: 4,
      pruebaAutomatica: true,
    });
  });
});

describe('C-CARRERA-DE-PRUEBA: el Gerente de Zona', () => {
  it('nace apagada (403); encendida, solo con los conductores de su ciudad, y queda en la auditoría', async () => {
    const m = await mundoGerente();
    expect((await m.ciudad()).estado).toBe(200);
    capturarAvisos();
    const VALENCIA = 'VE-CAR-VALENCIA';
    await m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, activa) VALUES (?, 'Valencia', 'VE', 'USD', 'America/Caracas', 10.16, -68.0, 1)",
    )
      .bind(VALENCIA)
      .run();
    const a = await m.agente('Gerente De Ejemplo');
    const suyo = await m.conductor('Conductor De Ejemplo');
    const ajeno = await m.conductor('Conductor De Otra Ciudad', 0, VALENCIA);
    await m.DB.prepare(
      "INSERT INTO cuentas_trabadas (id, conductor_id, motivo, zona_id, desde) VALUES ('tr-g', ?, 'ofertas_sin_respuesta', ?, datetime('now'))",
    )
      .bind(suyo.id, EL_VIGIA.id)
      .run();

    const cerrado = await m.como(a.cookie, 'POST', `team/stuck/${suyo.id}/test`, {});
    expect(cerrado.estado).toBe(403);
    expect(cerrado.datos.codigo).toBe('sin_permiso_gerente');
    const antes = await m.como(a.cookie, 'GET', 'team/stuck');
    expect(antes.datos.cuentas).toHaveLength(1);
    expect(antes.datos.cuentas[0]).not.toHaveProperty('carrera');

    const p = await m.admin('PUT', 'permisos-gerentes', {
      tipo: 'gerente',
      id: a.id,
      permiso: PERMISO_PROBAR_TIMBRE,
      activo: true,
    });
    expect(p.estado, JSON.stringify(p.datos)).toBe(200);
    const lista = await m.como(a.cookie, 'GET', 'team/stuck');
    expect(lista.datos.cuentas[0].carrera).toMatchObject({ ultima: null });
    // El suyo pasa la puerta; no está listo para recibirla y se dice por qué.
    const r = await m.como(a.cookie, 'POST', `team/stuck/${suyo.id}/test`, {});
    expect(r.estado).toBe(409);
    expect(r.datos.motivo).toBe('no_puede_trabajar');
    for (const metodo of ['GET', 'POST'])
      expect(
        (
          await m.como(
            a.cookie,
            metodo,
            `team/stuck/${ajeno.id}/test`,
            metodo === 'POST' ? {} : undefined,
          )
        ).estado,
        metodo,
      ).toBe(403);
  });
});

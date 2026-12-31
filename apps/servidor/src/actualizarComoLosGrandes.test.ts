import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from './app';
import type { Env } from './env';
import { conductoresConAppVieja, situacionConductor } from './appVieja';
import { etiquetarDesconexion } from './historialConexion';
import { repartirOperaciones } from './operaciones';
import { mundo } from './pruebas/ayuda';
import { pasaLaMadrugada } from './pruebas/madrugada';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { mundoPago } from './pruebas/pagoComidaVe';
import { repartirOfertas } from './rutas/operacion';
import { subirVersionPorUso } from './rutas/versionesApp';
import { appVieja as laVersionLoFrena } from './whatsappFalta';

/**
 * C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026, Richard por Gerencia) — todos los países. La mínima de
 * rutina se exige solo en la puerta (al conectarse estando desconectado y sin trabajo): a un conductor
 * conectado nunca se le quitan las ofertas. La crítica, puesta a mano, sí lo saca del reparto, pero
 * termina lo que lleva hasta el cobro. La noche del 25 de diciembre, 21 de 22 conectados se quedaron
 * sin ofertas porque el reloj subió la mínima.
 */
afterEach(() => vi.unstubAllGlobals());

const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const VIEJA = '0.1.188';
const NUEVA = '0.1.197';
const cabecera = (v: string) => ({ 'x-tumbite-app': `repartidor/${v} android`, 'x-idioma': 'es' });

function sinRed() {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const n = (JSON.parse(String(init?.body)) as unknown[]).length;
      return Response.json({ data: Array.from({ length: n }, () => ({ status: 'ok', id: 't' })) });
    }
    return new Response('{}', { status: 200 });
  });
}

const telefono = (db: D1Database, id: string, version: string) =>
  db
    .prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, activo, app, version) VALUES (?, ?, 'android', 1, 'repartidor', ?)",
    )
    .bind(`ExponentPushToken[${id}]`, id, version)
    .run();

async function viajes(extra: Record<string, unknown> = {}) {
  sinRed();
  const m = mundo(extra, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  for (const ruta of [
    '/datos/admin/servicios/carro',
    '/datos/admin/servicios/carro/zonas/US-FL-MIAMI',
  ])
    await m.llamar('PUT', ruta, { estado: 'disponible' }, admin.token);
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'carro',
      zona: 'US-FL-MIAMI',
      tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  const minima = async (critica = false, confirmar = true) => {
    const r = await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: NUEVA, minima: NUEVA, critica, confirmar },
      admin.token,
    );
    // Aquí se mira la puerta con la mínima ya obligando (la espera se prueba en loNuevo.test.ts).
    await pasaLaMadrugada(m.DB);
    return r;
  };
  const tokens = new Map<string, string>();
  const pasajera = (viaje: string) => tokens.get(viaje);
  const pedirViaje = async () => {
    const cliente = await m.cuenta('cliente', 'Paula Pasajera');
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    );
    const r = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      cliente.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
    tokens.set(r.datos.viaje.id, cliente.token);
    return r.datos.viaje.id as string;
  };
  const conductor = async (version: string) => {
    const c = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    await telefono(m.DB, c.id, version);
    return c;
  };
  const conectar = (token: string, conectado: boolean, version = VIEJA) =>
    m.llamar(
      'POST',
      '/datos/repartidor/conectar',
      conectado ? { conectado, lat: ORIGEN.lat, lng: ORIGEN.lng } : { conectado },
      token,
      cabecera(version),
    );
  /** Pasó el rato: lo que terminó y su última desconexión quedan tan atrás como se diga. */
  const hace = async (id: string, minutos: number) => {
    const m0 = `-${minutos} minutes`;
    await m.DB.prepare(
      "UPDATE historial_conexion SET en = datetime('now', ?2) WHERE conductor_id = ?1",
    )
      .bind(id, m0)
      .run();
    await m.DB.prepare(
      `UPDATE asignaciones_operacion SET fin = datetime('now', ?2)
        WHERE conductor_id = ?1 AND fin IS NOT NULL`,
    )
      .bind(id, m0)
      .run();
  };
  const situacion = async (token: string) =>
    (await m.llamar('GET', '/datos/conductor/trabajo-en-curso', undefined, token, cabecera(VIEJA)))
      .datos;
  const env = { DB: m.DB, ...m.extra } as unknown as Env;
  return { m, admin, minima, pedirViaje, pasajera, conductor, conectar, hace, situacion, env };
}

describe('C-ACTUALIZAR-COMO-LOS-GRANDES · la noche del 25 de diciembre', () => {
  it('22 conductores conectados, 9 al día, la mínima de rutina sube: los 22 reciben viajes', async () => {
    const w = await viajes();
    const todos: string[] = [];
    for (let i = 0; i < 22; i++) todos.push((await w.conductor(i < 9 ? NUEVA : VIEJA)).id);
    // La sube el reloj, como aquella noche (con su plazo ya cumplido y la mitad usándola).
    await w.m.DB.prepare(
      `INSERT INTO versiones_app (app, ultima, minima, pendiente, pendiente_desde)
       VALUES ('repartidor', ?1, ?2, ?1, datetime('now', '-1 minute'))`,
    )
      .bind(NUEVA, VIEJA)
      .run();
    for (let i = 0; i < 4; i++) {
      const c = await w.m.cuenta('repartidor', 'Conductora Aparte');
      await telefono(w.m.DB, c.id, NUEVA);
    }
    expect(await subirVersionPorUso(w.m.DB)).toEqual([
      { app: 'repartidor', ultima: NUEVA, minima: NUEVA },
    ]);
    expect((await conductoresConAppVieja(w.m.DB, w.env)).size).toBe(0);
    for (let i = 0; i < 22; i++) await w.pedirViaje();
    for (let i = 0; i < 3; i++)
      await repartirOperaciones(w.env, w.m.DB, fetch, { ahora: i * 60_000 });
    const { results } = await w.m.DB.prepare(
      "SELECT DISTINCT conductor_id AS id FROM ofertas_operacion WHERE estado = 'ofrecida'",
    ).all<{ id: string }>();
    expect(results.map((r) => r.id).sort()).toEqual([...todos].sort());
  }, 120_000);

  it('y también los pedidos de comida', async () => {
    const p = await mundoPago(true);
    sinRed();
    const db = p.e.m.DB;
    const todos: string[] = [];
    for (let i = 0; i < 22; i++) {
      const c = await p.conductor('Conductor de ejemplo', 0);
      await telefono(db, c.id, i < 9 ? NUEVA : VIEJA);
      todos.push(c.id);
    }
    await db
      .prepare("INSERT INTO versiones_app (app, ultima, minima) VALUES ('repartidor', ?1, ?1)")
      .bind(NUEVA)
      .run();
    await db
      .prepare(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 22)
         INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio,
                cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia,
                plan, direccion, lat, lng, zona_id, aceptado_en, pagado_en)
         SELECT 'cerca-' || i, ?1, r.id, 'aceptado', '[]', 1000, 200, 100, 0, 100, 1400, 150, 850, 400,
                0, 0, 'basico', 'Calle de ejemplo', r.lat, r.lng, r.zona_id, datetime('now', '-20 minutes'),
                datetime('now', '-' || (40 - i) || ' minutes')
           FROM n, restaurantes r WHERE r.id = ?2`,
      )
      .bind(p.e.cliente.id, p.r.rid)
      .run();
    for (let i = 0; i < 3; i++) await repartirOfertas(db, p.env);
    const { results } = await db
      .prepare("SELECT DISTINCT repartidor_id AS id FROM ofertas WHERE estado = 'ofrecida'")
      .all<{ id: string }>();
    const conOferta = new Set(results.map((r) => r.id));
    expect(todos.filter((x) => !conOferta.has(x))).toEqual([]);
  }, 120_000);
});

describe('C-ACTUALIZAR-COMO-LOS-GRANDES · la mínima de rutina se exige solo en la puerta', () => {
  it('conectado con la versión vieja: enciende otro servicio y reintenta conectarse sin error', async () => {
    const w = await viajes();
    const c = await w.conductor(VIEJA);
    expect((await w.minima()).estado).toBe(200);
    expect((await w.conectar(c.token, true)).estado).toBe(200);
    const otro = await w.m.llamar(
      'POST',
      '/datos/conductor/servicios/carro/conexion',
      { conectado: true, lat: ORIGEN.lat, lng: ORIGEN.lng },
      c.token,
      cabecera(VIEJA),
    );
    expect(otro.estado, JSON.stringify(otro.datos)).toBe(200);
    // Para las Driver ya instaladas, que bloquean si «enCurso» es falso: conectado cuenta como «sí».
    const s = await w.m.llamar(
      'GET',
      '/datos/conductor/trabajo-en-curso',
      undefined,
      c.token,
      cabecera(VIEJA),
    );
    expect(s.datos).toMatchObject({ enCurso: true, trabajando: false, conectado: true });
  });

  it('desconectado y sin trabajo: al conectarse se le pide actualizar; al día, entra', async () => {
    const w = await viajes();
    const c = await w.conductor(VIEJA);
    await w.minima();
    expect((await w.conectar(c.token, false)).estado).toBe(200);
    await w.hace(c.id, 24 * 60);
    const s = await w.m.llamar(
      'GET',
      '/datos/conductor/trabajo-en-curso',
      undefined,
      c.token,
      cabecera(VIEJA),
    );
    expect(s.datos).toEqual({
      enCurso: false,
      trabajando: false,
      conectado: false,
      recienTermino: false,
      enTurno: false,
    });
    const no = await w.conectar(c.token, true);
    expect(no.estado).toBe(426);
    expect(no.datos).toMatchObject({ codigo: 'actualizar_app', campo: 'version' });
    const porServicio = await w.m.llamar(
      'POST',
      '/datos/conductor/servicios/carro/conexion',
      { conectado: true, lat: ORIGEN.lat, lng: ORIGEN.lng },
      c.token,
      cabecera(VIEJA),
    );
    expect(porServicio.estado).toBe(426);
    expect((await w.conectar(c.token, true, NUEVA)).estado).toBe(200);
  });

  it('desconectado pero llevando un viaje, no es la puerta: puede volver a conectarse', async () => {
    const w = await viajes();
    const c = await w.conductor(VIEJA);
    const id = await w.pedirViaje();
    expect(await c.paso(id, 'aceptar')).toBe(200);
    await w.m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(c.id)
      .run();
    await w.minima();
    expect((await w.conectar(c.token, true)).estado).toBe(200);
  });

  it('una oferta sonando cuenta como trabajo: ni pantalla ni reinicio', async () => {
    const w = await viajes();
    const c = await w.conductor(VIEJA);
    await w.pedirViaje();
    const estado = async () =>
      (
        await w.m.llamar(
          'GET',
          '/datos/conductor/trabajo-en-curso',
          undefined,
          c.token,
          cabecera(VIEJA),
        )
      ).datos;
    expect(await estado()).toMatchObject({ enCurso: true, trabajando: true });
    await w.m.DB.prepare(
      "UPDATE ofertas_operacion SET expira_en = datetime('now', '-1 second') WHERE conductor_id = ?",
    )
      .bind(c.id)
      .run();
    expect(await estado()).toMatchObject({ trabajando: false });
  });
});

describe('C-ACTUALIZAR-COMO-LOS-GRANDES · volver dentro del mismo turno no es la puerta', () => {
  it('el aviso «desconéctate y vuelve a conectarte» no lo deja afuera a mitad de turno', async () => {
    const w = await viajes();
    const c = await w.conductor(VIEJA);
    await w.minima();
    expect((await w.conectar(c.token, false)).estado).toBe(200);
    // Las Driver ya instaladas solo miran «enCurso»: con falso, la pantalla taparía «Conectarme».
    expect(await w.situacion(c.token)).toMatchObject({ enCurso: true, enTurno: true });
    expect((await w.conectar(c.token, true)).estado).toBe(200);
    await w.conectar(c.token, false);
    await w.hace(c.id, 31);
    expect(await w.situacion(c.token)).toMatchObject({ enCurso: false, enTurno: false });
    expect((await w.conectar(c.token, true)).estado).toBe(426);
  });

  it.each(['sin_senal', 'ofertas_sin_respuesta'] as const)(
    'si lo desconectó el sistema (%s), vuelve sin actualizar aunque hayan pasado horas',
    async (motivo) => {
      const w = await viajes();
      const c = await w.conductor(VIEJA);
      await w.minima();
      const caer = async (minutos: number) => {
        await w.m.DB.prepare('UPDATE repartidores SET conectado = 1 WHERE usuario_id = ?')
          .bind(c.id)
          .run();
        await w.m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
          .bind(c.id)
          .run();
        await etiquetarDesconexion(w.m.DB, c.id, motivo, 'servidor').run();
        await w.hace(c.id, minutos);
      };
      await caer(3 * 60);
      expect((await w.conectar(c.token, true)).estado).toBe(200);
      await caer(5 * 60);
      expect((await w.conectar(c.token, true)).estado).toBe(426);
    },
  );

  it('terminó un viaje estando desconectado: cobra y vuelve a conectarse sin que se le pida nada', async () => {
    const w = await viajes();
    const c = await w.conductor(VIEJA);
    const id = await w.pedirViaje();
    expect(await c.paso(id, 'aceptar')).toBe(200);
    await w.conectar(c.token, false);
    await w.hace(c.id, 60);
    await w.minima();
    const { pin } = (await w.m.llamar('GET', `/datos/viajes/${id}`, undefined, w.pasajera(id)))
      .datos.viaje as { pin: string };
    expect(await c.paso(id, 'llegue')).toBe(200);
    expect(await c.paso(id, 'iniciar', { pin })).toBe(200);
    expect(await c.paso(id, 'terminar')).toBe(200);
    expect(await w.situacion(c.token)).toMatchObject({ enCurso: true, recienTermino: true });
    expect((await w.conectar(c.token, true)).estado).toBe(200);
  });

  it('la crítica sí aplica siempre: ni en el mismo turno', async () => {
    const w = await viajes();
    const c = await w.conductor(VIEJA);
    await w.minima(true);
    await w.conectar(c.token, false);
    expect(await w.situacion(c.token)).toMatchObject({ enCurso: false });
    expect((await w.conectar(c.token, true)).estado).toBe(426);
  });

  it('un pedido entregado o una ruta Flex cerrada hace minutos también cuentan', async () => {
    const p = await mundoPago(true);
    const db = p.e.m.DB;
    const c = await p.conductor('Conductor de ejemplo', 0);
    expect(await situacionConductor(db, c.id)).toMatchObject({ recienTermino: false });
    await db
      .prepare(
        `INSERT INTO pedidos (id, cliente_id, restaurante_id, repartidor_id, estado, lineas_json, subtotal, envio,
                servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento,
                ganancia, plan, direccion, lat, lng, zona_id, entregado_en)
         SELECT 'entregado-1', ?1, r.id, ?3, 'entregado', '[]', 1000, 200, 100, 0, 100, 1400, 150, 850, 400,
                0, 0, 'basico', 'Calle de ejemplo', r.lat, r.lng, r.zona_id, datetime('now', '-2 minutes')
           FROM restaurantes r WHERE r.id = ?2`,
      )
      .bind(p.e.cliente.id, p.r.rid, c.id)
      .run();
    expect(await situacionConductor(db, c.id)).toMatchObject({
      trabajando: false,
      recienTermino: true,
      enTurno: true,
    });
    await db.prepare("UPDATE pedidos SET entregado_en = datetime('now', '-2 hours')").run();
    expect(await situacionConductor(db, c.id)).toMatchObject({ recienTermino: false });
    await db
      .prepare(
        "INSERT INTO empresas (id, nombre, pais, moneda, dueno_id) VALUES ('emp-1', 'Empresa de ejemplo', 'US', 'USD', ?)",
      )
      .bind(c.id)
      .run();
    await db
      .prepare(
        `INSERT INTO rutas_flex (id, empresa_id, nombre, estado, conductor_id, cerrada_en)
         VALUES ('ruta-1', 'emp-1', 'Ruta de ejemplo', 'completada', ?, datetime('now', '-2 minutes'))`,
      )
      .bind(c.id)
      .run();
    expect(await situacionConductor(db, c.id)).toMatchObject({ recienTermino: true });
  });
});

describe('C-ACTUALIZAR-COMO-LOS-GRANDES · la crítica en Divoox Flex', () => {
  const FLEX = '/datos/v1/flex';
  const clave = () => ({ 'idempotency-key': `crit-${crypto.randomUUID()}` });

  it('no se le asigna ni se le ofrece una ruta nueva; la que lleva sigue', async () => {
    const w = await viajes();
    const c = await w.conductor(VIEJA);
    const dueno = await w.m.cuenta('cliente', 'Dueña de Ejemplo');
    await w.m.confirmarCorreo(dueno.id);
    const e = await w.m.llamar(
      'POST',
      `${FLEX}/empresas`,
      { nombre: 'Empresa de ejemplo', pais: 'US', moneda: 'USD' },
      dueno.token,
      clave(),
    );
    const emp = e.datos.empresa.id as string;
    await w.m.DB.prepare(
      "INSERT INTO empresa_conductores (empresa_id, usuario_id, vinculo, estado) VALUES (?, ?, 'hibrido', 'activo')",
    )
      .bind(emp, c.id)
      .run();
    const ruta = async (id: string, estado: string, conductor: string | null = null) =>
      w.m.DB.prepare(
        'INSERT INTO rutas_flex (id, empresa_id, nombre, estado, conductor_id) VALUES (?, ?, ?, ?, ?)',
      )
        .bind(id, emp, 'Ruta de ejemplo', estado, conductor)
        .run();
    await ruta('ruta-nueva', 'borrador');
    const dar = (como: string) =>
      w.m.llamar(
        'POST',
        `${FLEX}/empresas/${emp}/rutas/ruta-nueva/${como}`,
        { conductorId: c.id },
        dueno.token,
        clave(),
      );
    // Con la de rutina no se frena (falla por otra cosa: la ruta está vacía).
    await w.minima();
    expect((await dar('asignar')).datos.codigo).not.toBe('conductor_por_actualizar');
    await w.minima(true);
    for (const como of ['asignar', 'ofrecer']) {
      const no = await dar(como);
      expect(no.estado, como).toBe(409);
      expect(no.datos).toMatchObject({ campo: 'conductorId', codigo: 'conductor_por_actualizar' });
    }
    // Tomar un bloque abierto o aceptar una ruta ofrecida es trabajo nuevo: se le pide actualizar.
    await ruta('ruta-oferta', 'borrador');
    await w.m.DB.prepare(
      "UPDATE rutas_flex SET estado = 'ofrecida', conductor_id = ? WHERE id = 'ruta-oferta'",
    )
      .bind(c.id)
      .run();
    const aceptar = (version: string) =>
      w.m.llamar('POST', `${FLEX}/conductor/rutas/ruta-oferta/aceptar`, {}, c.token, {
        ...cabecera(version),
        ...clave(),
      });
    const no = await aceptar(VIEJA);
    expect(no.estado).toBe(426);
    expect(no.datos.codigo).toBe('actualizar_app');
    expect((await aceptar(NUEVA)).estado).toBe(200);
    // Ya la lleva: con la versión vieja sigue contestando y puede avanzar.
    const lleva = await aceptar(VIEJA);
    expect(lleva.estado, JSON.stringify(lleva.datos)).toBe(200);
  });
});

describe('C-ACTUALIZAR-COMO-LOS-GRANDES · la crítica', () => {
  it('no recibe ofertas nuevas ni se conecta, pero termina su viaje hasta el cobro', async () => {
    const w = await viajes();
    const c = await w.conductor(VIEJA);
    const id = await w.pedirViaje();
    expect(await c.paso(id, 'aceptar')).toBe(200);
    expect((await w.minima(true)).estado).toBe(200);
    expect([...(await conductoresConAppVieja(w.m.DB, w.env))]).toEqual([c.id]);
    const s = () =>
      w.m.llamar('GET', '/datos/conductor/trabajo-en-curso', undefined, c.token, cabecera(VIEJA));
    expect((await s()).datos).toMatchObject({ enCurso: true, trabajando: true });
    const viaje = (await w.m.llamar('GET', `/datos/viajes/${id}`, undefined, w.pasajera(id))).datos
      .viaje as { pin: string };
    expect(await c.paso(id, 'llegue')).toBe(200);
    expect(await c.paso(id, 'iniciar', { pin: viaje.pin })).toBe(200);
    expect(await c.paso(id, 'terminar')).toBe(200);
    // El cobro y la calificación van DESPUÉS de terminar: hasta ahí no se le pide nada.
    const enElCierre = { enCurso: true, recienTermino: true };
    expect(await w.situacion(c.token)).toMatchObject(enElCierre);
    const cobro = await w.m.llamar(
      'POST',
      `/datos/conductor/operaciones/${id}/efectivo`,
      { recibido: true },
      c.token,
      cabecera(VIEJA),
    );
    expect(cobro.estado, JSON.stringify(cobro.datos)).toBe(200);
    expect(await w.situacion(c.token)).toMatchObject(enElCierre);
    const nota = await w.m.llamar(
      'POST',
      `/datos/conductor/operaciones/${id}/calificar`,
      { estrellas: 5 },
      c.token,
      cabecera(VIEJA),
    );
    expect(nota.estado, JSON.stringify(nota.datos)).toBe(200);
    expect(await w.situacion(c.token)).toMatchObject(enElCierre);
    const op = await w.m.DB.prepare('SELECT estado_general FROM operaciones WHERE id = ?')
      .bind(id)
      .first<{ estado_general: string }>();
    expect(op?.estado_general).toBe('terminada');
    // La crítica no espera para lo nuevo: ni se conecta ni recibe, aunque acabe de terminar.
    expect((await w.conectar(c.token, true)).estado).toBe(426);
    // Pasados los minutos del cierre, la app ya puede pedirle que actualice.
    await w.hace(c.id, 11);
    expect(await w.situacion(c.token)).toMatchObject({
      enCurso: false,
      trabajando: false,
      conectado: true,
      recienTermino: false,
    });
    const otro = await w.pedirViaje();
    await repartirOperaciones(w.env, w.m.DB);
    const o = await w.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM ofertas_operacion WHERE operacion_id = ?',
    )
      .bind(otro)
      .first<{ n: number }>();
    expect(o?.n).toBe(0);
  });

  it('el reloj nunca la marca, y una rutina más nueva no la borra', async () => {
    const w = await viajes();
    const critica = async () =>
      (await w.m.llamar('GET', '/datos/version-app/repartidor')).datos.critica;
    await w.m.DB.prepare(
      `INSERT INTO versiones_app (app, ultima, minima, pendiente, pendiente_desde)
       VALUES ('repartidor', '0.1.197', '0.1.188', '0.1.197', datetime('now', '-1 minute'))`,
    ).run();
    await subirVersionPorUso(w.m.DB);
    expect((await w.m.llamar('GET', '/datos/version-app/repartidor')).datos.minima).toBe(NUEVA);
    expect(await critica()).toBeNull();
    await w.minima(true);
    expect(await critica()).toBe(NUEVA);
    // Sale otra versión: la mínima de rutina sube y la crítica se queda en la suya.
    await w.m.DB.prepare(
      `UPDATE versiones_app SET ultima = '0.1.200', actualizado_por = NULL, pendiente = '0.1.200',
              pendiente_desde = datetime('now', '-1 minute') WHERE app = 'repartidor'`,
    ).run();
    await subirVersionPorUso(w.m.DB);
    const v = (await w.m.llamar('GET', '/datos/version-app/repartidor')).datos;
    expect(v).toMatchObject({ minima: '0.1.200', critica: NUEVA });
    // Quien tiene la 0.1.197 conectado sigue recibiendo; quien está por debajo de la crítica, no.
    const alDia = await w.conductor(NUEVA);
    const viejo = await w.conductor(VIEJA);
    const fuera = await conductoresConAppVieja(w.m.DB, w.env);
    expect(fuera.has(alDia.id)).toBe(false);
    expect(fuera.has(viejo.id)).toBe(true);
    // Y se puede quitar la marca sin cambiar ninguna versión.
    const r = await w.m.llamar(
      'POST',
      '/datos/admin/versiones-app/quitar-critica',
      { app: 'repartidor' },
      w.admin.token,
    );
    expect(r.estado).toBe(200);
    expect((await w.m.llamar('GET', '/datos/version-app/repartidor')).datos).toMatchObject({
      minima: '0.1.200',
      critica: null,
    });
  });
});

describe('C-ACTUALIZAR-COMO-LOS-GRANDES · el panel ve a quién toca antes de guardar', () => {
  it('cuenta teléfonos por versión (últimas 24 horas) y conductores conectados; mirar no escribe', async () => {
    const w = await viajes();
    await w.conductor(VIEJA);
    await w.conductor(VIEJA);
    await w.conductor(NUEVA);
    const lejos = await w.conductor(VIEJA); // conectado, pero sin ubicación reciente
    await w.m.DB.prepare(
      "UPDATE repartidores SET ubicacion_en = datetime('now', '-1 hour') WHERE usuario_id = ?",
    )
      .bind(lejos.id)
      .run();
    const dormido = await w.m.cuenta('repartidor', 'Conductor Dormido');
    await telefono(w.m.DB, dormido.id, '0.1.100');
    await w.m.DB.prepare(
      "UPDATE dispositivos SET visto_en = datetime('now', '-2 days') WHERE usuario_id = ?",
    )
      .bind(dormido.id)
      .run();
    const cambios = async () =>
      (await w.m.DB.prepare('SELECT total_changes() AS n').first<{ n: number }>())?.n;
    await w.m.llamar('GET', '/datos/admin/versiones-app', undefined, w.admin.token);
    const antes = await cambios();
    const r = await w.m.llamar('GET', '/datos/admin/versiones-app', undefined, w.admin.token);
    expect(await cambios()).toBe(antes);
    const driver = r.datos.apps.find((a: { app: string }) => a.app === 'repartidor');
    expect(driver.telefonos).toEqual([
      { plataforma: 'android', version: NUEVA, cuantos: 1 },
      { plataforma: 'android', version: VIEJA, cuantos: 3 },
    ]);
    expect(driver.conectados).toEqual([
      { version: NUEVA, cuantos: 1 },
      { version: VIEJA, cuantos: 2 },
    ]);
  });

  it('una mínima que deja atrás a conectados, o una crítica, no se guarda sin confirmar', async () => {
    const w = await viajes();
    const sinNadie = await w.minima(false, false);
    expect(sinNadie.estado).toBe(200); // no deja atrás a nadie
    await w.m.DB.prepare('DELETE FROM versiones_app').run();
    await w.conductor(VIEJA);
    const no = await w.minima(false, false);
    expect(no.estado).toBe(409);
    expect(no.datos.codigo).toBe('confirmar_minima');
    expect((await w.m.llamar('GET', '/datos/version-app/repartidor')).datos.minima).toBeNull();
    expect((await w.minima(false, true)).estado).toBe(200);
    expect((await w.minima(true, false)).estado).toBe(409);
    expect((await w.minima(true, true)).estado).toBe(200);
  });

  it('guardar la misma mínima sin marcar no quita la crítica; dejarla vacía pide confirmar', async () => {
    const w = await viajes();
    const critica = async () =>
      (await w.m.llamar('GET', '/datos/version-app/repartidor')).datos.critica;
    await w.minima(true);
    expect((await w.minima(false)).estado).toBe(200);
    expect(await critica()).toBe(NUEVA);
    const guardar = (minima: string | null, confirmar: boolean) =>
      w.m.llamar(
        'PUT',
        '/datos/admin/versiones-app',
        { app: 'repartidor', ultima: NUEVA, minima, confirmar },
        w.admin.token,
      );
    for (const m0 of [null, VIEJA]) {
      const no = await guardar(m0, false);
      expect(no.estado).toBe(409);
      expect(no.datos.codigo).toBe('confirmar_minima');
      expect(await critica()).toBe(NUEVA);
    }
    expect((await guardar(null, true)).estado).toBe(200);
    expect(await critica()).toBeNull();
    expect((await guardar(null, false)).estado).toBe(200);
  });
});

describe('C-ACTUALIZAR-COMO-LOS-GRANDES · la variable APP_VERSION_MINIMA', () => {
  const VARIABLE = { APP_VERSION_MINIMA: `repartidor=${NUEVA},cliente=0.2.0` };

  it('no corta a un conductor conectado ni con un viaje en curso; al desconectado, sí', async () => {
    const w = await viajes(VARIABLE);
    const c = await w.conductor(VIEJA);
    const pedir = async () =>
      (await w.m.llamar('GET', '/datos/cuentas/yo', undefined, c.token, cabecera(VIEJA))).estado;
    expect(await pedir()).toBe(200);
    expect((await conductoresConAppVieja(w.m.DB, w.env)).size).toBe(0);
    const id = await w.pedirViaje();
    expect(await c.paso(id, 'aceptar')).toBe(200);
    await w.m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(c.id)
      .run();
    expect(await pedir()).toBe(200);
    await w.m.DB.prepare('DELETE FROM conductor_ocupacion').run();
    expect(await pedir()).toBe(200); // recién desconectado: el mismo turno
    await w.hace(c.id, 24 * 60);
    expect(await pedir()).toBe(426);
    // La pregunta de la pantalla de actualizar siempre contesta (si no, nunca sabría que puede salir).
    const s = await w.m.llamar(
      'GET',
      '/datos/conductor/trabajo-en-curso',
      undefined,
      c.token,
      cabecera(VIEJA),
    );
    expect(s.estado).toBe(200);
  });

  it('no corta a un pasajero en pleno viaje; sin sesión, sí', async () => {
    const w = await viajes(VARIABLE);
    const c = await w.conductor(NUEVA);
    const id = await w.pedirViaje();
    expect(await c.paso(id, 'aceptar')).toBe(200);
    const cliente = await w.m.DB.prepare('SELECT cliente_id AS id FROM operaciones WHERE id = ?')
      .bind(id)
      .first<{ id: string }>();
    const { trabajaConLaApp } = await import('./appVieja');
    expect(await trabajaConLaApp(w.m.DB, 'cliente', cliente!.id)).toBe(true);
    const r = await app.request(
      '/datos/cuentas/yo',
      { headers: { 'x-tumbite-app': 'cliente/0.1.0 android' } },
      w.env as never,
    );
    expect(r.status).toBe(426);
  });

  it('el aviso «actualiza» por WhatsApp solo va a quien la versión frena de verdad', async () => {
    const w = await viajes();
    const c = await w.conductor(VIEJA);
    await w.m.DB.prepare(
      "INSERT INTO rastro_cuenta (usuario_id, tipo, app, version, plataforma) VALUES (?, 'entrada', 'repartidor', ?, 'android')",
    )
      .bind(c.id, VIEJA)
      .run();
    // Sin la variable: manda la mínima de Configuración.
    await w.minima();
    expect(await laVersionLoFrena(w.env, w.m.DB, c.id)).toBe(false); // conectado: no lo frena
    await w.conectar(c.token, false);
    expect(await laVersionLoFrena(w.env, w.m.DB, c.id)).toBe(false); // recién salió: puede volver
    await w.hace(c.id, 24 * 60);
    expect(await laVersionLoFrena(w.env, w.m.DB, c.id)).toBe(true);
    await w.m.DB.prepare('UPDATE repartidores SET conectado = 1 WHERE usuario_id = ?')
      .bind(c.id)
      .run();
    await w.minima(true);
    expect(await laVersionLoFrena(w.env, w.m.DB, c.id)).toBe(true); // crítica: conectado también
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import {
  PAUSA_ENTRE_TANDAS_MS,
  TANDA_PRUEBA,
  TOPE_DESPERTAR_POR_MINUTO,
  drenarPruebasTimbre,
  lanzarPruebaTimbre,
  olvidarListaPruebaTimbre,
  resultadoPruebaTimbre,
} from './pruebaTimbre';

/**
 * C-PRUEBA-TIMBRE-TANDAS (17 dic 2026, emergencia de Gerencia): «Probar timbre de la zona» mandó una
 * prueba a 84 conductores de El Vigía (Moto) y otra a 24 (Carro) en un solo golpe, y la base de
 * producción dio 128 y 118 errores «D1 DB is overloaded» (ubicación y saldo de los conductores,
 * registro de dispositivos): cada aviso despierta la app del conductor y los celulares pegaron todos
 * en el mismo segundo. Valencia tiene unos 316. Lo que no se puede romper:
 * - la prueba sale en tandas de `TANDA_PRUEBA` con `PAUSA_ENTRE_TANDAS_MS` entre una y otra;
 * - en ningún momento, entre dos pausas, se escribe más de lo que cabe en una tanda (con 300 conductores);
 * - mientras no le toca su tanda, la prueba no existe para la app del conductor;
 * - dos peticiones a la vez nunca mandan dos veces lo mismo;
 * - la pantalla lee la lista pesada de conductores con calma.
 */
const ZONA = 'US-FL-MIAMI';
const AQUI = { lat: 25.7617, lng: -80.1918 };
const TARIFA = { base: 300, porKm: 120, porMinuto: 25, minimo: 800, cargoCancelacion: 500 };
/**
 * Lo máximo que una tanda escribe: reclamar (tanda) + estado (tanda) + recibos de Expo (tanda) + el aviso
 * guardado para la campana del conductor (tanda) y un margen. Las 100 tandas juntas serían 300 por cuatro.
 */
const ESCRITURAS_POR_TANDA = TANDA_PRUEBA * 5;

afterEach(() => {
  vi.unstubAllGlobals();
  olvidarListaPruebaTimbre();
});

function capturarAvisos() {
  const avisos: { to: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const cuerpo = JSON.parse(String(init?.body)) as { to: string }[];
      avisos.push(...cuerpo);
      return new Response(
        JSON.stringify({
          data: cuerpo.map((_, i) => ({ status: 'ok', id: `t-${avisos.length}-${i}` })),
        }),
        { status: 200 },
      );
    }
    return new Response('{}', { status: 200 });
  });
  return avisos;
}

/** Una ciudad con `n` conductores de Moto (uno de verdad y el resto clonados con SQL, para que sea rápido). */
async function ciudad(n: number) {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.llamar('PUT', '/datos/admin/servicios/moto', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/moto/zonas/${ZONA}`,
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio: 'moto', zona: ZONA, tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  const primero = await conductorDeMoto(m, AQUI);
  await m.DB.prepare(
    "INSERT INTO dispositivos (token, usuario_id, plataforma, idioma, app, version, capacidades) VALUES (?, ?, 'android', 'es', 'repartidor', '27.0.0', 'ofertas-bucle')",
  )
    .bind(`ExponentPushToken[${primero.id}]`, primero.id)
    .run();
  const ids = [primero.id];
  for (let desde = 1; desde < n; desde += 50) {
    const lote: D1PreparedStatement[] = [];
    for (let i = desde; i < Math.min(n, desde + 50); i++) {
      const id = `clon-${i}`;
      ids.push(id);
      const q = (sql: string, ...v: unknown[]) => m.DB.prepare(sql).bind(...v);
      lote.push(
        q(
          "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, ?, 'repartidor', 'x')",
          id,
          `${id}@prueba.test`,
          `Conductor ${String(i).padStart(3, '0')}`,
        ),
        q(
          "INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES (?, 1, ?, ?, datetime('now'), ?)",
          id,
          AQUI.lat,
          AQUI.lng,
          ZONA,
        ),
        q(
          "INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES (?, 'moto', 1)",
          id,
        ),
        q(
          "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en) VALUES (?, 'moto', 'aprobada', ?, datetime('now'))",
          id,
          admin.id,
        ),
        q(
          "INSERT INTO dispositivos (token, usuario_id, plataforma, idioma, app, version, capacidades) VALUES (?, ?, 'android', 'es', 'repartidor', '27.0.0', 'ofertas-bucle')",
          `ExponentPushToken[${id}]`,
          id,
        ),
      );
    }
    await m.DB.batch(lote);
  }
  return { m, admin, ids };
}

/** La base con un contador de escrituras: cada INSERT/UPDATE/DELETE preparado y cada lote cuentan. */
function contada(db: D1Database, cuenta: { n: number; maxLote?: number }) {
  return new Proxy(db, {
    get(base, prop, rec) {
      if (prop === 'prepare')
        return (sql: string) => {
          if (/^\s*(INSERT|UPDATE|DELETE)/i.test(sql))
            // Un UPDATE ... RETURNING con LIMIT toca a toda una tanda.
            cuenta.n += /RETURNING/i.test(sql) ? TANDA_PRUEBA : 1;
          return base.prepare(sql);
        };
      if (prop === 'batch')
        return (sentencias: D1PreparedStatement[]) => {
          // Cada sentencia de un lote ya se contó al prepararla; el lote solo se mide aparte.
          cuenta.maxLote = Math.max(cuenta.maxLote ?? 0, sentencias.length);
          return base.batch(sentencias);
        };
      const v = Reflect.get(base, prop, rec);
      return typeof v === 'function' ? v.bind(base) : v;
    },
  }) as D1Database;
}

describe('C-PRUEBA-TIMBRE-TANDAS: la prueba sale en tandas pequeñas y espaciadas', () => {
  it('con 300 conductores: tandas de 3 cada 6 s (30 por minuto), una pausa entre tandas y nunca más escrituras juntas que las de una tanda', async () => {
    const e = await ciudad(300);
    const avisos = capturarAvisos();
    const cuenta: { n: number; maxLote?: number } = { n: 0 };
    const db = contada(e.m.DB, cuenta);

    const envio = await lanzarPruebaTimbre(db, {
      zonaId: ZONA,
      servicio: 'moto',
      modo: 'todos',
      porId: e.admin.id,
    });
    expect(envio.enviadas).toBe(300);
    // Anotar a los 300 no manda ningún aviso: la gente queda «en cola».
    expect(avisos).toHaveLength(0);

    // Las escrituras que cuestan anotarlos también van en tandas (nunca los 300 de un golpe).
    expect(cuenta.maxLote).toBeLessThanOrEqual(TANDA_PRUEBA);

    const escrituraEntrePausas: number[] = [];
    const pausas: number[] = [];
    cuenta.n = 0;
    cuenta.maxLote = 0;
    const r = await drenarPruebasTimbre({} as never, db, {
      zonaId: ZONA,
      servicio: 'moto',
      pais: 'US',
      presupuestoMs: 10 * 60_000,
      esperar: async (ms) => {
        pausas.push(ms);
        escrituraEntrePausas.push(cuenta.n);
        // Pasa el tiempo de la pausa (así la guardia de ritmo se ejerce de verdad en cada tanda).
        await e.m.DB.prepare(
          "UPDATE pruebas_timbre SET creada_en = datetime('now', '-10 seconds') WHERE aviso_estado <> 'pendiente'",
        ).run();
        cuenta.n = 0;
      },
    });
    escrituraEntrePausas.push(cuenta.n);

    expect(r.enviadas).toBe(300);
    expect(r.restantes).toBe(0);
    expect(avisos).toHaveLength(300);
    expect(new Set(avisos.map((x) => x.to)).size).toBe(300);
    // 300 / 3 = 100 tandas, 99 pausas de 6 segundos: 30 conductores por minuto, nunca más.
    expect(TOPE_DESPERTAR_POR_MINUTO).toBeLessThanOrEqual(30);
    expect((TANDA_PRUEBA * 60_000) / PAUSA_ENTRE_TANDAS_MS).toBeLessThanOrEqual(30);
    expect(r.tandas).toBe(Math.ceil(300 / TANDA_PRUEBA));
    expect(pausas).toHaveLength(Math.ceil(300 / TANDA_PRUEBA) - 1);
    expect(new Set(pausas)).toEqual(new Set([PAUSA_ENTRE_TANDAS_MS]));
    // Lo que se escribe entre una pausa y la siguiente cabe en UNA tanda, no en las 100.
    expect(Math.max(...escrituraEntrePausas)).toBeLessThanOrEqual(ESCRITURAS_POR_TANDA);
    expect(cuenta.maxLote).toBeLessThanOrEqual(ESCRITURAS_POR_TANDA);
  }, 120_000);

  it('mientras no le toca su tanda, la prueba no existe para la app del conductor', async () => {
    const e = await ciudad(40);
    capturarAvisos();
    await lanzarPruebaTimbre(e.m.DB, {
      zonaId: ZONA,
      servicio: 'moto',
      modo: 'todos',
      porId: e.admin.id,
    });
    const { results: abiertas } = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM pruebas_timbre WHERE respuesta IS NULL AND expira_en > datetime('now')",
    ).all<{ n: number }>();
    expect(abiertas?.[0]?.n).toBe(0);
    // Una sola tanda (presupuesto 0): solo esos pasan a estar abiertos; el resto sigue en cola.
    const r = await drenarPruebasTimbre({} as never, e.m.DB, {
      zonaId: ZONA,
      servicio: 'moto',
      pais: 'US',
      presupuestoMs: 0,
      esperar: async () => undefined,
      guardiaMs: 0,
    });
    expect(r).toMatchObject({ enviadas: TANDA_PRUEBA, tandas: 1, restantes: 40 - TANDA_PRUEBA });
    const { results: ahoraAbiertas } = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM pruebas_timbre WHERE respuesta IS NULL AND expira_en > datetime('now')",
    ).all<{ n: number }>();
    expect(ahoraAbiertas?.[0]?.n).toBe(TANDA_PRUEBA);
    const res = await resultadoPruebaTimbre(e.m.DB, ZONA, 'moto');
    expect(res.resumen.enCola).toBe(40 - TANDA_PRUEBA);
    expect(res.trabajando).toBe(true);
  });

  it('dos peticiones a la vez nunca mandan la misma prueba dos veces', async () => {
    const e = await ciudad(20);
    const avisos = capturarAvisos();
    await lanzarPruebaTimbre(e.m.DB, {
      zonaId: ZONA,
      servicio: 'moto',
      modo: 'todos',
      porId: e.admin.id,
    });
    const una = () =>
      drenarPruebasTimbre({} as never, e.m.DB, {
        zonaId: ZONA,
        servicio: 'moto',
        pais: 'US',
        esperar: async () => undefined,
        guardiaMs: 0,
      });
    const [a, b] = await Promise.all([una(), una()]);
    expect(a.enviadas + b.enviadas).toBe(20);
    expect(avisos).toHaveLength(20);
    expect(new Set(avisos.map((x) => x.to)).size).toBe(20);
  });

  it('el botón no vuelve a anotar a quien sigue en cola, y «continuar» manda lo que faltó', async () => {
    const e = await ciudad(4);
    const avisos = capturarAvisos();
    const probar = (modo: string) =>
      e.m.llamar(
        'POST',
        '/datos/admin/prueba-timbre',
        { zona: ZONA, servicio: 'moto', modo },
        e.admin.token,
      );
    await lanzarPruebaTimbre(e.m.DB, {
      zonaId: ZONA,
      servicio: 'moto',
      modo: 'todos',
      porId: e.admin.id,
    });
    await drenarPruebasTimbre({} as never, e.m.DB, {
      zonaId: ZONA,
      servicio: 'moto',
      pais: 'US',
      presupuestoMs: 0,
      esperar: async () => undefined,
      guardiaMs: 0,
    });
    expect(avisos).toHaveLength(TANDA_PRUEBA);
    // Un segundo clic en «Probar» no duplica a nadie (los que esperan su turno cuentan como abiertos).
    const doble = await probar('todos');
    expect(doble.estado).toBe(200);
    expect(doble.datos.enviadas).toBe(0);
    // Pasan unos segundos (la guardia de ritmo deja salir la siguiente tanda).
    await e.m.DB.prepare(
      "UPDATE pruebas_timbre SET creada_en = datetime('now', '-10 seconds') WHERE aviso_estado <> 'pendiente'",
    ).run();
    // «Continuar» (lo pide la pantalla) manda a los que faltaban.
    const sigue = await probar('continuar');
    expect(sigue.estado).toBe(200);
    expect(avisos).toHaveLength(4);
    expect(new Set(avisos.map((x) => x.to)).size).toBe(4);
    expect(sigue.datos.resumen.enCola).toBe(0);
  });

  it('la guardia de ritmo: si algo salió hace menos de 5 s, ninguna petición reclama otra tanda', async () => {
    const e = await ciudad(10);
    const avisos = capturarAvisos();
    await lanzarPruebaTimbre(e.m.DB, {
      zonaId: ZONA,
      servicio: 'moto',
      modo: 'todos',
      porId: e.admin.id,
    });
    const una = () =>
      drenarPruebasTimbre({} as never, e.m.DB, {
        zonaId: ZONA,
        servicio: 'moto',
        pais: 'US',
        presupuestoMs: 0,
        esperar: async () => undefined,
      });
    const primera = await una();
    expect(primera.enviadas).toBe(TANDA_PRUEBA);
    // Una segunda pantalla (u otra pasada) justo después: la guardia la frena, el ritmo no se duplica.
    const segunda = await una();
    expect(segunda.enviadas).toBe(0);
    expect(segunda.restantes).toBe(10 - TANDA_PRUEBA);
    expect(avisos).toHaveLength(TANDA_PRUEBA);
    await e.m.DB.prepare(
      "UPDATE pruebas_timbre SET creada_en = datetime('now', '-10 seconds') WHERE aviso_estado <> 'pendiente'",
    ).run();
    const tercera = await una();
    expect(tercera.enviadas).toBe(TANDA_PRUEBA);
  });

  it('una prueba que esperó más de 40 minutos en la cola ya no se manda', async () => {
    const e = await ciudad(3);
    const avisos = capturarAvisos();
    await lanzarPruebaTimbre(e.m.DB, {
      zonaId: ZONA,
      servicio: 'moto',
      modo: 'todos',
      porId: e.admin.id,
    });
    await e.m.DB.prepare(
      "UPDATE pruebas_timbre SET creada_en = datetime('now', '-41 minutes') WHERE aviso_estado = 'pendiente'",
    ).run();
    const r = await drenarPruebasTimbre({} as never, e.m.DB, {
      zonaId: ZONA,
      servicio: 'moto',
      pais: 'US',
      esperar: async () => undefined,
      guardiaMs: 0,
    });
    expect(r.enviadas).toBe(0);
    expect(avisos).toHaveLength(0);
    const { results } = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM pruebas_timbre WHERE aviso_estado = 'no_enviado'",
    ).all<{ n: number }>();
    expect(results?.[0]?.n).toBe(3);
  });

  it('la pantalla pide la lista pesada con calma: la segunda lectura «ligera» sale de memoria', async () => {
    const e = await ciudad(5);
    olvidarListaPruebaTimbre();
    const primera = await resultadoPruebaTimbre(e.m.DB, ZONA, 'moto', { ligero: true });
    expect(primera.resumen.total).toBe(5);
    // Un conductor nuevo no sale en la siguiente lectura ligera (todavía vale la de memoria)…
    await e.m.DB.batch([
      e.m.DB.prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES ('nuevo-1', 'nuevo-1@prueba.test', 'Nuevo', 'repartidor', 'x')",
      ),
      e.m.DB.prepare(
        "INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES ('nuevo-1', 1, 25.7, -80.1, datetime('now'), ?)",
      ).bind(ZONA),
      e.m.DB.prepare(
        "INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES ('nuevo-1', 'moto', 1)",
      ),
      e.m.DB.prepare(
        "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en) VALUES ('nuevo-1', 'moto', 'aprobada', ?, datetime('now'))",
      ).bind(e.admin.id),
    ]);
    const segunda = await resultadoPruebaTimbre(e.m.DB, ZONA, 'moto', { ligero: true });
    expect(segunda.resumen.total).toBe(5);
    // …pero lo de ahora (quién confirmó) siempre es fresco y una lectura normal vuelve a mirar.
    const fresca = await resultadoPruebaTimbre(e.m.DB, ZONA, 'moto');
    expect(fresca.resumen.total).toBe(6);
  });
});

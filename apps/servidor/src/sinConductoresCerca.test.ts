import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { repartirOperaciones } from './operaciones';
import {
  POR_TANDA,
  esVersionViejaDriver,
  kmAproximado,
  llamarConductoresCerca,
  textoClienteCerca,
  vueltaAvisame,
} from './sinConductoresCerca';
import { AVISO, plantillaAviso } from './whatsappPlantillasAvisos';

/**
 * C-SIN-CONDUCTORES-CERCA (6 dic 2026, emergencia de Gerencia) — todos los países. 19 de 22 viajes de
 * Moto y Carro en producción los canceló el pasajero porque no había conductores conectados cerca y
 * su pantalla solo decía «Buscando conductor». Comprobado en ROJO: sin el campo de la cotización, sin
 * la verdad a los 60 segundos, sin el llamado de Camila de 5 en 5, sin el tope de 30 minutos y sin el
 * texto del instalador viejo, estas pruebas fallan.
 */
afterEach(() => vi.unstubAllGlobals());

const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const PLAY = 'https://play.google.com/store/apps/details?id=com.windoce.tumbite.driver';

function sinExpo() {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const n = (JSON.parse(String(init?.body)) as unknown[]).length;
      return new Response(
        JSON.stringify({ data: Array.from({ length: n }, () => ({ status: 'ok' })) }),
        { status: 200 },
      );
    }
    return new Response('{}', { status: 200 });
  });
}

type M = ReturnType<typeof mundo>;

/** Un conductor de carro de Miami aprobado, DESCONECTADO, con su última ubicación a `km` al norte. */
async function desconectado(m: M, km: number, real = true) {
  const c = await conductorDeMoto(
    m,
    { lat: ORIGEN.lat + km / 111, lng: ORIGEN.lng },
    'US-FL-MIAMI',
    'carro',
  );
  await m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?').bind(c.id).run();
  if (real)
    await m.DB.prepare('UPDATE usuarios SET correo = ? WHERE id = ?')
      .bind(`conductor-${c.id.slice(0, 8)}@correo-real.net`, c.id)
      .run();
  return { ...c, km };
}

async function escenario() {
  sinExpo();
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  await m.llamar('PUT', '/datos/admin/servicios/carro', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    '/datos/admin/servicios/carro/zonas/US-FL-MIAMI',
    { estado: 'disponible' },
    admin.token,
  );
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
  const cotizar = (quien = cliente) =>
    m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
      quien.token,
    );
  const pedir = async (quien = cliente) => {
    const cot = await cotizar(quien);
    expect(cot.estado).toBe(201);
    const v = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      quien.token,
    );
    expect(v.estado).toBe(201);
    return v.datos.viaje.id as string;
  };
  let n = 0;
  const cancelar = async (id: string, quien = cliente) =>
    (
      await m.crudo(`/datos/viajes/${id}/cancelar`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${quien.token}`,
          'content-type': 'application/json',
          'idempotency-key': `cancelar-sin-conductores-${++n}`,
        },
        body: '{}',
      })
    ).status;
  const abrirMoto = async () => {
    await m.llamar('PUT', '/datos/admin/servicios/moto', { estado: 'disponible' }, admin.token);
    await m.llamar(
      'PUT',
      '/datos/admin/servicios/moto/zonas/US-FL-MIAMI',
      { estado: 'disponible' },
      admin.token,
    );
  };
  const llamados = async (op: string) =>
    (
      await m.DB.prepare(
        'SELECT conductor_id, tanda, canal FROM llamados_cliente_cerca WHERE operacion_id = ? ORDER BY tanda, km',
      )
        .bind(op)
        .all<{ conductor_id: string; tanda: number; canal: string | null }>()
    ).results;
  /** Pasa el tiempo: lo ya llamado de ese viaje queda `s` segundos atrás. */
  const atras = (s: number) =>
    m.DB.prepare('UPDATE llamados_cliente_cerca SET creado_en = datetime(creado_en, ?)')
      .bind(`-${s} seconds`)
      .run();
  return { m, admin, cliente, cotizar, pedir, llamados, atras, cancelar, abrirMoto };
}

describe('C-SIN-CONDUCTORES-CERCA · el pasajero sabe antes de pedir', () => {
  it('la cotización dice que no hay conductores de carro cerca y sugiere Moto solo si de Moto sí hay', async () => {
    const { m, cotizar, abrirMoto } = await escenario();
    await abrirMoto();
    await desconectado(m, 2);
    const sinNadie = await cotizar();
    expect(sinNadie.estado).toBe(201);
    expect(sinNadie.datos.cotizacion.conductoresCerca).toEqual({ hay: false, otro: null });
    // Un Motodriver conectado a 1 km: sugiere Moto.
    await conductorDeMoto(m, { lat: ORIGEN.lat + 0.009, lng: ORIGEN.lng }, 'US-FL-MIAMI', 'moto');
    expect((await cotizar()).datos.cotizacion.conductoresCerca).toEqual({
      hay: false,
      otro: 'moto',
    });
    // Un conductor de carro conectado a 3 km: ya hay.
    await conductorDeMoto(m, { lat: ORIGEN.lat + 0.027, lng: ORIGEN.lng }, 'US-FL-MIAMI', 'carro');
    expect((await cotizar()).datos.cotizacion.conductoresCerca).toEqual({ hay: true, otro: null });
  });

  it('con ubicación vieja (más de 2 minutos) o a más de 15 km, no cuenta como cerca', async () => {
    const { m, cotizar } = await escenario();
    const lejos = await conductorDeMoto(
      m,
      { lat: ORIGEN.lat + 20 / 111, lng: ORIGEN.lng },
      'US-FL-MIAMI',
      'carro',
    );
    expect((await cotizar()).datos.cotizacion.conductoresCerca.hay).toBe(false);
    await m.DB.prepare(
      "UPDATE repartidores SET lat = ?, ubicacion_en = datetime('now', '-3 minutes') WHERE usuario_id = ?",
    )
      .bind(ORIGEN.lat, lejos.id)
      .run();
    expect((await cotizar()).datos.cotizacion.conductoresCerca.hay).toBe(false);
  });

  it('«Avísame cuando haya uno» avisa UNA vez por la app cuando aparece uno cerca', async () => {
    const { m, cliente } = await escenario();
    const r = await m.llamar(
      'POST',
      '/datos/viajes/avisame',
      { servicio: 'carro', origen: { lat: ORIGEN.lat, lng: ORIGEN.lng } },
      cliente.token,
    );
    expect(r.estado).toBe(201);
    expect(await vueltaAvisame({} as never, m.DB)).toBe(0);
    await conductorDeMoto(m, { lat: ORIGEN.lat + 0.009, lng: ORIGEN.lng }, 'US-FL-MIAMI', 'carro');
    expect(await vueltaAvisame({} as never, m.DB)).toBe(1);
    expect(await vueltaAvisame({} as never, m.DB)).toBe(0);
    // Caduca: una petición vencida no avisa.
    await m.llamar(
      'POST',
      '/datos/viajes/avisame',
      { servicio: 'carro', origen: { lat: ORIGEN.lat, lng: ORIGEN.lng } },
      cliente.token,
    );
    await m.DB.prepare(
      "UPDATE avisame_conductor SET vence_en = datetime('now', '-1 minute')",
    ).run();
    expect(await vueltaAvisame({} as never, m.DB)).toBe(0);
  });

  it('a los 60 segundos sin que nadie reciba la oferta, el viaje lo dice (antes no)', async () => {
    const { m, cliente, pedir } = await escenario();
    const id = await pedir();
    const ver = async () =>
      (await m.llamar('GET', `/datos/viajes/${id}`, undefined, cliente.token)).datos.viaje
        .sinConductoresCerca;
    expect(await ver()).toBe(false);
    await m.DB.prepare(
      "UPDATE operaciones SET creado_en = datetime('now', '-61 seconds') WHERE id = ?",
    )
      .bind(id)
      .run();
    await m.DB.prepare(
      "UPDATE eventos_operacion SET creado_en = datetime('now', '-61 seconds') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    expect(await ver()).toBe(true);
    const actual = await m.llamar('GET', '/datos/viajes/actual', undefined, cliente.token);
    expect(actual.datos.viaje.sinConductoresCerca).toBe(true);
  });
});

describe('C-SIN-CONDUCTORES-CERCA · Camila llama a los desconectados más cercanos', () => {
  it('de 5 en 5 por cercanía; cada 60 segundos los 5 siguientes; para al cancelarse', async () => {
    const { m, pedir, llamados, atras, cancelar } = await escenario();
    // C-RADIO-OFERTA-PRECIO: todos dentro del tope del viaje (unos 7 km de largo, Carro): Camila no
    // llama a nadie más lejos (lo prueba radioOferta.test.ts).
    const kms = [4.5, 1, 3.5, 1.5, 5.5, 2.5, 1.2, 4, 2, 3, 5, 6];
    const cond = [];
    for (const km of kms) cond.push(await desconectado(m, km));
    const porKm = [...cond].sort((a, b) => a.km - b.km).map((c) => c.id);
    // Cuentas de prueba (correo de ejemplo) y de prueba marcada: nunca.
    const ejemplo = await desconectado(m, 0.5, false);
    const deprueba = await desconectado(m, 0.6);
    await m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(deprueba.id).run();
    // Quien lo apagó en su perfil, tampoco.
    const baja = await desconectado(m, 0.7);
    await m.DB.prepare('INSERT INTO llamados_bajas (usuario_id) VALUES (?)').bind(baja.id).run();

    const id = await pedir(); // pedir mueve el despacho: primera tanda.
    let l = await llamados(id);
    expect(l.map((x) => x.conductor_id)).toEqual(porKm.slice(0, POR_TANDA));
    expect(l.every((x) => x.tanda === 1)).toBe(true);
    // Antes de 60 segundos, ninguna tanda nueva.
    await repartirOperaciones({ DB: m.DB, ...m.extra } as never, m.DB);
    expect(await llamados(id)).toHaveLength(POR_TANDA);
    await atras(61);
    await repartirOperaciones({ DB: m.DB, ...m.extra } as never, m.DB);
    l = await llamados(id);
    expect(l.map((x) => x.conductor_id)).toEqual(porKm.slice(0, 2 * POR_TANDA));
    expect(l.filter((x) => x.tanda === 2)).toHaveLength(POR_TANDA);
    for (const x of [ejemplo, deprueba, baja])
      expect(l.some((y) => y.conductor_id === x.id)).toBe(false);
    // Sin avisos de Driver activos va por WhatsApp; sin Meta queda el motivo (nunca en silencio).
    expect(l.every((x) => x.canal === 'whatsapp:sin_meta')).toBe(true);
    // El texto de Camila, con los km de cada uno (en la campana del conductor).
    const aviso = await m.DB.prepare(
      "SELECT cuerpo_es, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND json_extract(datos_json, '$.tipo') = 'cliente_cerca'",
    )
      .bind(porKm[0])
      .first<{ cuerpo_es: string; cuerpo_en: string }>();
    expect(aviso?.cuerpo_es).toBe(
      'Camila de Divoox: hay un cliente esperando un viaje cerca de ti, a unos 1 km. Abre Divoox Driver y conéctate para recibirlo.',
    );
    expect(aviso?.cuerpo_en).toBe(
      'Camila from Divoox: a rider is waiting for a trip near you, about 1 km away. Open Divoox Driver and go online to get it.',
    );
    // Cancelado, se para.
    expect(await cancelar(id)).toBe(200);
    await atras(61);
    await repartirOperaciones({ DB: m.DB, ...m.extra } as never, m.DB);
    expect(await llamados(id)).toHaveLength(2 * POR_TANDA);
  });

  it('con avisos de Driver activos va por la app; nunca dos veces en 30 minutos al mismo conductor', async () => {
    const { m, pedir, llamados, atras, cancelar } = await escenario();
    const cond = [];
    for (const km of [1, 2, 3, 4, 5, 6, 7]) cond.push(await desconectado(m, km));
    await m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, app) VALUES ('ExponentPushToken[cerca]', ?, 'android', 'repartidor')",
    )
      .bind(cond[0]!.id)
      .run();
    const primero = await pedir();
    const l1 = await llamados(primero);
    expect(l1).toHaveLength(5);
    expect(l1[0]?.canal).toBe('app');
    expect(await cancelar(primero)).toBe(200);
    // Otro pasajero pide al rato: los 5 ya llamados (hace menos de 30 minutos) no se repiten.
    await atras(10 * 60);
    const otra = await m.cuenta('cliente', 'Otra Pasajera');
    const segundo = await pedir(otra);
    expect(await cancelar(segundo, otra)).toBe(200);
    expect((await llamados(segundo)).map((x) => x.conductor_id)).toEqual([
      cond[5]!.id,
      cond[6]!.id,
    ]);
    // Pasados los 30 minutos, vuelven a poder recibirlo (para un viaje nuevo).
    await atras(21 * 60);
    const tercera = await m.cuenta('cliente', 'Tercera Pasajera');
    const tercero = await pedir(tercera);
    expect((await llamados(tercero)).map((x) => x.conductor_id)).toEqual(
      cond.slice(0, 5).map((c) => c.id),
    );
  });

  it('la misma regla de saldo del despacho: sin saldo para la comisión, no se llama', async () => {
    const { m } = await escenario();
    await desconectado(m, 1);
    await desconectado(m, 2);
    const base = {
      servicioId: 'carro',
      zonaId: 'US-FL-MIAMI',
      lat: ORIGEN.lat,
      lng: ORIGEN.lng,
      pais: 'US',
      moneda: 'USD',
    };
    expect(
      await llamarConductoresCerca(undefined, m.DB, { ...base, id: 'op-x', comision: 150 }),
    ).toBe(0);
    expect(
      await llamarConductoresCerca(undefined, m.DB, { ...base, id: 'op-y', comision: 0 }),
    ).toBe(2);
  });

  it('el instalador viejo de Driver recibe además el pedido de actualizar desde Play Store', async () => {
    const { m, pedir } = await escenario();
    const viejo = await desconectado(m, 1);
    await m.DB.prepare(
      "INSERT INTO rastro_cuenta (usuario_id, tipo, app, version) VALUES (?, 'entrada', 'repartidor', '0.1.0')",
    )
      .bind(viejo.id)
      .run();
    const nuevo = await desconectado(m, 2);
    await m.DB.prepare(
      "INSERT INTO rastro_cuenta (usuario_id, tipo, app, version) VALUES (?, 'entrada', 'repartidor', '0.1.48')",
    )
      .bind(nuevo.id)
      .run();
    await pedir();
    const texto = async (id: string) =>
      m.DB.prepare(
        "SELECT cuerpo_es, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND json_extract(datos_json, '$.tipo') = 'cliente_cerca'",
      )
        .bind(id)
        .first<{ cuerpo_es: string; cuerpo_en: string }>();
    expect((await texto(viejo.id))?.cuerpo_es).toBe(
      `Camila de Divoox: hay un cliente esperando un viaje cerca de ti, a unos 1 km. Abre Divoox Driver y conéctate para recibirlo. Actualiza Divoox Driver desde Play Store para recibir los viajes aunque la app esté cerrada: ${PLAY}`,
    );
    expect((await texto(viejo.id))?.cuerpo_en).toContain(
      `Update Divoox Driver from the Play Store to get trips even when the app is closed: ${PLAY}`,
    );
    expect((await texto(nuevo.id))?.cuerpo_es).not.toContain('Play Store');
    // Y por WhatsApp, su plantilla propia.
    const wa = await m.DB.prepare('SELECT canal FROM llamados_cliente_cerca WHERE conductor_id = ?')
      .bind(viejo.id)
      .first<{ canal: string }>();
    expect(wa?.canal).toBe('whatsapp:sin_meta');
  });
});

describe('C-SIN-CONDUCTORES-CERCA · textos', () => {
  it('km a un decimal (con coma en español) y entero desde 10 km', () => {
    expect(kmAproximado(2.46, 'es')).toBe('2,5');
    expect(kmAproximado(2.46, 'en')).toBe('2.5');
    expect(kmAproximado(3.02, 'es')).toBe('3');
    expect(kmAproximado(12.6, 'en')).toBe('13');
    expect(kmAproximado(0.01, 'es')).toBe('0,1');
  });

  it('el texto de la app es el de la plantilla de WhatsApp; nunca «asistente virtual» ni «bot»', () => {
    for (const viejo of [false, true])
      for (const i of ['es', 'en'] as const) {
        const t = textoClienteCerca(i, 2.46, viejo);
        const def = plantillaAviso(viejo ? AVISO.clienteCercaActualiza : AVISO.clienteCerca, i);
        expect(t.cuerpo).toBe(def.cuerpo.replace('{{1}}', i === 'es' ? '2,5' : '2.5'));
        expect(t.cuerpo).toMatch(/^Camila (de|from) Divoox: /);
        expect(`${t.titulo} ${t.cuerpo}`).not.toMatch(
          /asistente virtual|virtual assistant|\bbot\b/i,
        );
      }
  });

  it('solo «0.1.0» (sin número de tienda) es el instalador viejo', () => {
    expect(esVersionViejaDriver('0.1.0', 'android')).toBe(true);
    expect(esVersionViejaDriver('0.1.1', 'android')).toBe(false);
    expect(esVersionViejaDriver('0.1.48', 'android')).toBe(false);
    expect(esVersionViejaDriver(null, null)).toBe(false);
  });

  it('las plantillas son IDÉNTICAS a las del guion que las creó en Meta', async () => {
    const { CLIENTE_CERCA } = (await import(
      // @ts-expect-error guion de Node sin tipos
      '../../../scripts/whatsapp/crear-plantillas-cliente-cerca.mjs'
    )) as { CLIENTE_CERCA: { nombre: string; es: string; en_US: string }[] };
    for (const p of CLIENTE_CERCA) {
      expect(plantillaAviso(p.nombre as never, 'es').cuerpo).toBe(p.es);
      expect(plantillaAviso(p.nombre as never, 'en').cuerpo).toBe(p.en_US);
    }
  });
});

describe('C-SIN-CONDUCTORES-CERCA · lee poco con el volumen de un sitio con uso', () => {
  it('cotizar, mirar la búsqueda, el avísame y una tanda del llamado no recorren tablas grandes', async () => {
    const { medidorDeLecturas, sembrarVolumen } = await import('./pruebas/lecturas');
    sinExpo();
    let medidor!: ReturnType<typeof medidorDeLecturas>;
    const m = mundo(
      {},
      { host: 'staging.tumbite.com', envolver: (db) => (medidor = medidorDeLecturas(db)).db },
    );
    await sembrarVolumen(m.DB);
    await m.llamar('GET', '/datos/version');
    const { hayConductorCerca, sinOfertaTodavia } = await import('./sinConductoresCerca');
    const p = { servicioId: 'carro', zonaId: 'US-FL-MIAMI', lat: ORIGEN.lat, lng: ORIGEN.lng };
    const db = medidor.db;
    const r = await medidor.medir(async () => {
      await hayConductorCerca(db, p);
      await sinOfertaTodavia(db, 'op-inexistente');
      await vueltaAvisame(undefined, db);
      await llamarConductoresCerca(undefined, db, {
        ...p,
        id: 'op-volumen',
        servicioId: 'carro',
        pais: 'US',
        moneda: 'USD',
        comision: 0,
      });
    });
    const grandes = r.lecturas
      .filter((x) => x.filas > TOPE_FILAS)
      .map((x) => `${x.filas} filas (${x.escaneos.join(', ')}): ${x.sql}`);
    expect(grandes, grandes.join('\n')).toEqual([]);
  });
});

describe('C-LLAMADO-SOLO-LOS-CERCANOS', () => {
  it('la tanda solo mira si el reparto tomaría a los 40 desconectados más cercanos, nunca a toda la ciudad', async () => {
    const { sembrarVolumen } = await import('./pruebas/lecturas');
    const { CERCANOS_POR_LLAMADO } = await import('./sinConductoresCerca');
    sinExpo();
    // Cada consulta del llamado que pregunta «¿lo tomaría el reparto?» (la vista del reparto, decenas de
    // lecturas por conductor), con los conductores sobre los que corre.
    const aptos: unknown[][] = [];
    let espiada!: D1Database;
    const m = mundo(
      {},
      {
        host: 'staging.tumbite.com',
        envolver: (db) =>
          (espiada = new Proxy(db, {
            get(t, prop) {
              if (prop !== 'prepare') return Reflect.get(t, prop, t) as unknown;
              return (sql: string) => {
                const st = t.prepare(sql);
                if (!sql.includes('de_la_zona')) return st;
                return new Proxy(st, {
                  get(x, q) {
                    if (q !== 'bind') return Reflect.get(x, q, x) as unknown;
                    return (...b: unknown[]) => {
                      aptos.push(b);
                      return x.bind(...b);
                    };
                  },
                });
              };
            },
          })),
      },
    );
    await sembrarVolumen(m.DB);
    await m.llamar('GET', '/datos/version');
    // Cuentas reales (las de ejemplo nunca se llaman): así la tanda llega a mirar a quién llamar.
    await m.DB.prepare(
      "UPDATE usuarios SET correo = replace(correo, '@ejemplo.com', '@correo-real.com') WHERE rol = 'repartidor' AND id LIKE 'vol-u-%'",
    ).run();
    const enLaCiudad = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM repartidores WHERE zona_id = 'US-FL-MIAMI' AND conectado = 0 AND lat IS NOT NULL",
    ).first<{ n: number }>();
    expect(Number(enLaCiudad?.n)).toBeGreaterThan(3 * CERCANOS_POR_LLAMADO);
    await llamarConductoresCerca(undefined, espiada, {
      id: 'op-volumen',
      servicioId: 'carro',
      zonaId: 'US-FL-MIAMI',
      lat: ORIGEN.lat,
      lng: ORIGEN.lng,
      pais: 'US',
      moneda: 'USD',
      comision: 0,
    });
    expect(aptos).toHaveLength(1);
    const lista = aptos[0]!.find((b) => typeof b === 'string' && b.startsWith('['));
    expect(lista, 'la vista del reparto corre sobre toda la ciudad').toBeDefined();
    const ids = JSON.parse(String(lista)) as string[];
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.length).toBeLessThanOrEqual(CERCANOS_POR_LLAMADO);
  });
});

/**
 * Tope de filas por consulta con el volumen de pruebas (unos 500 conductores desconectados en la misma ciudad: 537 filas; sin acotar a la ciudad, 18.696). La tanda
 * del llamado lee los conductores DESCONECTADOS de esa ciudad por índice (nunca la tabla entera de
 * usuarios ni de repartidores), y corre como mucho una vez por minuto por viaje sin a quién ofrecerse.
 */
const TOPE_FILAS = 1_000;

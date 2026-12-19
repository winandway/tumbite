import { afterEach, describe, expect, it, vi } from 'vitest';
import { RADIO_OFERTA_FABRICA, radioDeLaOferta } from '@tumbite/compartido';
import { planApertura } from './zonas/aperturaZona';
import { DATOS_VALENCIA, MODELO_VALENCIA } from './zonas/datosValencia';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { repartirOperaciones } from './operaciones';
import { olvidarRadioOferta } from './radioOferta';

/**
 * C-DESPACHO-POR-RONDAS (17 dic 2026, emergencia de El Vigía, Richard por Gerencia) — todos los países.
 * Un cliente pidió Carro cuatro veces y nadie le respondió, con conductores conectados.
 *
 * Lo medido en producción (solo lectura):
 * - El pedido de las 15:29 (UTC) no recibió ninguna oferta; el de las 15:53 tardó 143 s en recibir la
 *   primera, para un conductor a 0,3 km que llevaba 29 minutos con la app en el fondo y sin mandar
 *   ubicación; el de las 16:08 sí la recibió a los 50 s.
 * - Con el latido de 90 s (C-LATIDO-LIBRE-90S), un conductor libre y quieto llegaba a tener su
 *   ubicación guardada de hasta 143 s de edad: se salía de la ventana de 2 minutos del reparto una vez
 *   por vuelta (medido: 4 de 8 conductores que sí reportaban cruzaron los 120 s en tres minutos).
 * - 4 de 10 conductores de Carro «conectados» tenían la ubicación de más de 2 minutos (uno de 70): el
 *   reparto no los veía y nadie los llamaba.
 * - El radio de la oferta nunca crecía más allá del largo del viaje, por mucho que la búsqueda durara.
 *
 * Qué se hizo: la ventana de ubicación vigente sube a 3 minutos (cubre el latido), la búsqueda se amplía
 * por rondas con el tiempo (la ubicación aceptada y el tope del viaje crecen), primero los de ubicación
 * fresca, y la oferta le llega a quien tiene la app en el fondo por el aviso al celular.
 */
afterEach(() => vi.unstubAllGlobals());

const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
/** Unos 2 km al norte: un viaje corto y barato. */
const CORTO = { lat: ORIGEN.lat + 2 / 111, lng: ORIGEN.lng, direccion: 'Cerca' };

function sinRed() {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const n = (JSON.parse(String(init?.body)) as unknown[]).length;
      return Response.json({ data: Array.from({ length: n }, () => ({ status: 'ok' })) });
    }
    return new Response('{}', { status: 200 });
  });
}

type Servicio = 'moto' | 'carro';

async function escenario(servicio: Servicio = 'moto', valencia = false) {
  sinRed();
  const m = mundo({}, { host: 'staging.tumbite.com' });
  olvidarRadioOferta(m.DB);
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const zona = valencia ? DATOS_VALENCIA.id : 'US-FL-MIAMI';
  const { lat, lng } = DATOS_VALENCIA.salida;
  const origen = valencia ? { ...ORIGEN, lat, lng } : ORIGEN;
  const cerca = valencia ? { ...origen, lat: origen.lat + 2 / 111 } : CORTO;
  if (valencia) {
    // Usar la zona y el polígono oficiales. Tarifas y cuentas son de prueba.
    const pasos = planApertura(DATOS_VALENCIA, {
      modelo: MODELO_VALENCIA,
      columnasTarifa: ['servicio_id'],
    });
    for (const tabla of ['zonas', 'areas']) {
      const paso = pasos.find((p) => p.sql.startsWith(`INSERT OR IGNORE INTO ${tabla} (`));
      if (!paso) throw new Error('Falta la apertura de ' + tabla);
      await m.DB.prepare(paso.sql)
        .bind(...paso.params)
        .run();
    }
  }
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/${servicio}`,
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/${servicio}/zonas/${zona}`,
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio,
      zona,
      tarifa: { base: 100, porKm: 50, porMinuto: 5, minimo: 150 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  /** Un conductor conectado, con ubicación fresca, a `km` al norte de la recogida. */
  const conductorA = (km: number) =>
    conductorDeMoto(m, { lat: origen.lat + km / 111, lng: origen.lng }, zona, servicio);
  const cotizar = (destino = cerca) =>
    m.llamar('POST', '/datos/viajes/cotizar', { servicio, origen, destino }, cliente.token);
  const pedir = async (destino = cerca) => {
    const cot = await cotizar(destino);
    expect(cot.estado).toBe(201);
    const v = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      cliente.token,
    );
    expect(v.estado).toBe(201);
    return v.datos.viaje.id as string;
  };
  const ofertas = async (id: string) =>
    (
      await m.DB.prepare(
        'SELECT conductor_id, km FROM ofertas_operacion WHERE operacion_id = ? ORDER BY creada_en',
      )
        .bind(id)
        .all<{ conductor_id: string; km: number }>()
    ).results;
  /** Pasa el tiempo: el viaje lleva `min` minutos buscando. */
  const buscandoHace = async (id: string, min: number) => {
    await m.DB.prepare('UPDATE operaciones SET creado_en = datetime(creado_en, ?) WHERE id = ?')
      .bind(`-${min} minutes`, id)
      .run();
    await m.DB.prepare(
      "UPDATE eventos_operacion SET creado_en = datetime(creado_en, ?) WHERE operacion_id = ? AND estado_nuevo = 'buscando'",
    )
      .bind(`-${min} minutes`, id)
      .run();
  };
  const repartir = () => repartirOperaciones({ DB: m.DB, ...m.extra } as never, m.DB);
  return { m, origen, admin, cliente, conductorA, cotizar, pedir, ofertas, buscandoHace, repartir };
}

/** Hace `seg` segundos que el conductor mandó su ubicación guardada. */
const ubicadoHace = (m: Awaited<ReturnType<typeof escenario>>['m'], id: string, seg: number) =>
  m.DB.prepare("UPDATE repartidores SET ubicacion_en = datetime('now', ?) WHERE usuario_id = ?")
    .bind(`-${seg} seconds`, id)
    .run();

describe('C-DESPACHO-POR-RONDAS · la ubicación vigente cubre el latido de 90 s', () => {
  it('el conductor libre y quieto, con su ubicación de 150 s (dentro de su latido), recibe la oferta', async () => {
    const { m, conductorA, pedir, ofertas, repartir } = await escenario('carro');
    const quieto = await conductorA(1);
    await ubicadoHace(m, quieto.id, 150);
    const id = await pedir(CORTO);
    await repartir();
    expect((await ofertas(id)).map((o) => o.conductor_id)).toEqual([quieto.id]);
  });
});

describe('C-DESPACHO-POR-RONDAS · el reparto llega al que tiene la app en el fondo', () => {
  it('C-DESPACHO-DIEZ-MINUTOS: ya el primer intento toma al de 8 minutos de ubicación; el de 15 espera a los 3 minutos', async () => {
    const { m, conductorA, pedir, ofertas, buscandoHace, repartir } = await escenario('carro');
    const enElFondo = await conductorA(1);
    await ubicadoHace(m, enElFondo.id, 8 * 60);
    const muyViejo = await conductorA(2);
    await ubicadoHace(m, muyViejo.id, 15 * 60);
    const id = await pedir(CORTO);
    await repartir();
    expect((await ofertas(id)).map((o) => o.conductor_id)).toEqual([enElFondo.id]);
    // La oferta al primero vence sin respuesta; a los 3 minutos ya cuenta también el de 15.
    await m.DB.prepare(
      "UPDATE ofertas_operacion SET estado = 'vencida', expira_en = datetime('now', '-60 seconds') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    await buscandoHace(id, 3);
    await repartir();
    expect((await ofertas(id)).map((o) => o.conductor_id)).toContain(muyViejo.id);
  });

  it('C-DESPACHO-DIEZ-MINUTOS: en el primer intento el fresco va primero aunque el de 8 minutos esté más cerca', async () => {
    const { m, conductorA, pedir, ofertas, repartir } = await escenario('carro');
    const enElFondo = await conductorA(0.5);
    await ubicadoHace(m, enElFondo.id, 8 * 60);
    const fresco = await conductorA(2.5);
    const id = await pedir(CORTO);
    await repartir();
    expect((await ofertas(id)).map((o) => o.conductor_id)[0]).toBe(fresco.id);
  });

  it('el de ubicación fresca va primero aunque el del fondo esté más cerca', async () => {
    const { m, conductorA, pedir, ofertas, buscandoHace, repartir } = await escenario('carro');
    const enElFondo = await conductorA(0.5);
    await ubicadoHace(m, enElFondo.id, 8 * 60);
    const fresco = await conductorA(2.5);
    const id = await pedir(CORTO);
    await buscandoHace(id, 2);
    await repartir();
    expect((await ofertas(id)).map((o) => o.conductor_id)[0]).toBe(fresco.id);
  });

  it('un fantasma de horas (ubicación de 3 horas) nunca recibe la oferta', async () => {
    const { m, conductorA, pedir, ofertas, buscandoHace, repartir } = await escenario('carro');
    const fantasma = await conductorA(1);
    await ubicadoHace(m, fantasma.id, 3 * 3600);
    const id = await pedir(CORTO);
    await buscandoHace(id, 9);
    await repartir();
    expect(await ofertas(id)).toEqual([]);
  });
});

describe('C-DESPACHO-POR-RONDAS · el radio se amplía por rondas hasta el techo', () => {
  it('la regla: tope del viaje al empezar; pasados 2 minutos crece por minuto; nunca pasa del techo', () => {
    const v = { servicio: 'carro', pais: 'VE', kmViaje: 1.5 };
    expect(radioDeLaOferta(RADIO_OFERTA_FABRICA, { ...v, minutosBuscando: 0 })).toEqual({
      radioKm: 4,
      topeKm: 4,
    });
    expect(radioDeLaOferta(RADIO_OFERTA_FABRICA, { ...v, minutosBuscando: 2 }).topeKm).toBe(4);
    // C-RADIO-RAPIDO: crece 6 km por minuto (antes 1): a los 2,5 minutos, 4 + 6 × 0,5 = 7.
    expect(radioDeLaOferta(RADIO_OFERTA_FABRICA, { ...v, minutosBuscando: 2.5 }).topeKm).toBe(7);
    expect(radioDeLaOferta(RADIO_OFERTA_FABRICA, { ...v, minutosBuscando: 60 })).toEqual({
      radioKm: 10,
      topeKm: 10,
    });
  });

  it('un viaje corto de Carro: a 5,5 km no se ofrece al empezar, sí a los 4 minutos; a 12 km nunca', async () => {
    const { conductorA, pedir, ofertas, buscandoHace, repartir } = await escenario('carro');
    const aSeis = await conductorA(5.5);
    await conductorA(12);
    const id = await pedir(CORTO);
    expect(await ofertas(id)).toEqual([]);
    await buscandoHace(id, 4);
    await repartir();
    expect((await ofertas(id)).map((o) => o.conductor_id)).toEqual([aSeis.id]);
    await buscandoHace(id, 9);
    await repartir();
    expect((await ofertas(id)).map((o) => o.conductor_id)).toEqual([aSeis.id]);
  });
});

describe('C-SIN-OFERTA-MOTIVO · queda guardado por qué un pedido no tiene oferta', () => {
  const motivos = (m: Awaited<ReturnType<typeof escenario>>['m'], id: string) =>
    m.DB.prepare(
      "SELECT json_extract(datos_json, '$.motivo') AS motivo, json_extract(datos_json, '$.fueraDelRadio') AS fuera, json_extract(datos_json, '$.candidatos') AS candidatos FROM eventos_operacion WHERE operacion_id = ? AND tipo = 'sin_oferta' ORDER BY id",
    )
      .bind(id)
      .all<{ motivo: string; fuera: number; candidatos: number }>()
      .then((r) => r.results);

  it('sin nadie conectado: «nadie_en_el_radio», una sola vez aunque el reloj pase otra vez', async () => {
    const { m, pedir, repartir } = await escenario('moto');
    const id = await pedir(CORTO);
    await repartir();
    await repartir();
    expect(await motivos(m, id)).toEqual([
      { motivo: 'nadie_en_el_radio', fuera: 0, candidatos: 0 },
    ]);
  });

  it('con un conductor libre pero más lejos que el radio: dice cuántos quedaron fuera', async () => {
    const { m, conductorA, pedir, repartir } = await escenario('moto');
    await conductorA(6);
    const id = await pedir(CORTO);
    await repartir();
    expect(await motivos(m, id)).toEqual([
      { motivo: 'nadie_en_el_radio', fuera: 1, candidatos: 0 },
    ]);
  });

  it('cuando el motivo cambia se guarda el nuevo; cuando hay oferta no se escribe nada', async () => {
    const { m, conductorA, pedir, ofertas, repartir } = await escenario('moto');
    const id = await pedir(CORTO);
    await repartir();
    await conductorA(1);
    await repartir();
    expect((await ofertas(id)).length).toBe(1);
    expect((await motivos(m, id)).map((x) => x.motivo)).toEqual(['nadie_en_el_radio']);
  });

  it('con candidatos que no pueden recibirla (el pasajero bloqueó al conductor): «bloqueado» con la cuenta', async () => {
    const { m, conductorA, pedir, cliente, repartir } = await escenario('moto');
    const c = await conductorA(1);
    await m.DB.prepare('INSERT INTO bloqueos_usuario (usuario_id, bloqueado_id) VALUES (?, ?)')
      .bind(cliente.id, c.id)
      .run();
    const id = await pedir(CORTO);
    await repartir();
    const r = await m.DB.prepare(
      "SELECT datos_json FROM eventos_operacion WHERE operacion_id = ? AND tipo = 'sin_oferta'",
    )
      .bind(id)
      .first<{ datos_json: string }>();
    const d = JSON.parse(r?.datos_json ?? '{}') as {
      motivo: string;
      descartes: Record<string, number>;
    };
    expect(d.motivo).toBe('bloqueado');
    expect(d.descartes).toMatchObject({ bloqueado: 1 });
  });
});

for (const servicio of ['moto', 'carro'] as const) {
  describe('Valencia · ' + servicio, () => {
    for (const caso of [
      'a 3 km sin actualizar',
      'a 3 km y actualizado a 10 m',
      'a 10 m con dato antiguo',
    ] as const) {
      it(caso, async () => {
        const { m, admin, origen, conductorA, pedir, repartir, ofertas } = await escenario(
          servicio,
          true,
        );
        const frente = await conductorA(caso === 'a 10 m con dato antiguo' ? 0.01 : 3);
        await ubicadoHace(m, frente.id, 480);
        const otro = await conductorA(0.8);
        // Ambos cubren los requisitos de saldo de Venezuela en la base de prueba.
        for (const c of [frente, otro]) {
          await m.DB.prepare(
            `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
             VALUES (?, ?, 'prepago', 'VE', 'USD', 500, 'carga_manual', ?)`,
          )
            .bind(c.id, c.id, c.id)
            .run();
        }
        const actualizado = caso === 'a 3 km y actualizado a 10 m';
        if (actualizado) {
          const r = await m.llamar(
            'POST',
            '/datos/repartidor/ubicacion',
            { lat: origen.lat + 0.01 / 111, lng: origen.lng, precision: 5 },
            frente.token,
          );
          expect(r.estado).toBe(200);
        }
        const viaje = await pedir();
        await repartir();
        const lista = await ofertas(viaje);
        expect(lista[0]?.conductor_id).toBe(actualizado ? frente.id : otro.id);
        const panel = '/datos/admin/contacto-valencia';
        const r = await m.llamar('GET', panel, undefined, admin.token);
        expect(r.estado).toBe(200);
        expect(r.datos.despacho.gps).toMatchObject({
          total: 2,
          vigente: actualizado ? 2 : 1,
          intermedia: actualizado ? 0 : 1,
          antigua: 0,
          vencida: 0,
          sinDato: 0,
        });
        expect(r.datos.despacho.ofertas).toEqual([
          expect.objectContaining({ servicio, ultimoDia: 1, total: 1, descargadas: 0, recibos: 0 }),
        ]);
        expect(JSON.stringify(r.datos.despacho)).not.toContain(frente.id);
        expect((await m.llamar('GET', panel, undefined, frente.token)).estado).toBe(403);
      });
    }
  });
}

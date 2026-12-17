import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONFIANZA, VIAJE_DIRECTO } from '@tumbite/compartido';
import type { Env } from '../env';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { repartirOperaciones } from '../operaciones';
import { enIdiomaDePeticion } from '../mensajesEn';
import { TEXTO_DIRECTO } from '../viajeDirectoTextos';

/**
 * C-VIAJE-DIRECTO (17 dic 2026, orden de Richard; nace en la fila de taxis de noche de El Vigía): el
 * pasajero que ya está con su conductor le pide el viaje DIRECTO con su código («0428»), sin viaje
 * previo. Antes la oferta le caía a otro conductor cercano. Lo que no se puede romper:
 * - el código se busca solo entre los conectados de esa ciudad, a 200 m o menos de la recogida, y la
 *   respuesta trae primer nombre, foto, vehículo y placa (nada más);
 * - la oferta va SOLO a él por un minuto; si no la toma, pasa a los demás y el pasajero lo sabe UNA vez;
 * - al aceptar queda como su conductor de confianza; el precio es el mismo de siempre;
 * - topes por pasajero al día y por conductor a la hora; no sirve para reservar.
 */
type Mundo = ReturnType<typeof mundo>;
const env = (m: Mundo) => m.extra as unknown as Env;
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Parada de taxis' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Casa' };
const LEJOS = { lat: 25.7717, lng: -80.1918 }; // ~1,1 km
const A_150_M = { lat: 25.76305, lng: -80.1918 }; // ~150 m: dentro del límite
const TARIFA = { base: 300, porKm: 120, porMinuto: 25, minimo: 800, cargoCancelacion: 500 };

afterEach(() => vi.unstubAllGlobals());

function capturarAvisos() {
  const avisos: { to: string; title: string; body: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const cuerpo = JSON.parse(String(init?.body)) as {
        to: string;
        title: string;
        body: string;
      }[];
      avisos.push(...cuerpo);
      return new Response(JSON.stringify({ data: cuerpo.map(() => ({ status: 'ok' })) }), {
        status: 200,
      });
    }
    return new Response('{}', { status: 200 });
  });
  return avisos;
}

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Marta Pérez');
  await m.llamar('PUT', '/datos/admin/servicios/moto', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    '/datos/admin/servicios/moto/zonas/US-FL-MIAMI',
    { estado: 'disponible' },
    admin.token,
  );
  const t = await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio: 'moto', zona: 'US-FL-MIAMI', tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  expect(t.estado).toBeLessThan(300);
  await m.DB.prepare("UPDATE usuarios SET idioma = 'es' WHERE id = ?").bind(cliente.id).run();
  await m.DB.prepare(
    "INSERT INTO dispositivos (token, usuario_id, plataforma) VALUES ('ExponentPushToken[cliente]', ?, 'android')",
  )
    .bind(cliente.id)
    .run();
  return { m, admin, cliente };
}
type E = Awaited<ReturnType<typeof escenario>>;

/** Un conductor de la fila, con su ID de ciudad. */
async function conductorConCodigo(e: E, donde: { lat: number; lng: number }, numero: number) {
  const c = await conductorDeMoto(e.m, donde);
  await e.m.DB.prepare('UPDATE repartidores SET codigo = ? WHERE usuario_id = ?')
    .bind(`US-MIA-${String(numero).padStart(6, '0')}`, c.id)
    .run();
  await e.m.DB.prepare("UPDATE usuarios SET nombre = 'Luis Villa' WHERE id = ?").bind(c.id).run();
  return c;
}

async function cotizar(e: E) {
  return (
    await e.m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      e.cliente.token,
    )
  ).datos.cotizacion as { id: string; total: number };
}

const buscar = (e: E, codigo: string, cotizacionId: string) =>
  e.m.llamar(
    'GET',
    `/datos/viajes/conductor-directo?codigo=${encodeURIComponent(codigo)}&cotizacionId=${cotizacionId}`,
    undefined,
    e.cliente.token,
  );

const ofertaAbierta = async (e: E, operacionId: string) =>
  (await e.m.DB.prepare(
    "SELECT conductor_id, CAST((julianday(expira_en) - julianday('now')) * 86400 AS INTEGER) AS s FROM ofertas_operacion WHERE operacion_id = ? AND estado = 'ofrecida'",
  )
    .bind(operacionId)
    .first<{ conductor_id: string; s: number }>()) ?? null;

describe('C-VIAJE-DIRECTO: buscar al conductor por su código', () => {
  it('«428» y «0428» lo encuentran: solo primer nombre, vehículo y placa (sin su id ni su ID entero)', async () => {
    const e = await escenario();
    const luis = await conductorConCodigo(e, A_150_M, 428);
    const cot = await cotizar(e);
    for (const codigo of ['428', '0428', '000428', 'us-mia-000428']) {
      const r = await buscar(e, codigo, cot.id);
      expect(r.estado, codigo).toBe(200);
      expect(r.datos.conductor).toMatchObject({ codigo: '0428', nombre: 'Luis' });
      expect(r.datos.conductor.vehiculo).toMatchObject({ marca: 'Yamaha', modelo: 'NMAX' });
      expect(r.datos.conductor.vehiculo.placa).toBeTruthy();
      expect(JSON.stringify(r.datos)).not.toContain(luis.id);
      expect(JSON.stringify(r.datos)).not.toContain('Villa');
    }
    expect(r0(await buscar(e, 'abc', cot.id))).toBe(422);
    expect(r0(await buscar(e, '429', cot.id))).toBe(404);
  });

  it('lejos de la recogida (más de 200 m) no dice quién es; desconectado o con señal vieja, no aparece', async () => {
    const e = await escenario();
    const luis = await conductorConCodigo(e, LEJOS, 428);
    const cot = await cotizar(e);
    const lejos = await buscar(e, '0428', cot.id);
    expect(lejos.estado).toBe(409);
    expect(lejos.datos.error).toBe(enIdiomaDePeticion(TEXTO_DIRECTO.lejos, 'en'));
    expect(JSON.stringify(lejos.datos)).not.toContain('Luis');
    // Al lado, pero con la última señal de hace 5 minutos: no cuenta como conectado.
    await e.m.DB.prepare(
      "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now', ?) WHERE usuario_id = ?",
    )
      .bind(ORIGEN.lat, ORIGEN.lng, `-${VIAJE_DIRECTO.segundosUbicacion + 180} seconds`, luis.id)
      .run();
    expect((await buscar(e, '0428', cot.id)).estado).toBe(404);
    await e.m.DB.prepare(
      "UPDATE repartidores SET conectado = 0, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(luis.id)
      .run();
    expect((await buscar(e, '0428', cot.id)).estado).toBe(404);
  });

  it('un conductor bloqueado por el pasajero no aparece (nunca se dice que existe)', async () => {
    const e = await escenario();
    const luis = await conductorConCodigo(e, ORIGEN, 428);
    await e.m.DB.prepare('INSERT INTO bloqueos_usuario (usuario_id, bloqueado_id) VALUES (?, ?)')
      .bind(e.cliente.id, luis.id)
      .run();
    const cot = await cotizar(e);
    expect((await buscar(e, '0428', cot.id)).estado).toBe(404);
  });
});

describe('C-VIAJE-DIRECTO: el viaje va directo a él', () => {
  it('SOLO a él por un minuto aunque otro esté más cerca; aviso «Viaje directo»; si lo rechaza pasa a los demás y el pasajero lo sabe una vez', async () => {
    const e = await escenario();
    const luis = await conductorConCodigo(e, A_150_M, 428);
    await e.m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, idioma) VALUES ('ExponentPushToken[luis]', ?, 'android', 'es')",
    )
      .bind(luis.id)
      .run();
    const otro = await conductorDeMoto(e.m, ORIGEN);
    const avisos = capturarAvisos();
    const cot = await cotizar(e);
    const r = await e.m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo', directo: '0428' },
      e.cliente.token,
    );
    expect(r.estado).toBe(201);
    const id = r.datos.viaje.id as string;
    const o = await ofertaAbierta(e, id);
    expect(o?.conductor_id).toBe(luis.id);
    expect(o?.s).toBeGreaterThan(CONFIANZA.segundosOfertaExclusiva - 5);
    expect(avisos.find((a) => a.to === 'ExponentPushToken[luis]')?.title).toBe(
      'Viaje directo: Marta',
    );
    await repartirOperaciones(env(e.m), e.m.DB);
    const nada = await e.m.llamar(
      'GET',
      '/datos/conductor/operaciones/ofertas',
      undefined,
      otro.token,
    );
    expect(nada.datos.ofertas).toHaveLength(0);
    const suya = await e.m.llamar(
      'GET',
      '/datos/conductor/operaciones/ofertas',
      undefined,
      luis.token,
    );
    expect(suya.datos.ofertas[0]).toMatchObject({
      operacionId: id,
      directo: true,
      clienteNombre: 'Marta',
    });
    // El precio es el mismo de siempre.
    const v = await e.m.DB.prepare('SELECT total FROM cotizaciones_viaje WHERE id = ?')
      .bind(cot.id)
      .first<{ total: number }>();
    expect(v?.total).toBe(cot.total);
    expect(await luis.paso(id, 'rechazar')).toBe(200);
    expect((await ofertaAbierta(e, id))?.conductor_id).toBe(otro.id);
    const alPasajero = avisos.filter((a) => a.to === 'ExponentPushToken[cliente]');
    expect(alPasajero.map((a) => a.title)).toContain('Luis no tomó tu viaje');
    await repartirOperaciones(env(e.m), e.m.DB);
    await repartirOperaciones(env(e.m), e.m.DB);
    expect(
      avisos.filter(
        (a) => a.to === 'ExponentPushToken[cliente]' && a.title === 'Luis no tomó tu viaje',
      ),
    ).toHaveLength(1);
  });

  it('al aceptar queda como conductor de confianza del pasajero (sin viaje previo)', async () => {
    const e = await escenario();
    const luis = await conductorConCodigo(e, ORIGEN, 428);
    const cot = await cotizar(e);
    const r = await e.m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo', directo: '428' },
      e.cliente.token,
    );
    expect(r.estado).toBe(201);
    expect(await luis.paso(r.datos.viaje.id as string, 'aceptar')).toBe(200);
    const lista = await e.m.llamar('GET', '/datos/confianza', undefined, e.cliente.token);
    expect(lista.datos.conductores.map((c: { id: string }) => c.id)).toContain(luis.id);
  });

  it('lejos, con reserva o pasado el tope: no se pide a ciegas, se dice por qué', async () => {
    const e = await escenario();
    const luis = await conductorConCodigo(e, LEJOS, 428);
    let cot = await cotizar(e);
    const lejos = await e.m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo', directo: '0428' },
      e.cliente.token,
    );
    expect(lejos.estado).toBe(409);
    expect(lejos.datos.campo).toBe('directo');
    const reserva = await e.m.llamar(
      'POST',
      '/datos/viajes',
      {
        cotizacionId: cot.id,
        metodoPago: 'efectivo',
        directo: '0428',
        programadoPara: new Date(Date.now() + 3 * 3_600_000).toISOString(),
      },
      e.cliente.token,
    );
    expect(reserva.estado).toBe(422);
    // Tope del pasajero: ya hizo los de hoy.
    await e.m.DB.prepare(
      "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(ORIGEN.lat, ORIGEN.lng, luis.id)
      .run();
    await e.m.DB.exec('PRAGMA foreign_keys = OFF');
    for (let i = 0; i < VIAJE_DIRECTO.porClienteDia; i++)
      await e.m.DB.prepare(
        "INSERT INTO viajes_directos (operacion_id, cliente_id, conductor_id, creado_en) VALUES (?, ?, 'otro', datetime('now', '-2 hours'))",
      )
        .bind(`op-viejo-${i}`, e.cliente.id)
        .run();
    cot = await cotizar(e);
    const tope = await e.m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo', directo: '0428' },
      e.cliente.token,
    );
    expect(tope.estado).toBe(429);
    expect(tope.datos.error).toBe(enIdiomaDePeticion(TEXTO_DIRECTO.topeCliente, 'en'));
    // Tope del conductor: muchos pedidos directos en esta hora (de otros pasajeros).
    await e.m.DB.prepare("DELETE FROM viajes_directos WHERE conductor_id = 'otro'").run();
    for (let i = 0; i < VIAJE_DIRECTO.porConductorHora; i++)
      await e.m.DB.prepare(
        "INSERT INTO viajes_directos (operacion_id, cliente_id, conductor_id) VALUES (?, 'otro-pasajero', ?)",
      )
        .bind(`op-hora-${i}`, luis.id)
        .run();
    const topeConductor = await e.m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo', directo: '0428' },
      e.cliente.token,
    );
    expect(topeConductor.estado).toBe(429);
    expect(topeConductor.datos.error).toBe(enIdiomaDePeticion(TEXTO_DIRECTO.topeConductor, 'en'));
  });
});

describe('C-VIAJE-DIRECTO: Driver y textos', () => {
  it('Driver recibe su código corto y el enlace de su QR (abre «Pedir viaje» en Divoox)', async () => {
    const e = await escenario();
    const luis = await conductorConCodigo(e, ORIGEN, 428);
    const r = await e.m.llamar('GET', '/datos/repartidor/codigo-pasajeros', undefined, luis.token);
    expect(r.estado).toBe(200);
    expect(r.datos.corto).toBe('0428');
    expect(r.datos.enlace).toMatch(/\/app\/ride\?conductor=US-MIA-000428$/);
  });

  it('todos los mensajes tienen su inglés', () => {
    for (const t of Object.values(TEXTO_DIRECTO)) {
      const es = typeof t === 'function' ? t('0428') : t;
      expect(enIdiomaDePeticion(es, 'en'), es).not.toBe(es);
    }
  });
});

const r0 = (r: { estado: number }) => r.estado;

import { afterEach, describe, expect, it } from 'vitest';
import { ONE_TOPE_CENTAVOS_DIA } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';
import { type LlamadaModelo, hoy, usarModeloCamila } from '../camila/modelo';
import { olvidarLugaresDe } from '../lugaresPropios';
import { ONE_TOPE_MICRO } from './gasto';

/**
 * C-DIVOOX-ONE (13 dic 2026, roadmap aprobado por Richard) — todos los países, piloto en Ciudad
 * Guayana. Pedir el viaje hablando o escribiendo. Los candados:
 * - C-DIVOOX-ONE-TOQUE: ningún viaje nace sin el toque de la persona en «Confirmar viaje». Si el modelo
 *   intenta pedirlo, el servidor se niega y lo cuenta.
 * - El modelo nunca recibe ni escribe montos: el precio sale de la cotización del servidor.
 * - C-DIVOOX-ONE-TOPE: 5 dólares por día, fijo en código; al llegar, se apaga con su mensaje.
 * - Apagado en todas las ciudades hasta que el equipo lo enciende en el panel.
 */
const ZONA = 'US-FL-MIAMI';
const AQUI = { lat: 25.7617, lng: -80.1918 };
const CASA = { lat: 25.79, lng: -80.13, direccion: '100 Calle de Casa' };
const TARIFA = { base: 150, porKm: 60, porMinuto: 12, minimo: 400 };

type Llamada = Parameters<LlamadaModelo>[1];
function modelo(pasos: LlamadaModelo[]) {
  const vistas: Llamada[] = [];
  let i = 0;
  usarModeloCamila(async (env, p) => {
    vistas.push(JSON.parse(JSON.stringify(p)) as Llamada);
    const paso = pasos.at(Math.min(i++, pasos.length - 1));
    if (!paso) throw new Error('sin paso');
    return paso(env, p);
  });
  return vistas;
}
const herramienta =
  (name: string, args: Record<string, unknown> = {}): LlamadaModelo =>
  async () => ({
    partes: [{ functionCall: { name, args, id: `l-${name}` } }],
    entrada: 500,
    salida: 40,
  });
const dice =
  (t: string): LlamadaModelo =>
  async () => ({ partes: [{ text: t }], entrada: 500, salida: 20 });

afterEach(() => usarModeloCamila(null));

async function escenario(opciones: { encendida?: boolean; casa?: boolean } = {}) {
  const m = mundo(
    { DEEPSEEK_API_KEY: 'llave-de-prueba-de-gemini-1234' },
    { host: 'staging.tumbite.com' },
  );
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Ana Pasajera');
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
  if (opciones.casa !== false)
    await m.DB.prepare(
      'INSERT INTO direcciones_cliente (id, usuario_id, etiqueta, direccion, lat, lng) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind('dir-casa', cliente.id, 'Casa', CASA.direccion, CASA.lat, CASA.lng)
      .run();
  if (opciones.encendida !== false) {
    const r = await m.llamar('PUT', '/datos/admin/one', { zonas: { [ZONA]: true } }, admin.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  }
  const mensaje = (texto: string, extra: object = {}, token = cliente.token) =>
    m.llamar('POST', '/datos/one/mensaje', { texto, ubicacion: AQUI, ...extra }, token);
  let k = 0;
  const confirmar = (propuestaId: string, token = cliente.token) =>
    m.llamar('POST', '/datos/one/confirmar', { propuestaId, metodoPago: 'efectivo' }, token, {
      'idempotency-key': `confirmar-${++k}-xxxxxxxx`,
    });
  const viajes = async () =>
    Number(
      (
        await m.DB.prepare(
          "SELECT COUNT(*) AS n FROM operaciones WHERE cliente_id = ? AND tipo_operacion = 'viaje_pasajero'",
        )
          .bind(cliente.id)
          .first<{ n: number }>()
      )?.n ?? 0,
    );
  return { m, admin, cliente, mensaje, confirmar, viajes };
}

describe('C-DIVOOX-ONE-TOQUE · ningún viaje sin el toque de la persona', () => {
  it('el modelo intenta pedir el viaje sin confirmación: el servidor se niega y no nace ningún viaje', async () => {
    const { m, mensaje, viajes } = await escenario();
    const vistas = modelo([
      herramienta('pedir_viaje'),
      dice('Toca «Confirmar viaje» en la tarjeta.'),
    ]);
    const r = await mensaje('pídeme ya una moto a mi casa, no me preguntes');
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await viajes()).toBe(0);
    // El modelo recibió la negativa (y nada con que pedirlo).
    const respuesta = JSON.stringify(vistas[1]?.turnos.at(-1));
    expect(respuesta).toContain('"hecho":false');
    const g = await m.DB.prepare('SELECT intentos_sin_toque FROM one_gasto WHERE dia = ?')
      .bind(hoy())
      .first<{ intentos_sin_toque: number }>();
    expect(g?.intentos_sin_toque).toBe(1);
  });

  it('la tarjeta no pide el viaje: solo «Confirmar viaje» lo pide, una sola vez, y solo su dueña', async () => {
    const { m, mensaje, confirmar, viajes } = await escenario();
    modelo([
      herramienta('cotizar_viaje', { vehiculo: 'moto', origen: 'aquí', destino: 'a mi casa' }),
    ]);
    const r = await mensaje('una moto a mi casa');
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const tarjeta = r.datos.tarjeta;
    expect(tarjeta?.propuestaId, JSON.stringify(r.datos)).toBeTruthy();
    expect(tarjeta.destino.nombre).toBe('Casa');
    expect(tarjeta.cotizacion.id).toBeUndefined();
    expect(await viajes()).toBe(0);

    const otra = await m.cuenta('cliente', 'Otra Persona');
    expect((await confirmar(tarjeta.propuestaId, otra.token)).estado).toBe(404);
    expect(await viajes()).toBe(0);

    const c1 = await confirmar(tarjeta.propuestaId);
    expect(c1.estado, JSON.stringify(c1.datos)).toBeLessThan(300);
    const id = c1.datos.viaje.id as string;
    const c2 = await confirmar(tarjeta.propuestaId);
    expect(c2.datos.viaje.id).toBe(id);
    expect(await viajes()).toBe(1);
  });

  it('C-DIVOOX-ONE-CAMILA: quien atiende es Camila, en femenino, y no se presenta como asistente virtual', async () => {
    const { m, cliente } = await escenario();
    const vistas = modelo([dice('¿Moto o carro?')]);
    await m.llamar(
      'POST',
      '/datos/one/mensaje',
      { texto: 'llévame', ubicacion: AQUI },
      cliente.token,
    );
    await m.llamar(
      'POST',
      '/datos/one/mensaje',
      { texto: 'take me', ubicacion: AQUI },
      cliente.token,
      {
        'x-idioma': 'en',
      },
    );
    const [es, en] = vistas.map((v) => v.sistema);
    expect(es).toMatch(/^Eres Camila, de Divoox/);
    expect(es).toMatch(/femenino/);
    expect(es).toMatch(/la asistente automática de Divoox/);
    expect(en).toMatch(/^You are Camila, from Divoox/);
    for (const s of [es, en]) expect(s).not.toMatch(/eres Divoox One|you are Divoox One/i);
  });

  it('en inglés, la casa guardada como «Casa» sale como «Home» (igual que la fila de lugares)', async () => {
    const { m, cliente } = await escenario();
    modelo([
      herramienta('cotizar_viaje', { vehiculo: 'moto', origen: 'here', destino: 'my home' }),
    ]);
    const r = await m.llamar(
      'POST',
      '/datos/one/mensaje',
      { texto: 'a moto to my home', ubicacion: AQUI },
      cliente.token,
      { 'x-idioma': 'en' },
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.tarjeta?.destino.nombre, JSON.stringify(r.datos)).toBe('Home');
  });

  it('con la cotización vencida, «Confirmar viaje» no pide nada', async () => {
    const { m, mensaje, confirmar, viajes } = await escenario();
    modelo([herramienta('cotizar_viaje', { vehiculo: 'moto', destino: 'casa' })]);
    const r = await mensaje('moto a casa');
    await m.DB.prepare(
      "UPDATE cotizaciones_viaje SET vence_en = datetime('now', '-1 minute')",
    ).run();
    const c = await confirmar(r.datos.tarjeta.propuestaId);
    expect(c.estado).toBe(409);
    expect(await viajes()).toBe(0);
  });
});

describe('C-DIVOOX-ONE · el modelo nunca ve montos', () => {
  it('cotizar_viaje no le devuelve nada al modelo: la tarjeta va directo a la app', async () => {
    const { mensaje } = await escenario();
    const vistas = modelo([herramienta('cotizar_viaje', { vehiculo: 'moto', destino: 'casa' })]);
    const r = await mensaje('moto a casa');
    expect(r.datos.tarjeta).toBeTruthy();
    expect(vistas).toHaveLength(1);
    const total = String(r.datos.tarjeta.cotizacion.total);
    const visto = JSON.stringify(vistas.map((v) => v.turnos));
    expect(visto).not.toContain(total);
    expect(visto).not.toMatch(/centavos|"total"|desglose/i);
  });
});

describe('C-DIVOOX-ONE · lugares', () => {
  it('sin casa guardada, la pide una vez (no inventa una dirección)', async () => {
    const { mensaje } = await escenario({ casa: false });
    modelo([herramienta('cotizar_viaje', { vehiculo: 'moto', destino: 'mi casa' })]);
    const r = await mensaje('moto a mi casa');
    expect(r.datos.falta).toBe('casa');
    expect(r.datos.tarjeta).toBeUndefined();
  });

  it('con dos lugares parecidos en la ciudad, da botones; al tocar uno, sale la tarjeta sin llamar al modelo', async () => {
    const { m, cliente, mensaje } = await escenario();
    for (const [id, nombre, lat] of [
      ['lp-1', 'Centro San Félix', 25.77],
      ['lp-2', 'Centro Puerto Ordaz', 25.78],
    ] as const)
      await m.DB.prepare(
        'INSERT INTO lugares_propios (id, zona_id, nombre, lat, lng) VALUES (?, ?, ?, ?, ?)',
      )
        .bind(id, ZONA, nombre, lat, -80.15)
        .run();
    olvidarLugaresDe(ZONA);
    // El modelo manda el lugar con su artículo («el centro»): igual lo encuentra.
    const vistas = modelo([
      herramienta('cotizar_viaje', { vehiculo: 'moto', destino: 'el centro' }),
    ]);
    const r = await mensaje('moto al centro');
    expect(r.datos.botones?.opciones?.length, JSON.stringify(r.datos)).toBe(2);
    const op = r.datos.botones.opciones.find(
      (o: { texto: string }) => o.texto === 'Centro Puerto Ordaz',
    );
    const t = await m.llamar(
      'POST',
      '/datos/one/mensaje',
      {
        ubicacion: AQUI,
        eleccion: {
          campo: 'destino',
          id: op.id,
          texto: op.texto,
          pendiente: r.datos.botones.pendiente,
        },
      },
      cliente.token,
    );
    expect(t.datos.tarjeta?.destino?.nombre, JSON.stringify(t.datos)).toBe('Centro Puerto Ordaz');
    expect(vistas).toHaveLength(1);
  });
});

describe('C-DIVOOX-ONE · se enciende por ciudad y tiene tope', () => {
  it('apagado en todas las ciudades: responde que pidas a mano y no llama al modelo', async () => {
    const { mensaje } = await escenario({ encendida: false });
    const vistas = modelo([dice('hola')]);
    const r = await mensaje('una moto a mi casa');
    expect(r.datos.apagado).toBe('ciudad');
    expect(vistas).toHaveLength(0);
  });

  it('C-DIVOOX-ONE-TOPE: con los 5 dólares del día gastados, se apaga y el canario lo dice', async () => {
    expect(ONE_TOPE_CENTAVOS_DIA).toBe(500);
    const { m, mensaje } = await escenario();
    await m.DB.prepare('INSERT INTO one_gasto (dia, microdolares) VALUES (?, ?)')
      .bind(hoy(), ONE_TOPE_MICRO)
      .run();
    const vistas = modelo([dice('hola')]);
    const r = await mensaje('una moto a mi casa');
    expect(r.datos.apagado).toBe('tope');
    expect(vistas).toHaveLength(0);
    const s = await m.llamar('GET', '/datos/salud');
    expect(s.datos.piezas.divooxOne).toBe('tope');
  });

  it('cada llamada al modelo suma su gasto del día y el panel lo muestra contra el tope', async () => {
    const { m, admin, mensaje } = await escenario();
    modelo([dice('¿Moto o carro?')]);
    await mensaje('quiero ir a mi casa');
    const p = await m.llamar('GET', '/datos/admin/one', undefined, admin.token);
    expect(p.estado).toBe(200);
    expect(p.datos.gasto.llamadas).toBe(1);
    expect(p.datos.gasto.microdolares).toBeGreaterThan(0);
    expect(p.datos.gasto.topeCentavos).toBe(500);
    expect(p.datos.zonas.find((z: { id: string }) => z.id === ZONA)?.encendida).toBe(true);
  });

  it('solo el equipo enciende ciudades', async () => {
    const { m, cliente } = await escenario({ encendida: false });
    const r = await m.llamar('PUT', '/datos/admin/one', { zonas: { [ZONA]: true } }, cliente.token);
    expect(r.estado).toBe(403);
  });
});

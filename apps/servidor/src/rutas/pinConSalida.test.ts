import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { olvidarPaisesDePuntos } from '../destinoEnElPais';
import { CODIGO_CODIGO_RENOVADO, CODIGO_PIDE_CONFIRMACION } from './pinConSalida';

/**
 * C-PIN-CON-SALIDA (20 dic 2026, orden de Richard; todos los países, Moto, Carro y todo viaje de
 * pasajeros). Caso real: un conductor de El Vigía llegó por su pasajero, escribió el
 * código cinco veces, ninguna coincidió y la app lo dejó trabado con «Demasiados intentos. Llama a
 * soporte». Tuvo que soltar la carrera con el pasajero al lado. De cada siete viajes con un código
 * errado, cinco terminaban cancelados. Regla: un código que no coincide NUNCA deja al conductor sin
 * salida. (1) Cada error queda anotado con lo que se escribió, para saber por qué falló. (2) Al primer
 * error el pasajero recibe su código en un aviso. (3) Al quinto error el código se renueva y los
 * intentos vuelven a empezar. (4) El pasajero puede confirmar desde su app «Ya estoy con mi
 * conductor» y el viaje empieza sin código.
 */
const ZONA = 'US-FL-MIAMI';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Plaza central' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Terminal' };
const TARIFA = {
  base: 300,
  porKm: 120,
  porMinuto: 25,
  minimo: 800,
  porMinutoEspera: 50,
  cargoNoSePresento: 200,
};

beforeEach(() => {
  olvidarPaisesDePuntos();
  vi.stubGlobal('fetch', async (url: string | URL | Request) => {
    const u = String(url instanceof Request ? url.url : url);
    if (u.includes('places:searchNearby'))
      return Response.json({
        places: [{ addressComponents: [{ shortText: 'US', types: ['country'] }] }],
      });
    return Response.json({ id: 'x', client_secret: 'cs' });
  });
});
afterEach(() => vi.unstubAllGlobals());

async function ciudad() {
  const m = mundo(
    { GOOGLE_PLACES_KEY: 'llave-de-prueba-de-google-places-0001' },
    { host: 'staging.tumbite.com' },
  );
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Ana Pasajera');
  const otro = await m.cuenta('cliente', 'Otra Persona');
  // C-VIAJE-SIN-PIN (21 dic 2026): el código es una opción del pasajero; aquí lo tiene encendido.
  await m.llamar('PUT', '/datos/cuentas/codigo-viaje', { modo: 'siempre' }, cliente.token);
  await m.llamar('PUT', '/datos/admin/servicios/moto', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/moto/zonas/${ZONA}`,
    { estado: 'disponible' },
    admin.token,
  );
  const t = await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio: 'moto', zona: ZONA, tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  expect(t.estado).toBeLessThan(300);
  const c = await conductorDeMoto(m, ORIGEN, ZONA, 'moto');
  const cot = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    )
  ).datos.cotizacion as { id: string };
  const r = await m.llamar(
    'POST',
    '/datos/viajes',
    { cotizacionId: cot.id, metodoPago: 'efectivo' },
    cliente.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const id = r.datos.viaje.id as string;
  expect(await c.paso(id, 'aceptar')).toBe(200);
  const viaje = async () =>
    (await m.llamar('GET', `/datos/viajes/${id}`, undefined, cliente.token)).datos.viaje as {
      pin: string | null;
      estado: string;
      codigoNoCoincide?: number;
      abordajeConfirmado?: boolean;
    };
  let n = 0;
  const paso = async (nombre: string, cuerpo: unknown = {}) => {
    n++;
    const res = await m.crudo(`/datos/conductor/operaciones/${id}/${nombre}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${c.token}`,
        'content-type': 'application/json',
        'idempotency-key': `pin-con-salida-${nombre}-${n}`,
      },
      body: JSON.stringify(cuerpo),
    });
    return {
      estado: res.status,
      datos: (await res.json().catch(() => ({}))) as {
        error?: string;
        campo?: string;
        codigo?: string;
      },
    };
  };
  const estado = async () =>
    (
      await m.DB.prepare('SELECT estado FROM viajes WHERE operacion_id = ?')
        .bind(id)
        .first<{ estado: string }>()
    )?.estado;
  /** Un código de 4 dígitos que seguro no es el del pasajero. */
  const malo = (bueno: string, k = 0) => {
    const x = String((Number(bueno) + 1 + k) % 10_000).padStart(4, '0');
    return x;
  };
  const confirmar = (token = cliente.token) =>
    m.llamar('POST', `/datos/viajes/${id}/abordaje`, {}, token);
  return { m, cliente, otro, c, id, viaje, paso, estado, malo, confirmar };
}

describe(
  'C-PIN-CON-SALIDA: un código que no coincide nunca deja al conductor sin salida',
  {
    timeout: 30_000,
  },
  () => {
    it('caso de El Vigía: cinco códigos errados ya no traban; el código se renueva y con el nuevo empieza', async () => {
      const e = await ciudad();
      expect((await e.paso('llegue')).estado).toBe(200);
      const primero = (await e.viaje()).pin as string;
      for (let k = 0; k < 4; k++) {
        const r = await e.paso('iniciar', { pin: e.malo(primero, k) });
        expect(r.estado).toBe(409);
        expect(r.datos.campo).toBe('pin');
      }
      // El pasajero ve en su app que el código no coincidió (y su código sigue siendo el mismo).
      const antes = await e.viaje();
      expect(antes.codigoNoCoincide).toBe(4);
      expect(antes.pin).toBe(primero);
      // Quinto error: antes era «Demasiados intentos» para siempre. Ahora se renueva el código.
      const quinto = await e.paso('iniciar', { pin: e.malo(primero, 4) });
      expect(quinto.estado).toBe(409);
      expect(quinto.datos.codigo).toBe(CODIGO_CODIGO_RENOVADO);
      const nuevo = (await e.viaje()).pin as string;
      expect(nuevo).toMatch(/^\d{4}$/);
      expect(nuevo).not.toBe(primero);
      // El código viejo ya no sirve; el nuevo empieza el viaje.
      expect((await e.paso('iniciar', { pin: primero })).estado).toBe(409);
      const bien = await e.paso('iniciar', { pin: nuevo });
      expect(bien.estado, JSON.stringify(bien.datos)).toBe(200);
      expect(await e.estado()).toBe('en_curso');
      // Cada error quedó anotado con lo que se escribió (para saber por qué falló).
      const anotados = await e.m.DB.prepare(
        'SELECT escrito, parecido FROM intentos_codigo_viaje WHERE operacion_id = ? ORDER BY id',
      )
        .bind(e.id)
        .all<{ escrito: string; parecido: string }>();
      expect(anotados.results).toHaveLength(6);
      expect(anotados.results[0]?.escrito).toBe(e.malo(primero, 0));
      expect(anotados.results[5]?.parecido).toBe('codigo_anterior');
    });

    it('el pasajero confirma «Ya estoy con mi conductor» y el viaje empieza sin código', async () => {
      const e = await ciudad();
      expect((await e.paso('llegue')).estado).toBe(200);
      const pin = (await e.viaje()).pin as string;
      expect((await e.paso('iniciar', { pin: e.malo(pin) })).estado).toBe(409);
      // Otra persona no puede confirmar por el pasajero.
      expect((await e.confirmar(e.otro.token)).estado).toBe(404);
      const ok = await e.confirmar();
      expect(ok.estado, JSON.stringify(ok.datos)).toBe(200);
      expect((await e.viaje()).abordajeConfirmado).toBe(true);
      // Sin escribir ningún código: empieza.
      const bien = await e.paso('iniciar');
      expect(bien.estado, JSON.stringify(bien.datos)).toBe(200);
      expect(await e.estado()).toBe('en_curso');
      const inicio = await e.m.DB.prepare(
        'SELECT con_pin FROM inicios_viaje WHERE operacion_id = ?',
      )
        .bind(e.id)
        .first<{ con_pin: number }>();
      expect(inicio?.con_pin).toBe(1);
    });

    it('con la app Driver de hoy: tras la confirmación, cualquier código escrito deja empezar', async () => {
      const e = await ciudad();
      expect((await e.paso('llegue')).estado).toBe(200);
      const pin = (await e.viaje()).pin as string;
      expect((await e.confirmar()).estado).toBe(200);
      const bien = await e.paso('iniciar', { pin: e.malo(pin) });
      expect(bien.estado, JSON.stringify(bien.datos)).toBe(200);
      expect(await e.estado()).toBe('en_curso');
    });

    it('agotadas las renovaciones no queda trabado: pide la confirmación del pasajero y con ella empieza', async () => {
      const e = await ciudad();
      expect((await e.paso('llegue')).estado).toBe(200);
      let ultimo = { estado: 0, datos: {} as { codigo?: string } };
      for (let k = 0; k < 15; k++) {
        const pin = (await e.viaje()).pin as string;
        ultimo = await e.paso('iniciar', { pin: e.malo(pin, k) });
      }
      expect(ultimo.datos.codigo).toBe(CODIGO_PIDE_CONFIRMACION);
      // Ni con el código bueno: ahora solo vale la confirmación del pasajero.
      const pin = (await e.viaje()).pin as string;
      const tope = await e.paso('iniciar', { pin });
      expect(tope.estado).toBe(429);
      expect(tope.datos.codigo).toBe(CODIGO_PIDE_CONFIRMACION);
      expect((await e.confirmar()).estado).toBe(200);
      expect((await e.paso('iniciar', { pin })).estado).toBe(200);
      expect(await e.estado()).toBe('en_curso');
    });

    it('la confirmación solo vale con conductor asignado y antes de empezar', async () => {
      const e = await ciudad();
      const pin = (await e.viaje()).pin as string;
      expect((await e.paso('llegue')).estado).toBe(200);
      expect((await e.paso('iniciar', { pin })).estado).toBe(200);
      expect((await e.confirmar()).estado).toBe(409);
    });
  },
);

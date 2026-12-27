import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearApi } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';

/**
 * C-EMERGENCIA-SIN-CUERPO (27 dic 2026, hallado en producción) — todos los países. El botón de
 * emergencia de Driver dentro del viaje manda la petición SIN cuerpo; el servidor respondía 400, la app
 * lo callaba y al equipo nunca le llegó ninguna. Las cuatro rutas guardan el caso y avisan aunque el
 * cuerpo venga vacío, roto o con un dato malo. La petición sin cuerpo sale del mismo cliente
 * (`crearApi`) que usan las apps, con sus cabeceras.
 */
const EXTRA = {
  TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
  TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
  TWILIO_FROM: '+13055550000',
  ADMIN_CORREOS: 'dueno@ejemplo.com',
};
const ZONA = 'US-FL-MIAMI';
const RESPONSABLE = '+584120000000';
const CELULAR = 'ExponentPushToken[responsable-1]';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Calle 5, casa 12' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Clínica, entrada principal' };

afterEach(() => vi.unstubAllGlobals());

/** Un viaje aceptado para otra persona: da las cuatro puertas (conductor, suelto, pasajero y enlace). */
async function conViaje() {
  const sms: { para: string; texto: string }[] = [];
  const expo: { to: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('api.twilio.com')) {
      const b = new URLSearchParams(String(init?.body));
      sms.push({ para: b.get('To') ?? '', texto: b.get('Body') ?? '' });
      return Response.json({ sid: `SM${sms.length}` });
    }
    if (String(url).includes('exp.host')) {
      const lote = JSON.parse(String(init?.body)) as typeof expo;
      expo.push(...lote);
      return Response.json({ data: lote.map(() => ({ status: 'ok' })) });
    }
    return new Response('{}', { status: 200 });
  });
  const m = mundo(EXTRA, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.llamar(
    'PATCH',
    `/datos/admin/zonas/${ZONA}`,
    { responsableNombre: 'Responsable Zona', responsableTelefono: '+58 412 000 0000' },
    admin.token,
  );
  const responsable = await m.cuenta('repartidor', 'Responsable Zona');
  await m.DB.prepare('UPDATE usuarios SET telefono = ? WHERE id = ?')
    .bind(RESPONSABLE, responsable.id)
    .run();
  await m.DB.prepare(
    "INSERT INTO dispositivos (token, usuario_id, plataforma, capacidades) VALUES (?, ?, 'android', 'canal-panico')",
  )
    .bind(CELULAR, responsable.id)
    .run();
  for (const ruta of ['/datos/admin/servicios/moto', `/datos/admin/servicios/moto/zonas/${ZONA}`])
    await m.llamar('PUT', ruta, { estado: 'disponible' }, admin.token);
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'moto',
      zona: ZONA,
      tarifa: { base: 150, porKm: 60, porMinuto: 12, minimo: 400 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  const cliente = await m.cuenta('cliente', 'Carmen Zurbarán');
  const cond = await conductorDeMoto(m, ORIGEN);
  const cot = await m.llamar(
    'POST',
    '/datos/viajes/cotizar',
    { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
    cliente.token,
  );
  const viaje = await m.llamar(
    'POST',
    '/datos/viajes',
    {
      cotizacionId: cot.datos.cotizacion.id,
      metodoPago: 'efectivo',
      paraOtro: {
        nombre: 'Rosa Pérez',
        telefono: '3055550123',
        conQuienPide: true,
        ubicacion: { lat: 25.7619, lng: -80.1917 },
      },
    },
    cliente.token,
  );
  expect(viaje.estado).toBe(201);
  const id = viaje.datos.viaje.id as string;
  expect(await cond.paso(id, 'aceptar')).toBe(200);
  const codigo = sms.map((s) => /\/ride\/([A-Za-z0-9_-]+)/.exec(s.texto)?.[1]).find(Boolean) ?? '';
  expect(codigo).not.toBe('');
  const puertas = {
    'conductor en su viaje': {
      ruta: `/datos/conductor/operaciones/${id}/emergencia`,
      token: cond.token as string | undefined,
      app: 'repartidor/0.1.200 android',
      tabla: 'emergencias_viaje',
      quien: cond.id,
    },
    'conductor suelto': {
      ruta: '/datos/repartidor/emergencia',
      token: cond.token as string | undefined,
      app: 'repartidor/0.1.200 android',
      tabla: 'incidentes_repartidor',
      quien: cond.id,
    },
    pasajero: {
      ruta: `/datos/viajes/${id}/emergencia`,
      token: cliente.token as string | undefined,
      app: 'cliente/0.1.112 android',
      tabla: 'emergencias_viaje',
      quien: cliente.id,
    },
    'enlace de la persona': {
      ruta: `/datos/publico/viaje/${codigo}/emergencia`,
      token: undefined,
      app: undefined,
      tabla: 'emergencias_viaje',
      quien: cliente.id,
    },
  };
  sms.length = 0;
  expo.length = 0;
  return { m, sms, expo, puertas };
}
type Escenario = Awaited<ReturnType<typeof conViaje>>;
type Puerta = keyof Escenario['puertas'];
const PUERTAS: Puerta[] = [
  'conductor en su viaje',
  'conductor suelto',
  'pasajero',
  'enlace de la persona',
];

/** Como la app: el mismo `crearApi`, con su sesión, su versión y su idioma. */
const comoLaApp = (e: Escenario, puerta: Puerta, cuerpo?: unknown) => {
  const { ruta, token, app } = e.puertas[puerta];
  return crearApi({
    base: '',
    idioma: () => 'es',
    ...(token ? { token: () => token } : {}),
    ...(app ? { app: () => app } : {}),
    fetch: (async (url: string, init: RequestInit) =>
      e.m.crudo(url, init)) as unknown as typeof fetch,
  }).pedir<{ numero: string }>('POST', ruta, cuerpo);
};
/** El cuerpo tal cual, aunque no sea JSON (lo que `crearApi` no puede mandar). */
const crudo = (e: Escenario, puerta: Puerta, body: string) => {
  const { ruta, token } = e.puertas[puerta];
  return e.m.crudo(ruta, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body,
  });
};
/** Guardada una sola vez, con SMS y aviso al celular de quien responde por la zona. */
async function llegoAlEquipo(e: Escenario, puerta: Puerta) {
  const { tabla, quien } = e.puertas[puerta];
  const columna = tabla === 'emergencias_viaje' ? 'actor_id' : 'repartidor_id';
  const { results } = await e.m.DB.prepare(`SELECT * FROM ${tabla} WHERE ${columna} = ?`)
    .bind(quien)
    .all<{ lat: number | null; lng: number | null; pedido_id?: string | null }>();
  expect(results).toHaveLength(1);
  const alResponsable = e.sms.filter((s) => s.para === RESPONSABLE);
  expect(alResponsable).toHaveLength(1);
  expect(e.expo.filter((x) => x.to === CELULAR)).toHaveLength(1);
  return { fila: results[0]!, texto: alResponsable[0]!.texto };
}

/**
 * C-EMERGENCIA-UBICACION-CON-HORA: sin una ubicación buena del teléfono va la última que Divoox tiene
 * del conductor, dicha como suya y con su hora. A nombre del pasajero nunca se guarda.
 */
function deDivoox(puerta: Puerta, fila: { lat: number | null; lng: number | null }, texto: string) {
  const suya = puerta.startsWith('conductor');
  expect(fila).toMatchObject(
    suya ? { lat: ORIGEN.lat, lng: ORIGEN.lng } : { lat: null, lng: null },
  );
  expect(texto).toContain(
    puerta === 'conductor suelto'
      ? 'ubicación del repartidor, hace'
      : 'ubicación del conductor, hace',
  );
  expect(texto).toContain(`query=${ORIGEN.lat},${ORIGEN.lng}`);
}

describe('C-EMERGENCIA-SIN-CUERPO · la emergencia nunca se rechaza por lo que trae', () => {
  it.each(PUERTAS)('%s: sin cuerpo, como la manda Driver, se guarda y avisa', async (puerta) => {
    const e = await conViaje();
    expect((await comoLaApp(e, puerta)).numero).toBe('911');
    const { fila, texto } = await llegoAlEquipo(e, puerta);
    deDivoox(puerta, fila, texto);
  });

  it.each(PUERTAS)('%s: con el cuerpo roto se guarda y avisa', async (puerta) => {
    const e = await conViaje();
    expect((await crudo(e, puerta, '{"lat":25.7')).ok).toBe(true);
    await llegoAlEquipo(e, puerta);
  });

  it.each(PUERTAS)(
    '%s: con la latitud mala se guarda y avisa, sin media ubicación',
    async (puerta) => {
      const e = await conViaje();
      await comoLaApp(e, puerta, { lat: 999, lng: -80.19 });
      const { fila, texto } = await llegoAlEquipo(e, puerta);
      deDivoox(puerta, fila, texto);
    },
  );

  it('un dato malo no se lleva a los demás: el pedido se conserva', async () => {
    const e = await conViaje();
    await comoLaApp(e, 'conductor suelto', { lat: '25.7', lng: -80.19, pedidoId: 'pedido-1' });
    expect((await llegoAlEquipo(e, 'conductor suelto')).fila).toMatchObject({
      lat: ORIGEN.lat,
      lng: ORIGEN.lng,
      pedido_id: 'pedido-1',
    });
  });

  it('latitud sin longitud es sin ubicación, no media', async () => {
    const e = await conViaje();
    await comoLaApp(e, 'pasajero', { lat: 25.77 });
    expect((await llegoAlEquipo(e, 'pasajero')).fila).toMatchObject({ lat: null, lng: null });
  });

  it('con la ubicación buena, todo sigue como estaba', async () => {
    const e = await conViaje();
    await comoLaApp(e, 'pasajero', { lat: 25.77, lng: -80.19 });
    const { fila, texto } = await llegoAlEquipo(e, 'pasajero');
    expect(fila).toMatchObject({ lat: 25.77, lng: -80.19 });
    expect(texto).toMatch(/25\.77\d*,-80\.19/);
  });
});

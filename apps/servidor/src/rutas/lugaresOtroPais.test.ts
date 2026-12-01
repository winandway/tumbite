import { afterEach, describe, expect, it, vi } from 'vitest';
import { CIUDAD_EL_VIGIA as EVG } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';
import { paisEnElTexto } from './lugares';

/**
 * C-DIRECCION-OTRO-PAIS (1 dic 2026, revisión de Apple 5.6) — todos los países. Con la ciudad de la
 * persona, Google buscaba solo en su país: desde Novi «Avenida Bolívar, El Vigía, Venezuela» daba
 * calles de EE. UU. y Venezuela quedaba escondida. Si la persona escribe un país, se busca en ese
 * país sin el sesgo de su ciudad; si en su país no sale nada, se busca en todo el mundo. Lo de
 * siempre («KM 9» en El Vigía) sigue solo en su país.
 */
const LLAVE = 'llave-de-prueba-de-google-places-123';

async function personaEnElVigia(respuestas: unknown[][]) {
  const m = mundo({ GOOGLE_PLACES_KEY: LLAVE }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const z = await m.llamar(
    'POST',
    '/datos/admin/viajes/ciudades',
    {
      servicio: 'moto',
      zona: {
        id: EVG.id,
        nombre: EVG.nombre,
        lat: EVG.lat,
        lng: EVG.lng,
        radioKm: EVG.radioKm,
        zonaHoraria: EVG.zonaHoraria,
      },
      motivo: 'El Vigía para Moto',
    },
    admin.token,
  );
  expect(z.estado, JSON.stringify(z.datos)).toBe(201);
  const persona = await m.cuenta('cliente', 'Luis Pasajero');
  const cuerpos: Record<string, unknown>[] = [];
  const original = globalThis.fetch;
  vi.stubGlobal('fetch', async (url: RequestInfo | URL, init?: RequestInit) => {
    if (!String(url).includes('googleapis.com')) return original(url, init);
    cuerpos.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
    const lista = respuestas[Math.min(cuerpos.length - 1, respuestas.length - 1)] ?? [];
    return Response.json({ suggestions: lista });
  });
  const buscar = (q: string) =>
    m.llamar(
      'GET',
      `/datos/lugares/sugerencias?q=${encodeURIComponent(q)}&sesion=sesion-prueba-1&lat=${EVG.lat}&lng=${EVG.lng}`,
      undefined,
      persona.token,
    );
  return { buscar, cuerpos };
}
const lugar = (id: string, texto: string) => ({
  placePrediction: { placeId: id, text: { text: texto } },
});

describe('C-DIRECCION-OTRO-PAIS · buscar una dirección de otro país', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reconoce el país escrito, con o sin tilde, y no inventa uno', () => {
    expect(paisEnElTexto('Avenida Bolívar, El Vigía, Venezuela')).toBe('VE');
    expect(paisEnElTexto('Ica, Perú')).toBe('PE');
    expect(paisEnElTexto('Grand River Ave, Novi, United States')).toBe('US');
    expect(paisEnElTexto('Avenida Bolívar, El Vigía')).toBeNull();
    expect(paisEnElTexto('Venezuelana 12')).toBeNull();
  });

  it('con el país escrito busca en ese país, sin el sesgo de la ciudad de la persona', async () => {
    const { buscar, cuerpos } = await personaEnElVigia([
      [lugar('ChIJ_novi_000001', 'Grand River Ave, Novi, MI, USA')],
    ]);
    const r = await buscar('Grand River Ave, Novi, United States');
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(cuerpos[0]).toMatchObject({ includedRegionCodes: ['us'] });
    expect(cuerpos[0]).not.toHaveProperty('locationBias');
  });

  it('sin país escrito y sin resultados en el suyo, busca en todo el mundo', async () => {
    const { buscar, cuerpos } = await personaEnElVigia([
      [],
      [lugar('ChIJ_lejos_000001', 'Lugar, Otro país')],
    ]);
    const r = await buscar('Lugar raro de otro lado');
    expect(r.datos.sugerencias.map((s: { texto: string }) => s.texto)).toEqual([
      'Lugar, Otro país',
    ]);
    expect(cuerpos).toHaveLength(2);
    expect(cuerpos[0]).toMatchObject({ includedRegionCodes: ['ve'] });
    expect(cuerpos[1]).not.toHaveProperty('includedRegionCodes');
    expect(cuerpos[1]).not.toHaveProperty('locationBias');
  });

  it('con resultados en su país no busca afuera (C-DESTINO-TABULADOR sigue igual)', async () => {
    const { buscar, cuerpos } = await personaEnElVigia([
      [lugar('ChIJ_vigia_00001', 'KM 9, El Vigía')],
    ]);
    await buscar('KM 9');
    expect(cuerpos).toHaveLength(1);
    expect(cuerpos[0]).toMatchObject({ includedRegionCodes: ['ve'] });
    expect(cuerpos[0]).toHaveProperty('locationBias');
  });
});

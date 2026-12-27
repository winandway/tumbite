import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';

/**
 * C-LUGARES-SANCIONADOS (27 dic 2026, tercer correo de Stripe) — todos los países. El buscador de
 * direcciones entregaba los lugares de Google sin pasarlos por el bloqueo: en «Deliver to» se podía
 * elegir «Cuba» o «La Habana, Cuba». Aquí Google se simula con lo que respondió en producción.
 */
const LLAVE = 'llave-de-prueba-de-google-places-123';
type Prediccion = [
  id: string,
  texto: string,
  principal?: string,
  secundario?: string,
  tipos?: string[],
];

function conGoogle(predicciones: Prediccion[], detalle: Record<string, unknown> = {}) {
  const llamadas: string[] = [];
  const respuesta = { detalle };
  vi.stubGlobal('fetch', async (url: RequestInfo | URL) => {
    llamadas.push(String(url));
    if (String(url).includes('places:autocomplete'))
      return Response.json({
        suggestions: predicciones.map(([placeId, texto, principal, secundario, types]) => ({
          placePrediction: {
            placeId,
            text: { text: texto },
            ...(types ? { types } : {}),
            structuredFormat: {
              mainText: { text: principal ?? texto },
              ...(secundario === undefined ? {} : { secondaryText: { text: secundario } }),
            },
          },
        })),
      });
    return Response.json(respuesta.detalle);
  });
  const m = mundo({ GOOGLE_PLACES_KEY: LLAVE }, { host: 'divoox.com' });
  return { m, llamadas, respuesta };
}
const buscar = (m: ReturnType<typeof mundo>, q: string, idioma = 'en') =>
  m.llamar('GET', `/datos/lugares/sugerencias?q=${encodeURIComponent(q)}`, undefined, undefined, {
    'x-idioma': idioma,
    'cf-ipcountry': 'US',
  });
const textos = (r: { datos: { sugerencias?: { texto: string }[] } }) =>
  (r.datos.sugerencias ?? []).map((s) => s.texto);

afterEach(() => vi.unstubAllGlobals());

describe('C-LUGARES-SANCIONADOS · las sugerencias', () => {
  it('ningún lugar sancionado sale, en inglés ni en español; los demás siguen', async () => {
    const malos = [
      'Cuba',
      'La Habana, Cuba',
      'Havana, Cuba',
      'Varadero, Cuba',
      'Santiago de Cuba, Cuba',
      'Camagüey, Cuba',
      'Holguín, Cuba',
      'Guantánamo, Cuba',
      'Tehran, Tehran Province, Iran',
      'Teherán, Irán',
      'Pyongyang, North Korea',
      'Pionyang, Corea del Norte',
      'Damascus, Syria',
      'Damasco, Siria',
      'Crimea',
      'Yalta, Crimea',
      'Donetsk, Donetsk Oblast, Ukraine',
      'Donetsk, óblast de Donetsk, Ucrania',
      'Mariupol, Donetsk Oblast, Ukraine',
      'Luhansk, Luhansk Oblast, Ukraine',
      'Lugansk, Óblast de Lugansk, Ucrania',
    ];
    const buenos = [
      'Cuba, MO, USA',
      'Little Havana, Miami, FL, USA',
      "Vicente's Cuban Cuisine, Detroit, MI, USA",
      'Calle Cuba, Caracas, Venezuela',
      'Kyiv, Ukraine',
      'Seoul, South Korea',
    ];
    const { m } = conGoogle(
      [...malos, ...buenos].map((t, i) => [`ChIJ_lugar_${String(i).padStart(6, '0')}`, t]),
    );
    for (const idioma of ['en', 'es'])
      expect(textos(await buscar(m, 'algo que buscar', idioma)), idioma).toEqual(buenos);
  });

  it('«Cuba» a secas, sin texto secundario, no sale aunque se escriba a medias («cub»)', async () => {
    // 27 dic 2026: en vivo Google también lo dio en el alfabeto de quien escribe («Куба»).
    const { m } = conGoogle(
      ['Cuba', 'Куба', 'Κούβα', 'كوبا', 'キューバ', '쿠바'].map((t, i) => [
        `ChIJ_cuba_000000${i}`,
        t,
        t,
      ]),
    );
    const r = await buscar(m, 'cub');
    expect(r.estado).toBe(200);
    expect(textos(r)).toEqual([]);
  });

  it('un país entero nunca es una dirección: no sale, en el idioma que venga', async () => {
    const PAIS = ['country', 'political', 'geocode'];
    const { m } = conGoogle([
      ['ChIJ_pais_00000001', 'Kupa', 'Kupa', undefined, PAIS],
      ['ChIJ_pais_00000002', 'Irã', 'Irã', undefined, PAIS],
      ['ChIJ_pais_00000003', 'شام', 'شام', undefined, PAIS],
      ['ChIJ_calle_0000001', 'Calle Siria, Caracas', undefined, undefined, ['route', 'geocode']],
      ['ChIJ_pueblo_000001', 'Cuba, MO, USA', undefined, undefined, ['locality', 'political']],
    ]);
    expect(textos(await buscar(m, 'algo'))).toEqual(['Calle Siria, Caracas', 'Cuba, MO, USA']);
  });

  it('el nombre de un lugar sancionado a secas da la lista vacía y no llama a Google', async () => {
    const { m, llamadas } = conGoogle([['ChIJ_pueblo_000001', 'Cuba, MO, USA']]);
    for (const q of [
      'cuba',
      'Cuba',
      'CUBA ',
      'República de Cuba',
      'Republic of Cuba',
      'iran',
      'Irán',
      'North Korea',
      'corea del norte',
      'Syria',
      'siria',
      'Crimea',
      'Donetsk',
      'Luhansk',
      'La Habana, Cuba',
      ...['Куба', 'Κούβα', 'كوبا', 'キューバ', '쿠바', '古巴'],
    ]) {
      const r = await buscar(m, q);
      expect(r.estado, q).toBe(200);
      expect(r.datos, q).toEqual({ sugerencias: [], sinServicio: true });
      expect(llamadas, q).toEqual([]);
    }
    expect(textos(await buscar(m, 'Cuba, Missouri'))).toEqual(['Cuba, MO, USA']);
  });

  it('pedir un país sancionado por su código tampoco entrega nada', async () => {
    const { m, llamadas } = conGoogle([['ChIJ_malo_00000001', 'Calle 23']]);
    const r = await m.llamar('GET', '/datos/lugares/sugerencias?q=calle%2023&pais=CU');
    expect(textos(r)).toEqual([]);
    expect(llamadas).toEqual([]);
  });
});

describe('C-LUGARES-SANCIONADOS · el punto por su id', () => {
  const pais = (shortText: string, types = ['country', 'political']) => ({ shortText, types });
  it('un id de un lugar sancionado se rechaza sin coordenadas', async () => {
    const { m, respuesta } = conGoogle([]);
    for (const detalle of [
      {
        location: { latitude: 23.1136, longitude: -82.3666 },
        formattedAddress: 'Havana, Cuba',
        addressComponents: [pais('CU')],
      },
      // Solo el código, solo el texto o solo el punto: cualquiera basta.
      {
        location: { latitude: 0, longitude: 0 },
        formattedAddress: 'X',
        addressComponents: [pais('IR')],
      },
      { location: { latitude: 0, longitude: 0 }, formattedAddress: 'Damascus, Syria' },
      { location: { latitude: 39.03, longitude: 125.75 }, formattedAddress: 'Punto' },
      {
        location: { latitude: 47.1, longitude: 37.55 },
        formattedAddress: 'Mariupol',
        addressComponents: [
          pais('UA'),
          {
            longText: 'Donetsk Oblast',
            shortText: 'Donetsk Oblast',
            types: ['administrative_area_level_1', 'political'],
          },
        ],
      },
    ]) {
      respuesta.detalle = detalle;
      const r = await m.llamar('GET', '/datos/lugares/punto/ChIJ_guardado_00001');
      expect(r.estado, JSON.stringify(detalle)).toBe(451);
      expect(r.datos.codigo).toBe('direccion_no_permitida');
      expect(r.datos).not.toHaveProperty('punto');
      expect(JSON.stringify(r.datos)).not.toMatch(/cuba|iran|syria|korea/i);
    }
  });
  it('Novi, Valencia y Cuba (Misuri) sí entregan su punto', async () => {
    const { m, respuesta } = conGoogle([]);
    for (const [lat, lng, dir, iso] of [
      [42.48, -83.47, 'Novi, MI, USA', 'US'],
      [10.18, -68.0, 'Valencia, Carabobo, Venezuela', 'VE'],
      [38.06, -91.4, 'Cuba, MO 65453, USA', 'US'],
    ] as const) {
      respuesta.detalle = {
        location: { latitude: lat, longitude: lng },
        formattedAddress: dir,
        addressComponents: [pais(iso)],
      };
      const r = await m.llamar('GET', '/datos/lugares/punto/ChIJ_guardado_00001');
      expect(r.estado, dir).toBe(200);
      expect(r.datos.punto).toEqual({ lat, lng });
    }
  });
});

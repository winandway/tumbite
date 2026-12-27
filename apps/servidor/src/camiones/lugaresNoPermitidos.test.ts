import { afterEach, describe, expect, it, vi } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import { CARGA, MANANA, escena } from '../pruebas/camiones';

/**
 * C-GEOBLOQUEO-SANCIONES en Camiones (27 dic 2026, Stripe por Gerencia) — todos los países. Ninguna
 * recogida ni entrega puede quedar en un lugar sancionado, por lo escrito o por el punto del mapa.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  usarTransporteCorreo(null);
});
const LA_HABANA = { lat: 23.1, lng: -82.36 };
const NO = { estado: 451, datos: { codigo: 'direccion_no_permitida' } };

describe('C-GEOBLOQUEO-SANCIONES: Camiones no recoge ni entrega en lugares sancionados', () => {
  it('publicar para todos o pedir un camión: 451 por la dirección y por el punto, y no queda nada guardado', async () => {
    const s = await escena();
    const ana = await s.camionero('Ana Fletes');
    await s.encender();
    const malas = [
      { recoger: 'Calle 23, La Habana, Cuba' },
      { entregar: 'Calle 23, La Habana, Cuba' },
      { entregar: 'Simferopol, Crimea' },
      { entregar: 'Teherán, Irán' },
      { recogerLat: LA_HABANA.lat, recogerLng: LA_HABANA.lng },
      { entregarLat: LA_HABANA.lat, entregarLng: LA_HABANA.lng },
    ];
    for (const mala of malas)
      for (const camion of [{}, { camionId: ana.camion }])
        expect(
          await s.yo('POST', '/datos/camiones/cargas', { ...CARGA, ...mala, ...camion }),
          JSON.stringify(mala),
        ).toMatchObject(NO);
    const n = await s.m.DB.prepare('SELECT COUNT(*) AS n FROM camiones_cargas').first();
    expect(n).toEqual({ n: 0 });
    // «Cuba» en medio de una dirección de Venezuela no es Cuba.
    await s.publicar({ entregar: 'Calle Cuba, casa 4, La Guaira' });
  });

  it('cambiar la ruta de una carga abierta: 451, y la carga se queda como estaba', async () => {
    const s = await escena();
    await s.encender();
    const id = await s.publicar();
    for (const mala of [
      { entregar: 'Matanzas, Cuba' },
      { entregarLat: LA_HABANA.lat, entregarLng: LA_HABANA.lng },
    ])
      expect(
        await s.yo('PUT', `/datos/camiones/cargas/${id}`, { ...CARGA, ...mala }),
      ).toMatchObject(NO);
    const g = await s.m.DB.prepare('SELECT entregar, entregar_lat FROM camiones_cargas').first();
    expect(g).toEqual({ entregar: CARGA.entregar, entregar_lat: null });
  });

  it('el acuerdo no lleva la carga a un lugar sancionado, ni se acepta si ya lo trae', async () => {
    const s = await escena();
    const ana = await s.camionero('Ana Fletes');
    await s.encender();
    const id = await s.publicar();
    const ruta = `/datos/conductor/camiones/cargas/${id}`;
    expect((await ana.yo('PUT', `${ruta}/respuesta`, { precio: 4_000 })).estado).toBe(200);
    const { queLleva, recoger, entregar } = CARGA;
    const tarjeta = { queLleva, recoger, entregar, dia: MANANA, precio: 4_000 };
    expect(
      await ana.yo('POST', `${ruta}/acuerdo`, { ...tarjeta, entregar: 'Matanzas, Cuba' }),
    ).toMatchObject(NO);
    const buena = await ana.yo('POST', `${ruta}/acuerdo`, tarjeta);
    expect(buena.estado, JSON.stringify(buena.datos)).toBe(201);
    const aceptar = `/datos/camiones/acuerdos/${buena.datos.acuerdo.id}/aceptar`;
    await s.m.DB.prepare("UPDATE camiones_acuerdos SET entregar = 'Matanzas, Cuba'").run();
    expect(await s.yo('POST', aceptar)).toMatchObject(NO);
    await s.m.DB.prepare('UPDATE camiones_acuerdos SET entregar = ?').bind(entregar).run();
    const punto = (lat: number | null, lng: number | null) =>
      s.m.DB.prepare('UPDATE camiones_cargas SET entregar_lat = ?, entregar_lng = ?')
        .bind(lat, lng)
        .run();
    await punto(LA_HABANA.lat, LA_HABANA.lng);
    expect(await s.yo('POST', aceptar)).toMatchObject(NO);
    // Una carga guardada antes con un punto así tampoco se contesta ni se abre a todos.
    expect(await ana.yo('PUT', `${ruta}/respuesta`, { precio: 5_000 })).toMatchObject(NO);
    expect(await s.yo('POST', `/datos/camiones/cargas/${id}/abrir`)).toMatchObject(NO);
    await punto(null, null);
    expect((await s.yo('POST', aceptar)).estado).toBe(200);
  });

  it('publicar otra vez una carga vieja con un punto así: 451', async () => {
    const s = await escena();
    await s.encender();
    const id = await s.publicar();
    await s.m.DB.prepare(
      "UPDATE camiones_cargas SET estado = 'cerrada', recoger_lat = ?, recoger_lng = ?",
    )
      .bind(LA_HABANA.lat, LA_HABANA.lng)
      .run();
    expect(
      await s.yo('POST', `/datos/camiones/cargas/${id}/repetir`, { dia: MANANA }),
    ).toMatchObject(NO);
  });

  it('un pueblo de Venezuela que se llama igual, con su punto en el mapa, se acuerda y se acepta', async () => {
    const s = await escena();
    const ana = await s.camionero('Ana Fletes');
    await s.encender();
    const pueblo = { entregar: 'La Habana', entregarLat: 8.6, entregarLng: -71.65 };
    const id = await s.publicar(pueblo);
    const ruta = `/datos/conductor/camiones/cargas/${id}`;
    expect((await ana.yo('PUT', `${ruta}/respuesta`, { precio: 4_000 })).estado).toBe(200);
    const { queLleva, recoger } = CARGA;
    const tarjeta = { queLleva, recoger, entregar: 'La Habana', dia: MANANA, precio: 4_000 };
    // Si el conductor escribe otro lugar, el punto de la carga no lo tapa.
    expect(
      await ana.yo('POST', `${ruta}/acuerdo`, { ...tarjeta, entregar: 'Varadero' }),
    ).toMatchObject(NO);
    const r = await ana.yo('POST', `${ruta}/acuerdo`, tarjeta);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const aceptado = await s.yo('POST', `/datos/camiones/acuerdos/${r.datos.acuerdo.id}/aceptar`);
    expect(aceptado.estado, JSON.stringify(aceptado.datos)).toBe(200);
  });
});

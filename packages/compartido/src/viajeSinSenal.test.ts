import { describe, expect, it } from 'vitest';
import {
  type PasoGuardado,
  TEXTOS_SIN_SENAL,
  codigoCoincide,
  enviarPasosGuardados,
  filaVigente,
  huellaCodigo,
  metrosDeLectura,
  seReintenta,
  sha256Texto,
  textoPasoGuardado,
  viajeConPasosGuardados,
  esPasoGuardable,
  marcaDeParada,
  paradaDelPaso,
} from './viajeSinSenal';

/**
 * C-VIAJE-SIN-SENAL (12 dic 2026, orden de Richard) — todos los países y servicios con conductor.
 * La parte pura que comparten Driver y el servidor: la huella del código, la pantalla que avanza
 * sin señal y el envío en orden cuando vuelve.
 */
const paso = (p: PasoGuardado['paso'], operacionId = 'v1', hechoEn = 1_765_540_000_000) =>
  ({ operacionId, paso: p, cuerpo: {}, clave: `k-${p}`, hechoEn, lectura: null }) as PasoGuardado;
const sinRed = Object.assign(new Error('sin red'), { estado: 0 });
const rechazo = Object.assign(new Error('El código no coincide.'), { estado: 409 });

describe('C-VIAJE-SIN-SENAL: la huella del código', () => {
  it('SHA-256 da los valores conocidos', () => {
    expect(sha256Texto('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    expect(sha256Texto('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(sha256Texto('a'.repeat(70))).toHaveLength(64);
  });

  it('comprueba el código sin conexión, atado al viaje y a su uso', () => {
    const h = huellaCodigo('viaje-1', '4821');
    expect(codigoCoincide(h, 'viaje-1', '4821')).toBe(true);
    expect(codigoCoincide(h, 'viaje-1', '4822')).toBe(false);
    // La huella de un viaje no sirve para otro, ni la de recogida para la entrega.
    expect(codigoCoincide(h, 'viaje-2', '4821')).toBe(false);
    expect(codigoCoincide(h, 'viaje-1', '4821', 'entrega')).toBe(false);
    // Con un servidor que todavía no la manda no se sabe: decide el servidor al sincronizar.
    expect(codigoCoincide(null, 'viaje-1', '4821')).toBeNull();
    expect(h).not.toContain('4821');
  });
});

describe('C-VIAJE-SIN-SENAL: la pantalla avanza sin señal', () => {
  const viaje = { id: 'v1', estado: 'asignado', llego_en: null as string | null };

  it('los pasos guardados se ven encima de lo último que dijo el servidor', () => {
    const v = viajeConPasosGuardados(viaje, [paso('llegue'), paso('iniciar')]);
    expect(v.estado).toBe('en_curso');
    // La espera corre desde que deslizó «Llegué».
    expect(viajeConPasosGuardados(viaje, [paso('llegue')]).llego_en).toBe('2025-12-12 11:46:40');
    // Pasos de otro viaje, o que no corresponden, no cambian nada.
    expect(viajeConPasosGuardados(viaje, [paso('terminar'), paso('llegue', 'otro')])).toBe(viaje);
  });

  it('lo que el servidor ya tiene sale de la fila', () => {
    const fila = [paso('llegue'), paso('iniciar'), paso('llegue', 'otro')];
    expect(filaVigente(fila, { id: 'v1', estado: 'conductor_llego' }).map((p) => p.paso)).toEqual([
      'iniciar',
      'llegue',
    ]);
    expect(filaVigente(fila, null)).toHaveLength(3);
  });

  it('mide la lectura guardada contra el punto', () => {
    const lectura = { lat: 8.3196, lng: -62.6486, precisionM: 9, tomadaEn: 1 };
    expect(metrosDeLectura(lectura, { lat: 8.3196, lng: -62.6486 })).toBeLessThan(5);
    expect(metrosDeLectura(null, { lat: 1, lng: 1 })).toBeNull();
    expect(metrosDeLectura(lectura, { lat: null, lng: null })).toBeNull();
  });
});

describe('C-VIAJE-SIN-SENAL: el envío cuando vuelve la señal', () => {
  it('sin señal no se pierde ni se desordena nada', async () => {
    const fila = [paso('llegue'), paso('iniciar')];
    const r = await enviarPasosGuardados(fila, async () => {
      throw sinRed;
    });
    expect(r).toEqual({ fila, enviados: 0, devueltos: [] });
  });

  it('manda en orden y se detiene donde se corta la señal', async () => {
    const mandados: string[] = [];
    const r = await enviarPasosGuardados(
      [paso('llegue'), paso('iniciar'), paso('terminar')],
      async (p) => {
        if (p.paso === 'iniciar') throw sinRed;
        mandados.push(p.paso);
      },
    );
    expect(mandados).toEqual(['llegue']);
    expect(r.enviados).toBe(1);
    expect(r.fila.map((p) => p.paso)).toEqual(['iniciar', 'terminar']);
  });

  it('si el servidor devuelve un paso, se sueltan los de ese viaje y se dice su mensaje', async () => {
    const mandados: string[] = [];
    const r = await enviarPasosGuardados(
      [paso('iniciar'), paso('terminar'), paso('llegue', 'otro')],
      async (p) => {
        if (p.paso === 'iniciar') throw rechazo;
        mandados.push(`${p.operacionId}:${p.paso}`);
      },
    );
    expect(mandados).toEqual(['otro:llegue']);
    expect(r.fila).toEqual([]);
    expect(r.devueltos).toEqual([
      { paso: 'iniciar', operacionId: 'v1', mensaje: 'El código no coincide.' },
    ]);
  });

  it('C-RECHAZO-NO-SE-PIERDE: si devuelve pasos de dos viajes, se dicen los dos', async () => {
    const r = await enviarPasosGuardados(
      [paso('terminar', 'viejo'), paso('llegue', 'nuevo')],
      async () => {
        throw rechazo;
      },
    );
    expect(r.fila).toEqual([]);
    expect(r.devueltos.map((d) => d.operacionId)).toEqual(['nuevo', 'viejo']);
  });

  it('un paso viejo de OTRO viaje que no sale nunca frena lo del viaje de ahora', async () => {
    const vieja = paso('llegue', 'viejo');
    for (const falla of [sinRed, Object.assign(new Error('caído'), { estado: 500 })]) {
      const mandados: string[] = [];
      const r = await enviarPasosGuardados(
        [vieja, paso('llegue', 'nuevo'), paso('iniciar', 'nuevo')],
        async (p) => {
          if (p.operacionId === 'viejo') throw falla;
          mandados.push(`${p.operacionId}:${p.paso}`);
        },
      );
      expect(mandados).toEqual(['nuevo:llegue', 'nuevo:iniciar']);
      // La vieja no se pierde: sigue guardada para el próximo intento.
      expect(r).toEqual({ fila: [vieja], enviados: 2, devueltos: [] });
    }
  });

  it('sin conexión, sesión por renovar o servidor caído se reintenta; una respuesta clara no', () => {
    expect([0, 401, 408, 500, 503].every((estado) => seReintenta({ estado }))).toBe(true);
    expect([400, 404, 409, 429].some((estado) => seReintenta({ estado }))).toBe(false);
    expect(seReintenta(new TypeError('Network request failed'))).toBe(true);
  });
});

describe('C-PASO-GUARDADO-ANTES: los pasos de una parada también se guardan', () => {
  const viaje = {
    id: 'v1',
    estado: 'en_curso',
    paradas: [
      { orden: 1, estado: 'pendiente', llegoEn: null },
      { orden: 2, estado: 'pendiente', llegoEn: null },
    ],
  };
  const guardado = (p: string) =>
    ({
      operacionId: 'v1',
      paso: p,
      cuerpo: {},
      clave: p,
      hechoEn: 0,
      lectura: null,
    }) as PasoGuardado;

  it('llegar, seguir y saltar se guardan; cualquier otra ruta no', () => {
    for (const p of ['llegue', 'seguir', 'saltar'])
      expect(esPasoGuardable(`paradas/1/${p}`)).toBe(true);
    for (const p of ['paradas/x/llegue', 'paradas/1/borrar', 'calificar', 'paradas/1/llegue/2'])
      expect(esPasoGuardable(p)).toBe(false);
  });

  it('la pantalla avanza de parada en parada sin señal, con la hora en que deslizó', () => {
    const v = viajeConPasosGuardados(viaje, [guardado('paradas/1/llegue')]);
    expect(v.paradas[0]).toEqual({ orden: 1, estado: 'en_parada', llegoEn: '1970-01-01 00:00:00' });
    const w = viajeConPasosGuardados(
      viaje,
      ['paradas/1/llegue', 'paradas/1/seguir', 'paradas/2/saltar'].map(guardado),
    );
    expect(w.paradas.map((q) => [q.orden, q.estado])).toEqual([[1, 'visitada']]);
    // Lo que ya no corresponde se ignora: el mismo viaje.
    expect(viajeConPasosGuardados(viaje, [guardado('paradas/1/seguir')])).toBe(viaje);
  });
});

describe('C-PASO-GUARDADO-ANTES: la parada se reconoce aunque cambie de número', () => {
  const A = { lat: 1, lng: 1 };
  const B = { lat: 2, lng: 2 };
  const antes = [
    { orden: 1, ...A },
    { orden: 2, ...B },
    { orden: 3, ...A },
  ];
  it('por su número y, si el servidor la numeró de nuevo, por su sitio y su punto', () => {
    const marca = marcaDeParada(antes, 2);
    expect(marca).toEqual({ ...B, despues: 1 });
    expect(paradaDelPaso(antes, 2, marca)?.orden).toBe(2);
    const despues = [
      { orden: 4, ...B },
      { orden: 5, ...A },
    ];
    expect(paradaDelPaso(despues, 2, marca)?.orden).toBe(4);
    // La primera ya se saltó: repetir el salto no toma la última, que está en el mismo punto.
    expect(paradaDelPaso(despues, 1, marcaDeParada(antes, 1))).toBeUndefined();
    // Un paso guardado por una versión sin la marca: solo por número.
    expect(paradaDelPaso(despues, 2, undefined)).toBeUndefined();
  });
});

describe('C-VIAJE-SIN-SENAL: los textos', () => {
  it('dicen que se guardó y que se envía solo, en español y en inglés, sin culpar al conductor', () => {
    expect(textoPasoGuardado('llegue', 'es')).toBe(
      'Sin conexión: guardamos tu llegada y la enviamos apenas vuelva la señal.',
    );
    expect(textoPasoGuardado('llegue', 'en')).toBe(
      'No connection: we saved your arrival and will send it as soon as the signal is back.',
    );
    for (const idioma of ['es', 'en'] as const)
      for (const texto of Object.values(TEXTOS_SIN_SENAL[idioma]))
        expect(texto).not.toMatch(/error|revisa tu|check your|inténtalo|try again later/i);
    expect(Object.keys(TEXTOS_SIN_SENAL.es)).toEqual(Object.keys(TEXTOS_SIN_SENAL.en));
  });

  // C-RECHAZO-NO-SE-PIERDE: Android corta el título del cuadro a dos renglones (visto en el emulador).
  it('el título del paso que no entró cabe entero en el cuadro', () => {
    for (const idioma of ['es', 'en'] as const)
      expect(TEXTOS_SIN_SENAL[idioma].devuelto.length).toBeLessThanOrEqual(40);
  });
});

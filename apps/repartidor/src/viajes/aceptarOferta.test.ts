import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRespuestaUnica } from '../../../../packages/movil/src/respuestaUnica';
import { crearNumeroDeCarga } from '../cargaViva';
import {
  MS_REPREGUNTAR_AVISO,
  ESPERA_CALLADA_S,
  MARGEN_SIN_VIAJE_MS,
  TOPE_LECTURA_MS,
  aceptarTrabajo,
  avisoTrasLectura,
  esDuda,
  seVence,
  textoAvisoAceptar,
  textoEsperaAceptar,
  type AvisoAceptar,
} from './aceptarOferta';

/**
 * C-ACEPTAR-NO-SE-PEGA (28 dic 2026) — todos los países · Driver, viajes, envíos y comida. Con señal
 * lenta, tras aceptar la app se quedaba «guindada»: hasta cuatro preguntas en fila, muda, y una carga
 * vieja podía borrar el viaje recién aceptado.
 */
const leerArchivo = (r: string) => readFileSync(join(import.meta.dirname, '..', r), 'utf8');
const enMs = <T>(ms: number, v: T) => new Promise<T>((listo) => setTimeout(() => listo(v), ms));
const fallaEn = (ms: number, e: unknown) =>
  new Promise<never>((_, falla) => setTimeout(() => falla(e), ms));
const errorApi = (estado: number, message = '') => Object.assign(new Error(message), { estado });

/** Un teléfono de mentira: lo pintado y las cargas numeradas, como en el inicio. */
function telefono() {
  const numeros = crearNumeroDeCarga();
  const t = {
    viaje: null as string | null,
    confirmado: false,
    preguntas: 0,
    /** Una carga de las de cada pocos segundos: pinta lo que el servidor contestó al pedirla. */
    async cargar(ms: number, contesta: string | null) {
      const n = numeros.nueva();
      const v = await enMs(ms, contesta);
      if (numeros.vale(n, 'viaje')) t.viaje = v;
      return !numeros.vieja(n);
    },
    aceptar: (mandar: () => Promise<unknown>, leer: () => Promise<string | null>) =>
      aceptarTrabajo({
        id: 'v1',
        mandar,
        leer: async () => {
          t.preguntas += 1;
          const n = numeros.nueva();
          const id = await leer();
          return id ? { trabajo: { n, id }, suyos: [id] } : null;
        },
        pintar: ({ n, id }) => {
          if (numeros.vale(n, 'viaje')) t.viaje = id;
        },
        alResolver: numeros.cortar,
        alConfirmar: () => {
          t.confirmado = true;
        },
      }),
  };
  return t;
}

describe('C-ACEPTAR-NO-SE-PEGA', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('con el sí del servidor, una sola pregunta y el viaje está pintado', async () => {
    const t = telefono();
    const r = t.aceptar(
      () => enMs(2000, { ok: true }),
      () => enMs(2000, 'v1'),
    );
    await vi.advanceTimersByTimeAsync(4000);
    expect(t.viaje).toBe('v1');
    expect(t.preguntas).toBe(1);
    expect(await r).toEqual({ tipo: 'listo' });
  });

  it('una carga pedida antes del sí no borra el viaje aunque llegue la última', async () => {
    const t = telefono();
    const vieja = t.cargar(9000, null);
    const r = t.aceptar(
      () => enMs(1000, { ok: true }),
      () => enMs(1000, 'v1'),
    );
    await vi.advanceTimersByTimeAsync(9000);
    expect((await r).tipo).toBe('listo');
    // No pinta y no cuenta como lectura buena.
    expect(await vieja).toBe(false);
    expect(t.viaje).toBe('v1');
    // La siguiente sí manda: si el servidor dice que ya no lo tiene, se quita.
    const nueva = t.cargar(100, null);
    await vi.advanceTimersByTimeAsync(100);
    expect(await nueva).toBe(true);
    expect(t.viaje).toBeNull();
  });

  it('entre dos cargas cruzadas gana la que se pidió después', async () => {
    const t = telefono();
    const primera = t.cargar(3000, null);
    const segunda = t.cargar(1000, 'v1');
    await vi.advanceTimersByTimeAsync(3000);
    await Promise.all([primera, segunda]);
    expect(t.viaje).toBe('v1');
  });

  it('si el servidor dice que tiene otro viaje, o ninguno, nunca se pinta el aceptado', async () => {
    for (const suyo of ['v2', null]) {
      const t = telefono();
      const r = t.aceptar(
        () => enMs(10, { ok: true }),
        () => enMs(10, suyo),
      );
      await vi.advanceTimersByTimeAsync(20);
      expect(await r).toEqual({ tipo: 'confirmado' });
      expect(t.viaje).toBeNull();
    }
  });

  it('un «no» del servidor lo dice con su motivo, sin buscar ni pintar un viaje', async () => {
    const t = telefono();
    const no = errorApi(409, 'Otro conductor ya tomó este viaje.');
    const r = t.aceptar(
      () => fallaEn(500, no).catch((e: unknown) => Promise.reject(e)),
      () => enMs(1, 'v1'),
    );
    await vi.advanceTimersByTimeAsync(600);
    expect(await r).toEqual({ tipo: 'rechazado', error: no });
    expect(t.preguntas).toBe(0);
    expect(t.viaje).toBeNull();
  });

  it('sin respuesta no se sabe: pregunta enseguida, y solo si es suyo sale', async () => {
    for (const [suyo, pintado] of [
      ['v1', 'v1'],
      [null, null],
    ] as const) {
      const t = telefono();
      const r = t.aceptar(
        () => fallaEn(30_000, errorApi(0)),
        () => enMs(800, suyo),
      );
      await vi.advanceTimersByTimeAsync(30_000);
      expect(await r).toMatchObject({ tipo: 'duda', error: { estado: 0 } });
      expect(t.confirmado).toBe(false);
      expect(t.viaje).toBeNull();
      await vi.advanceTimersByTimeAsync(800);
      expect(t.viaje).toBe(pintado);
    }
  });

  it('qué es un «no» claro y qué es una duda', () => {
    for (const e of [400, 403, 404, 409, 422]) expect(esDuda(errorApi(e)), `${e}`).toBe(false);
    for (const e of [0, 408, 429, 500, 503]) expect(esDuda(errorApi(e)), `${e}`).toBe(true);
    expect(esDuda(new Error('cualquiera'))).toBe(true);
  });

  it('es suyo pero sus datos no llegan: no se queda pegado, y si llegan tarde salen', async () => {
    const t = telefono();
    const r = t.aceptar(
      () => enMs(10, { ok: true }),
      () => enMs(TOPE_LECTURA_MS + 5000, 'v1'),
    );
    await vi.advanceTimersByTimeAsync(20 + TOPE_LECTURA_MS);
    expect(await r).toEqual({ tipo: 'confirmado' });
    await vi.advanceTimersByTimeAsync(5000);
    expect(t.viaje).toBe('v1');
  });

  it('la oferta de prueba del timbre se cierra sin buscar un viaje', async () => {
    const t = telefono();
    const r = t.aceptar(
      () => enMs(10, { ok: true, prueba: true }),
      () => enMs(10, 'v1'),
    );
    await vi.advanceTimersByTimeAsync(10);
    expect(await r).toEqual({ tipo: 'prueba' });
    expect(t.preguntas).toBe(0);
    expect(t.confirmado).toBe(false);
  });

  it('dos toques seguidos mandan un solo aceptar', async () => {
    const mandar = vi.fn(() => enMs(500, { ok: true }));
    const t = telefono();
    const correr = crearRespuestaUnica<'aceptar'>(() => undefined);
    const tocar = () => correr('aceptar', () => t.aceptar(mandar, () => enMs(10, 'v1')));
    const dos = Promise.all([tocar(), tocar()]);
    await vi.advanceTimersByTimeAsync(600);
    expect(await dos).toEqual([true, false]);
    expect(mandar).toHaveBeenCalledTimes(1);
  });
});

describe('C-ACEPTAR-NO-SE-PEGA · lo que ve mientras tanto', () => {
  it('la cuenta en cero cierra la hoja, aunque el envío siga colgado; solo se queda si ya es suya', () => {
    expect(seVence(0, true)).toBe(false);
    expect(seVence(0, false)).toBe(true);
    expect(seVence(3, false)).toBe(false);
  });

  it('la espera se dice a los tres segundos, y que ya es suyo solo cuando el servidor lo dijo', () => {
    const p = { idioma: 'es', de: 'viaje' as const, confirmada: false };
    expect(textoEsperaAceptar({ ...p, segundos: null })).toBeNull();
    expect(textoEsperaAceptar({ ...p, segundos: 1 })).toBeNull();
    const lenta = textoEsperaAceptar({ ...p, segundos: ESPERA_CALLADA_S });
    expect(lenta).toMatch(/señal está lenta/);
    expect(lenta).not.toMatch(/tuyo/);
    expect(textoEsperaAceptar({ ...p, segundos: 1, confirmada: true })).toMatch(/es tuyo/);
  });

  it('sin respuesta y con tiempo, la oferta sigue y dice que toque otra vez', () => {
    const p = { idioma: 'es', de: 'pedido' as const, confirmada: false, sinRespuesta: true };
    expect(textoEsperaAceptar({ ...p, segundos: null })).toMatch(/Toca Aceptar otra vez/);
    expect(textoEsperaAceptar({ ...p, segundos: 0 })).toBeNull();
  });

  const aviso = (tipo: AvisoAceptar['tipo']): AvisoAceptar => ({
    tipo,
    de: 'viaje',
    id: 'v1',
    en: 0,
  });
  const lectura = (suyos: string[], ahora = 1000) => ({ de: 'viaje' as const, suyos, ahora });
  it('el aviso se quita si el viaje es suyo y, si no, dice que no quedó con él', () => {
    expect(avisoTrasLectura(aviso('duda'), lectura(['v1']))).toBeNull();
    expect(avisoTrasLectura(aviso('confirmado'), lectura(['v1']))).toBeNull();
    // El servidor puede seguir procesando el «Aceptar»: antes del margen no se dice que no.
    for (const tipo of ['duda', 'confirmado'] as const)
      for (const suyos of [[], ['v2']]) {
        const con = (ms: number) => avisoTrasLectura(aviso(tipo), lectura(suyos, ms))?.tipo;
        expect(con(1500), tipo).toBe(tipo);
        expect(con(MARGEN_SIN_VIAJE_MS), tipo).toBe(tipo);
        expect(con(MARGEN_SIN_VIAJE_MS + 1), tipo).toBe('no_quedo');
      }
    // Y después del margen todavía queda una pregunta programada que lo resuelve.
    expect(Math.max(...MS_REPREGUNTAR_AVISO)).toBeGreaterThan(MARGEN_SIN_VIAJE_MS);
    // Lo que diga la comida no cambia el aviso de un viaje.
    const deViaje = aviso('duda');
    expect(avisoTrasLectura(deViaje, { de: 'pedido', suyos: [], ahora: 1 })).toBe(deViaje);
  });

  it('viaje y comida, en los dos idiomas; el rechazo lleva el motivo del servidor', () => {
    for (const idioma of ['es', 'en'])
      for (const de of ['viaje', 'pedido'] as const)
        for (const tipo of ['confirmado', 'duda', 'no_quedo'] as const)
          expect(
            textoAvisoAceptar({ tipo, de, id: 'x', en: 0 }, idioma).texto.length,
          ).toBeGreaterThan(10);
    const r = textoAvisoAceptar({ ...aviso('rechazado'), motivo: 'Te falta saldo.' }, 'es');
    expect(r.texto).toBe('El viaje no quedó contigo. Te falta saldo.');
  });

  it('cableado: los ids se comparan con el que se aceptó y salen de lo que contestó el servidor', () => {
    const inicio = leerArchivo('Inicio.tsx');
    expect(inicio).toMatch(/const comunes = \{\s+id,/);
    expect(inicio).toContain('{ trabajo: { n, operacion }, suyos: [operacion.id] }');
    expect(inicio).toContain('{ trabajo: { n, e }, suyos: pedidosDe(e) }');
  });

  it('cableado: cada pieza de la carga pasa por su número y nada viejo la pisa', () => {
    const inicio = leerArchivo('Inicio.tsx');
    for (const p of ['estado', 'comida', 'viaje', 'ofertasViaje'])
      expect(inicio).toContain(`numeros.vale(n, '${p}')`);
    expect(inicio).toMatch(/if \(numeros\.vieja\(n\)\) return false;/);
    // El aviso no va encima de una oferta: ahí lo dice la hoja.
    expect(inicio).toMatch(/\{avisoAceptar && !ofertaViaje && !ofertaComida \? \(/);
  });
});

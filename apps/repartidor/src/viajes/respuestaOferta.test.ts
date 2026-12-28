// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-OFERTA-NO-SE-QUEDA-MUDA (28 dic 2026, hallazgo del revisor) — todos los países · Driver. Tocó Aceptar o
 * Rechazar, el envío falló y la hoja sigue ahí: la oferta vuelve a sonar. React y la alarma son los de verdad.
 */
const m = vi.hoisted(() => ({
  estado: 'active' as string,
  oyentes: new Set<(e: string) => void>(),
  sonando: 0,
  puestos: [] as string[],
}));
vi.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return m.estado;
    },
    addEventListener: (_: string, fn: (e: string) => void) => {
      m.oyentes.add(fn);
      return { remove: () => m.oyentes.delete(fn) };
    },
  },
  Platform: { OS: 'android' },
  Vibration: { vibrate: () => undefined, cancel: () => undefined },
}));
vi.mock(
  '@tumbite/movil',
  async () => await import('../../../../packages/movil/src/respuestaUnica'),
);
vi.mock('../grandes/accesibilidad', () => ({ vibracionOferta: () => [0, 1] }));
vi.mock('../../assets/sonidos/oferta_bucle.wav', () => ({ default: 1 }));
vi.mock('expo-audio', () => ({
  createAudioPlayer: () => {
    let suena = false;
    let avisar: (s: { playing: boolean }) => void = () => undefined;
    const apagar = () => {
      if (suena) m.sonando -= 1;
      suena = false;
    };
    return {
      play: () => {
        if (!suena) m.sonando += 1;
        suena = true;
        avisar({ playing: true });
      },
      pause: apagar,
      remove: () => undefined,
      release: apagar,
      seekTo: () => Promise.resolve(),
      addListener: (_: string, fn: (s: { playing: boolean }) => void) => {
        avisar = fn;
      },
    };
  },
}));
vi.mock('@tumbite/oferta-bloqueo', () => ({
  OfertaBloqueo: {
    quitar: () => {
      m.puestos = [];
    },
    mostrar: (id: string) => {
      m.puestos = [id];
      return true;
    },
    volumenes: () => null,
    avisoPuesto: (id: string) => m.puestos.includes(id),
  },
}));
vi.mock('expo-notifications', () => ({
  getPresentedNotificationsAsync: () => Promise.resolve([]),
}));

import { useRespuestaOferta } from './respuestaOferta';

const respirar = () => act(() => new Promise<void>((listo) => setTimeout(listo, 60)));
const cambiar = async (estado: string) => {
  m.estado = estado;
  act(() => m.oyentes.forEach((fn) => fn(estado)));
  await respirar();
};
const sonar = () => vi.waitFor(() => expect([m.sonando, m.puestos]).toEqual([1, []]));
const nada = () => expect([m.sonando, m.puestos]).toEqual([0, []]);

/** La hoja como la pinta Inicio, con el envío en manos de la prueba. */
async function hoja(segundos = 30) {
  let terminar: (salio: boolean) => void = () => undefined;
  const envio = () =>
    new Promise<boolean>((listo) => {
      terminar = listo;
    });
  const venceEn = Date.now() + segundos * 1000;
  const r = renderHook(
    ({ sinRespuesta, confirmada }: { sinRespuesta: boolean; confirmada?: boolean }) =>
      useRespuestaOferta({
        id: 'of-1',
        venceEn,
        idioma: 'es',
        alAceptar: envio,
        alRechazar: envio,
        sinRespuesta,
        confirmada: Boolean(confirmada),
      }),
    { initialProps: { sinRespuesta: false } },
  );
  await sonar();
  return {
    r,
    tocar: async (cual: 'aceptar' | 'rechazar') => {
      act(() => r.result.current[cual]());
      await respirar();
    },
    /** Como Inicio: el Aceptar sin respuesta se dice con `sinRespuesta`; el Rechazar, con `false`. */
    termina: async (salio: boolean, sinRespuesta = false) => {
      act(() => {
        terminar(salio);
        r.rerender({ sinRespuesta });
      });
      await respirar();
    },
  };
}

beforeEach(async () => {
  document.body.innerHTML = '';
  m.estado = 'active';
  await respirar();
  m.puestos = [];
});

describe('el envío de la respuesta falla y la oferta sigue en pantalla', () => {
  it('Aceptar sin respuesta: callada mientras viaja, y después vuelve a sonar', async () => {
    const h = await hoja();
    await h.tocar('aceptar');
    nada();
    await cambiar('background');
    nada();
    await cambiar('active');
    nada();
    await h.termina(true, true);
    await sonar();
    // Otra vez Aceptar: se calla de nuevo, y si vuelve a fallar vuelve a sonar.
    await h.tocar('aceptar');
    nada();
    await h.termina(true, true);
    await sonar();
    // Viva otra vez: al bloquear suena por su aviso y al volver, por el tono. Nunca los dos.
    await cambiar('background');
    expect([m.sonando, m.puestos]).toEqual([0, ['of-1']]);
    await cambiar('active');
    await sonar();
    h.r.unmount();
    await respirar();
    nada();
  });

  it('si falla con la app detrás, sale su aviso', async () => {
    const h = await hoja();
    await h.tocar('aceptar');
    await cambiar('background');
    nada();
    await h.termina(true, true);
    expect([m.sonando, m.puestos]).toEqual([0, ['of-1']]);
    h.r.unmount();
    await respirar();
    nada();
  });

  it('Rechazar que no salió vuelve a sonar; el que salió, no, aunque antes fallara el Aceptar', async () => {
    const h = await hoja();
    await h.tocar('rechazar');
    nada();
    await h.termina(false);
    await sonar();
    await h.tocar('aceptar');
    await h.termina(true, true);
    await sonar();
    await h.tocar('rechazar');
    nada();
    await h.termina(true, true);
    nada();
    h.r.unmount();
  });

  it('si ya venció cuando falla, no suena', async () => {
    const h = await hoja(0.4);
    await h.tocar('aceptar');
    await act(() => new Promise<void>((listo) => setTimeout(listo, 500)));
    await h.termina(true, true);
    nada();
    h.r.unmount();
  });

  it('Inicio dice si el rechazo salió y las dos hojas responden por aquí', () => {
    const leer = (r: string) => readFileSync(join(__dirname, r), 'utf8');
    const inicio = leer('../Inicio.tsx');
    const rechazar = inicio.slice(inicio.indexOf('async function rechazarOferta('));
    expect(rechazar).toMatch(
      /catch \(x\) \{\s*salio = !esDuda\(x\);[\s\S]{0,600}if \(salio\)\s*vencer\([\s\S]{0,250}void cargar\(\);\s*return salio;/,
    );
    for (const h of ['OfertaViaje.tsx', '../grandes/Oferta.tsx'])
      expect(leer(h), h).toMatch(
        /useRespuestaOferta\(\{[\s\S]{0,200}sinRespuesta,\s*confirmada,\s*\}\)/,
      );
  });

  it('Inicio le dice a cada hoja que su Aceptar se quedó sin respuesta', () => {
    const inicio = readFileSync(join(__dirname, '../Inicio.tsx'), 'utf8');
    /** Lo que Inicio le pasa a esa hoja, sin salirse de su etiqueta. */
    const hojaDe = (nombre: string) => {
      const desde = inicio.split(` <${nombre}\n`);
      expect(desde, nombre).toHaveLength(2);
      return desde[1]?.split(/^\s+\/>$/m)[0] ?? '';
    };
    expect(hojaDe('OfertaViajeModal')).toMatch(
      /^\s+sinRespuesta=\{avisoAceptar\?\.id === ofertaViaje\.operacionId\}$/m,
    );
    expect(hojaDe('Oferta')).toMatch(
      /^\s+sinRespuesta=\{avisoAceptar\?\.id === ofertaComida\.id\}$/m,
    );
    // Y el aviso se pone cuando no hubo respuesta: solo con «duda» la hoja se queda.
    expect(inicio).toMatch(
      /if \(r\.tipo !== 'duda'\) \{\s*vencer\(clave\);[\s\S]{0,500}setAvisoAceptar\(\{\s*tipo: r\.tipo,\s*de: cual\.de,\s*id,/,
    );
  });
});

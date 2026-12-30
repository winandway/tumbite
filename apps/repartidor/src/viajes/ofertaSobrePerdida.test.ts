// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-OFERTA-SOBRE-PERDIDA (28 dic 2026, medido en el emulador) — todos los países · Driver. Con «El pasajero
 * canceló la carrera» puesta, las ofertas vencían sin hoja ni tono. La pantalla y la alarma son las de verdad.
 */
const m = vi.hoisted(() => ({ sonando: 0 }));
vi.mock('react-native', async () => {
  const { createElement: h } = await import('react');
  const caja = ({ children, testID }: { children?: ReactNode; testID?: string }) =>
    h('div', { 'data-testid': testID }, children);
  return {
    View: caja,
    ScrollView: caja,
    Image: () => null,
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    Platform: { OS: 'android' },
    Vibration: { vibrate: () => undefined, cancel: () => undefined },
  };
});
vi.mock('react-native-safe-area-context', async () => {
  const { createElement: h } = await import('react');
  return {
    SafeAreaView: ({ children, testID }: { children?: ReactNode; testID?: string }) =>
      h('div', { 'data-testid': testID }, children),
  };
});
vi.mock('@tumbite/movil', async () => {
  const { createElement: h } = await import('react');
  return {
    BotonDriver: (p: { alTocar: () => void; testID: string }) =>
      h('button', { onClick: p.alTocar, 'data-testid': p.testID }),
    Text: ({ children }: { children?: ReactNode }) => h('span', null, children),
    Icono: () => null,
    DK: {},
    FUENTE: {},
    almacenTelefono: { leer: () => Promise.resolve(null), guardar: () => Promise.resolve() },
  };
});
vi.mock('../piezas/recursos', () => ({ IMG: {} }));
vi.mock('../grandes/accesibilidad', () => ({ vibracionOferta: () => [0, 1] }));
vi.mock('../../assets/sonidos/oferta_bucle.wav', () => ({ default: 1 }));
vi.mock('expo-audio', () => ({
  createAudioPlayer: () => {
    let suena = false;
    const apagar = () => {
      if (suena) m.sonando -= 1;
      suena = false;
    };
    return {
      play: () => {
        if (!suena) m.sonando += 1;
        suena = true;
      },
      pause: apagar,
      remove: () => undefined,
      release: apagar,
      seekTo: () => Promise.resolve(),
      addListener: () => undefined,
    };
  },
}));
vi.mock('@tumbite/oferta-bloqueo', () => ({ OfertaBloqueo: null }));
vi.mock('expo-notifications', () => ({
  getPresentedNotificationsAsync: () => Promise.resolve([]),
}));

import { useAlarmaOferta } from '../sonidoOferta';
import { avisoTrasLectura, type AvisoAceptar } from './aceptarOferta';
import {
  ViajePerdidoConOfertas,
  perdidoLeido,
  useViajePerdidoPorMostrar,
  type ViajePerdido,
} from './AvisoViajePerdido';
import { perdidoALaVista, perdidoTrasLectura } from './viajePerdidoLogica';

const VENCE_EN = Date.now() + 30_000;
function HojaDeOferta() {
  useAlarmaOferta('v2', VENCE_EN, 'es');
  return createElement('div', { 'data-testid': 'oferta' });
}

/** El trozo de Inicio que decide: la pantalla con sus ofertas, o lo demás. */
function Trozo(p: { perdido: ViajePerdido; oferta: boolean; viajeId?: string | null }) {
  const vista = useViajePerdidoPorMostrar(p.perdido);
  const ofertas = p.oferta ? createElement(HojaDeOferta) : null;
  const seVe = perdidoALaVista({
    sinLeer: vista.mostrar,
    perdidoId: p.perdido.id,
    viajeId: p.viajeId ?? null,
    conOtroTrabajo: false,
  });
  if (!seVe) return createElement('div', { 'data-testid': 'inicio' }, ofertas);
  return createElement(ViajePerdidoConOfertas, {
    ofertas,
    perdido: p.perdido,
    idioma: 'es',
    alEntendido: vista.entendido,
  });
}

const respirar = () => act(() => new Promise<void>((listo) => setTimeout(listo, 60)));
const perdido = (id: string): ViajePerdido => ({ id, envio: false, motivo: 'cliente_cancelo' });

beforeEach(() => {
  m.sonando = 0;
});
afterEach(cleanup);

describe('C-OFERTA-SOBRE-PERDIDA', () => {
  it('con la pantalla puesta, la oferta se ve y suena; al irse, calla y la pantalla sigue', async () => {
    const p = perdido('a1');
    const r = render(createElement(Trozo, { perdido: p, oferta: false }));
    await respirar();
    expect(r.queryByTestId('viaje-perdido-pantalla')).not.toBeNull();
    r.rerender(createElement(Trozo, { perdido: p, oferta: true }));
    await vi.waitFor(() => expect(m.sonando).toBe(1));
    expect(r.queryByTestId('oferta')).not.toBeNull();
    r.rerender(createElement(Trozo, { perdido: p, oferta: false }));
    await respirar();
    expect(m.sonando).toBe(0);
    expect(r.queryByTestId('viaje-perdido-pantalla')).not.toBeNull();
  });

  it('aceptó la nueva sin haber leído: no tapa el viaje y vuelve al terminarlo, hasta «Entendido»', async () => {
    const p = perdido('a2');
    const r = render(createElement(Trozo, { perdido: p, oferta: false, viajeId: 'v2' }));
    await respirar();
    expect(r.queryByTestId('viaje-perdido-pantalla')).toBeNull();
    r.rerender(createElement(Trozo, { perdido: p, oferta: false }));
    act(() => r.getByTestId('viaje-perdido-entendido').click());
    expect(r.queryByTestId('viaje-perdido-pantalla')).toBeNull();
    expect(perdidoLeido('a2')).toBe(true);
  });

  it('una lectura con el viaje nuevo no borra lo que no ha leído', () => {
    const p = perdido('a3');
    const nadie = () => false;
    expect(perdidoTrasLectura(p, { operacion: { id: 'v2' } }, nadie)).toBe(p);
    expect(perdidoTrasLectura(p, { operacion: null }, nadie)).toBe(p);
    // Ya leído, o si el viaje volvió a ser suyo, se suelta. Lo que diga el servidor manda.
    expect(perdidoTrasLectura(p, { operacion: { id: 'v2' } }, () => true)).toBeNull();
    expect(perdidoTrasLectura(p, { operacion: { id: 'a3' } }, nadie)).toBeNull();
    const otro = perdido('a4');
    expect(perdidoTrasLectura(p, { operacion: null, perdido: otro }, nadie)).toBe(otro);
  });

  it('nunca sale encima de otro trabajo; sí sobre el mismo viaje que perdió', () => {
    const base = { sinLeer: true, perdidoId: 'a', viajeId: null, conOtroTrabajo: false };
    expect(perdidoALaVista(base)).toBe(true);
    expect(perdidoALaVista({ ...base, viajeId: 'a' })).toBe(true);
    expect(perdidoALaVista({ ...base, viajeId: 'b' })).toBe(false);
    expect(perdidoALaVista({ ...base, conOtroTrabajo: true })).toBe(false);
    expect(perdidoALaVista({ ...base, sinLeer: false })).toBe(false);
  });

  it('la cancelación de otro viaje no borra la duda del Aceptar; la del mismo, sí', () => {
    const duda: AvisoAceptar = { tipo: 'duda', de: 'viaje', id: 'v2', en: 1_000 };
    const lectura = { de: 'viaje' as const, suyos: [], ahora: 2_000 };
    expect(avisoTrasLectura(duda, { ...lectura, perdidoId: 'a1' })).toBe(duda);
    expect(avisoTrasLectura(duda, { ...lectura, perdidoId: 'v2' })).toBeNull();
    expect(avisoTrasLectura(duda, lectura)).toBe(duda);
    const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(inicio).toMatch(
      /setAvisoAceptar\(\(a\) =>\s*avisoTrasLectura\(a, \{\s*de: 'viaje',[^}]*perdidoId: v\.perdido\?\.id,\s*\}\),\s*\);/,
    );
  });

  it('Inicio le pasa las hojas de oferta y no borra lo no leído por ningún camino', () => {
    const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(inicio).toMatch(/<ViajePerdidoConOfertas\s+ofertas=\{hojasVisibles\}/);
    expect(inicio).toContain('viajeId: viajeMostrado?.id ?? null,');
    expect(inicio).not.toContain('setViajePerdido(null)');
    expect(inicio.match(/perdidoTrasLectura\(antes, /g)).toHaveLength(2);
  });
});

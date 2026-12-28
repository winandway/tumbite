// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type AceptarEnCurso,
  type AvisoAceptar,
  avisoTrasLectura,
  cerrarAviso,
  TOPE_ABRIENDO_MS,
} from './aceptarOferta';
import { useTrabajoPorAbrir } from './useTrabajoPorAbrir';

/**
 * C-ABRIENDO-SIN-DESCONECTAR (28 dic 2026) — todos los países · Driver. Entre el Aceptar y el viaje en
 * pantalla quedaba el inicio libre, con «Desliza para desconectarte» a mano.
 */
const T0 = 1_000_000;
const aviso = (tipo: AvisoAceptar['tipo'], en = T0): AvisoAceptar => ({
  tipo,
  de: 'viaje',
  id: 'v1',
  en,
});
type Entra = { curso: AceptarEnCurso | null; aviso: AvisoAceptar | null; confirmada?: boolean };
const montar = (inicial: Entra, idioma = 'es') =>
  renderHook((p: Entra) => useTrabajoPorAbrir(p.curso, p.aviso, Boolean(p.confirmada), idioma), {
    initialProps: inicial,
  });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('C-ABRIENDO-SIN-DESCONECTAR', () => {
  it('con el Aceptar de camino, en duda o ya suyo, el inicio lo dice en su idioma', () => {
    const curso = { de: 'viaje', id: 'v1', en: T0 } as const;
    expect(montar({ curso, aviso: null }).result.current).toBe('Confirmando tu viaje…');
    expect(montar({ curso, aviso: null, confirmada: true }).result.current).toBe(
      'Abriendo tu viaje…',
    );
    expect(montar({ curso: null, aviso: aviso('duda') }).result.current).toBe(
      'Confirmando tu viaje…',
    );
    expect(montar({ curso: null, aviso: aviso('confirmado') }).result.current).toBe(
      'Abriendo tu viaje…',
    );
    expect(montar({ curso: null, aviso: aviso('confirmado') }, 'en').result.current).toBe(
      'Opening your trip…',
    );
    const pedido = { ...aviso('confirmado'), de: 'pedido' } as const;
    expect(montar({ curso: null, aviso: pedido }).result.current).toBe('Abriendo tu pedido…');
  });

  it('sin Aceptar en juego, o con un «no» claro, el inicio es el de siempre', () => {
    expect(montar({ curso: null, aviso: null }).result.current).toBeNull();
    for (const tipo of ['rechazado', 'no_quedo'] as const)
      expect(montar({ curso: null, aviso: aviso(tipo) }).result.current).toBeNull();
  });

  it('termina al entrar el viaje o al saberse que no es suyo', () => {
    const h = montar({ curso: null, aviso: aviso('confirmado') });
    const lectura = { de: 'viaje', ahora: T0 + 11_000 } as const;
    h.rerender({
      curso: null,
      aviso: avisoTrasLectura(aviso('confirmado'), { ...lectura, suyos: ['v1'] }),
    });
    expect(h.result.current).toBeNull();
    const leido = cerrarAviso(aviso('duda'));
    h.rerender({ curso: null, aviso: leido });
    expect(h.result.current).not.toBeNull();
    const no = avisoTrasLectura(leido, { ...lectura, suyos: [] });
    // El «no quedó contigo» se dice aunque hubiera cerrado la espera.
    expect(no).toMatchObject({ tipo: 'no_quedo', leido: false });
    h.rerender({ curso: null, aviso: no });
    expect(h.result.current).toBeNull();
  });

  it('nunca queda atrapado: sin ninguna respuesta, vuelve la barra a su tope', () => {
    expect(TOPE_ABRIENDO_MS).toBe(30_000);
    const h = montar({ curso: null, aviso: aviso('duda') });
    act(() => void vi.advanceTimersByTime(TOPE_ABRIENDO_MS - 1));
    expect(h.result.current).not.toBeNull();
    act(() => void vi.advanceTimersByTime(1));
    expect(h.result.current).toBeNull();
    // Otro Aceptar después vuelve a contar desde cero.
    h.rerender({ curso: { de: 'viaje', id: 'v2', en: T0 + 40_000 }, aviso: null });
    expect(h.result.current).not.toBeNull();
  });

  it('«Entendido» esconde la tira, pero no devuelve la barra antes de saberse', () => {
    for (const tipo of ['duda', 'confirmado'] as const)
      expect(cerrarAviso(aviso(tipo))).toMatchObject({ tipo, leido: true });
    for (const tipo of ['rechazado', 'no_quedo'] as const)
      expect(cerrarAviso(aviso(tipo))).toBeNull();
    expect(cerrarAviso(null)).toBeNull();
  });

  it('cableado: el inicio sigue el Aceptar entero, y la tira se cierra sin soltar la espera', () => {
    const leer = (r: string) => readFileSync(join(__dirname, r), 'utf8');
    const inicio = leer('../Inicio.tsx');
    expect(inicio).toMatch(/<PanelServiciosInicio[\s\S]{0,300}abriendo=\{abriendoTrabajo\}/);
    expect(inicio).toMatch(
      /setAceptando\(\{ \.\.\.cual, confirmada: false \}\);\s*setAceptarEnCurso\(\{ de: cual\.de, id, en: Date\.now\(\) \}\);/,
    );
    expect(inicio).toMatch(
      /setAceptarEnCurso\(\(a\) => \(a\?\.id === id \? null : a\)\);[\s\S]{0,60}if \(r\.tipo === 'listo'\)/,
    );
    expect(inicio).toContain('alCerrar={() => setAvisoAceptar(cerrarAviso)}');
    expect(leer('AvisoAceptar.tsx')).toContain('if (aviso.leido) return null;');
  });
});

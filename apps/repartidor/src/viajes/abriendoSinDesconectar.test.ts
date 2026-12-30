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
  conRespuesta,
  envioTerminado,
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
type Entra = {
  curso: AceptarEnCurso | null;
  aviso: AvisoAceptar | null;
  confirmada?: boolean;
  sinRed?: boolean;
};
const montar = (inicial: Entra, idioma = 'es') =>
  renderHook(
    (p: Entra) =>
      useTrabajoPorAbrir({
        enCurso: p.curso,
        aviso: p.aviso,
        confirmada: Boolean(p.confirmada),
        sinRed: Boolean(p.sinRed),
        idioma,
      }),
    {
      initialProps: inicial,
    },
  );

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('C-ABRIENDO-SIN-DESCONECTAR', () => {
  it('con el Aceptar de camino, en duda o ya suyo, el inicio lo dice en su idioma', () => {
    const curso = { de: 'viaje', id: 'v1' } as const;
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

  /** Medido en el emulador: modo avión al tocar Aceptar, el servidor SÍ dio el viaje, la red vuelve tarde. */
  it('sin red la barra no vuelve por un reloj; vuelve la red y entra el viaje', () => {
    const cortado = T0 + 800;
    let a: AvisoAceptar | null = { ...aviso('duda', cortado), enviando: true };
    a = envioTerminado(a, { id: 'v1', cortado, en: cortado });
    const h = montar({ curso: null, aviso: a, sinRed: true });
    // El deslizamiento que lo desconectó fue a los 37 s del toque; y diez minutos después, igual.
    for (const ms of [30_000, 7_000, 600_000]) {
      act(() => void vi.advanceTimersByTime(ms));
      expect(h.result.current, String(ms)).toBe('Sin conexión. Confirmando tu viaje…');
    }
    // Volvió la red: primero contesta el estado, después el viaje. Entre los dos, sigue sin barra.
    a = conRespuesta(a, T0 + 640_000);
    h.rerender({ curso: null, aviso: a });
    expect(h.result.current).toBe('Confirmando tu viaje…');
    a = avisoTrasLectura(a, { de: 'viaje', suyos: ['v1'], ahora: T0 + 640_000 });
    h.rerender({ curso: null, aviso: a });
    expect(h.result.current).toBeNull();
  });

  it('un «no tienes viaje» solo vale si se pidió con el envío terminado y pasado el margen', () => {
    const cortado = T0 + 12_000;
    const enviando = { ...aviso('duda', cortado), enviando: true };
    const lectura = (ahora: number) => ({ de: 'viaje', suyos: [], ahora }) as const;
    // Se dejó de esperar a los 12 s, pero el envío sigue vivo y todavía puede llegar.
    expect(avisoTrasLectura(enviando, lectura(cortado + 17_000))?.tipo).toBe('duda');
    const fin = envioTerminado(enviando, { id: 'v1', cortado, en: T0 + 30_000 });
    expect(avisoTrasLectura(fin, lectura(T0 + 35_000))?.tipo).toBe('duda');
    expect(avisoTrasLectura(fin, lectura(T0 + 42_000))?.tipo).toBe('no_quedo');
    // El final de un envío viejo no toca la duda de otro Aceptar.
    expect(envioTerminado(enviando, { id: 'v1', cortado: T0, en: T0 + 1 })).toBe(enviando);
    expect(envioTerminado(null, { id: 'v1', cortado, en: T0 })).toBeNull();
  });

  it('red de seguridad: con el servidor contestando y sin resolverse, vuelve la barra', () => {
    // La primera respuesta es la que cuenta: las siguientes no alargan el plazo.
    const a = conRespuesta(conRespuesta(aviso('duda'), T0 + 5), T0 + 50_000);
    expect(a?.respondio).toBe(T0 + 5);
    const h = montar({ curso: null, aviso: a });
    act(() => void vi.advanceTimersByTime(TOPE_ABRIENDO_MS - 1));
    expect(h.result.current).not.toBeNull();
    act(() => void vi.advanceTimersByTime(1));
    expect(h.result.current).toBeNull();
    // Si la red se volvió a ir, vencido o no, sigue sin saberse: no hay barra.
    h.rerender({ curso: null, aviso: a, sinRed: true });
    expect(h.result.current).toBe('Sin conexión. Confirmando tu viaje…');
    // Otro Aceptar después vuelve a contar desde cero.
    h.rerender({ curso: { de: 'viaje', id: 'v2' }, aviso: null });
    expect(h.result.current).not.toBeNull();
  });

  /** Reproducido por el revisor: el reloj seguía corriendo sin red y la barra salía al volver. */
  it('con señal que va y viene, el tope no corre sin red y al volver empieza entero', () => {
    const a = conRespuesta(aviso('duda'), T0 + 5);
    const h = montar({ curso: null, aviso: a });
    const red = (sinRed: boolean) => h.rerender({ curso: null, aviso: a, sinRed });
    const pasan = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
    pasan(TOPE_ABRIENDO_MS - 10_000);
    red(true);
    pasan(TOPE_ABRIENDO_MS * 2);
    red(false);
    expect(h.result.current).toBe('Confirmando tu viaje…');
    pasan(TOPE_ABRIENDO_MS - 1);
    expect(h.result.current).toBe('Confirmando tu viaje…');
    pasan(1);
    expect(h.result.current).toBeNull();
    // Vencido, se va la red y vuelve: otro plazo entero, no la barra en el acto.
    red(true);
    red(false);
    expect(h.result.current).toBe('Confirmando tu viaje…');
  });

  it('confirmado por el servidor no hay tope: solo lo suelta una lectura buena', () => {
    const a = conRespuesta(aviso('confirmado'), T0 + 5);
    const h = montar({ curso: null, aviso: a });
    act(() => void vi.advanceTimersByTime(TOPE_ABRIENDO_MS * 10));
    expect(h.result.current).toBe('Abriendo tu viaje…');
    const no = avisoTrasLectura(a, { de: 'viaje', suyos: [], ahora: T0 + 11_000 });
    h.rerender({ curso: null, aviso: no });
    expect(h.result.current).toBeNull();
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
      /setAceptando\(\{ \.\.\.cual, confirmada: false \}\);\s*setAceptarEnCurso\(\{ de: cual\.de, id \}\);/,
    );
    expect(inicio).toMatch(
      /setAceptarEnCurso\(\(a\) => \(a\?\.id === id \? null : a\)\);[\s\S]{0,60}if \(r\.tipo === 'listo'\)/,
    );
    // Las lecturas cuentan desde que se pidieron, un error no es un «no», y el estado bueno abre el tope.
    expect(inicio).toMatch(/const n = numeros\.nueva\(\);\s*const pedidaEn = Date\.now\(\);/);
    expect(inicio).toMatch(
      /pintarEstado\(e, pedidaEn\);\s*setAvisoAceptar\(\(a\) => conRespuesta\(a, Date\.now\(\)\)\);/,
    );
    expect(inicio).toContain('suyos: pedidosDe(e), ahora: pedidaEn }');
    expect(inicio).toMatch(/viajeLeido = false;\s*return falloConsultaViaje\(x\);/);
    expect(inicio).toMatch(
      /if \(!viajeLeido\) return;\s*setAvisoAceptar\(\(a\) =>\s*avisoTrasLectura\(a, \{\s*de: 'viaje',[^}]*ahora: pedidaEn,/,
    );
    expect(inicio).toContain("...(r.tipo === 'duda' ? { enviando: true } : {})");
    expect(inicio.match(/^\s*terminado,$|, terminado\)/gm)).toHaveLength(2);
    expect(inicio).toContain('sinRed: sinRedOfertas,');
    // «Pausar» tampoco sale en ese hueco.
    expect(inicio).toMatch(
      /estado\?\.conectado && !activo && !abriendoTrabajo \? \(\s*<Boton\s*texto=\{tg\.pausa\.pausar\}/,
    );
    expect(inicio).toContain('alCerrar={() => setAvisoAceptar(cerrarAviso)}');
    expect(leer('AvisoAceptar.tsx')).toContain('if (aviso.leido) return null;');
  });
});

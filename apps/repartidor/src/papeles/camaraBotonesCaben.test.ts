// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import { type ReactNode, createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * C-CAMARA-CARA-TRASERA (T10, 23 dic 2026, Gerencia) — todos los países · Driver. La pantalla de la
 * cámara que no abrió, montada de verdad: los botones van uno debajo del otro, a todo el ancho («Revisar
 * el permiso» salía partido en dos renglones), y caben porque el disparador, que no sirve sin cámara,
 * se quita. El ícono de un botón sobre fondo oscuro lleva el color de su texto. Vista en ROJO.
 */
const h = vi.hoisted(() => ({
  camara: null as null | { onMountError: (e: object) => void; onCameraReady: () => void },
}));
type P = { children?: ReactNode; testID?: string; style?: { flexDirection?: string } };
const caja = (p: P) =>
  createElement(
    'div',
    { 'data-testid': p.testID, 'data-fila': p.style?.flexDirection === 'row' ? 'si' : undefined },
    p.children,
  );

vi.mock('react-native', () => ({
  ActivityIndicator: () => null,
  Linking: { openSettings: () => Promise.resolve() },
  Platform: { OS: 'android' },
  Pressable: caja,
  View: caja,
}));
vi.mock('react-native-safe-area-context', () => ({ SafeAreaView: caja }));
vi.mock('expo-camera', () => ({
  CameraView: (p: NonNullable<typeof h.camara>) => {
    h.camara = p;
    return null;
  },
  useCameraPermissions: () => [{ granted: true, canAskAgain: true }, () => undefined],
}));
vi.mock('expo-image-manipulator', () => ({ SaveFormat: {}, manipulateAsync: () => undefined }));
vi.mock('@tumbite/movil', () => ({
  Boton: (p: { texto: string; testID?: string; alTocar: () => void }) =>
    createElement('button', { 'data-testid': p.testID, onClick: p.alTocar }, p.texto),
  FUENTE: {},
  Icono: () => null,
  Text: caja,
  avisarFalloApp: () => undefined,
}));
vi.mock('./Horma', () => ({ DibujoHorma: () => null }));

afterEach(cleanup);

async function montar() {
  const { CamaraConMarco } = await import('./CamaraConMarco');
  return render(
    createElement(CamaraConMarco, {
      paso: 'cara',
      pais: 'VE',
      idioma: 'es',
      alTomar: () => undefined,
      alCerrar: () => undefined,
    }),
  );
}

describe('C-CAMARA-CARA-TRASERA: los botones de la cámara que no abrió', () => {
  it('van uno debajo del otro, sin compartir renglón, y el disparador apagado no les quita sitio', async () => {
    const r = await montar();
    expect(r.queryByTestId('camara-disparo')).not.toBeNull();
    act(() => h.camara?.onMountError({ message: 'no abre' }));
    for (const id of ['camara-reintentar', 'camara-usar-trasera', 'camara-revisar-permiso'])
      expect(r.getByTestId(id).closest('[data-fila]'), id).toBeNull();
    expect(r.queryByTestId('camara-disparo')).toBeNull();
  });

  it('con la cámara de atrás lista vuelve el disparador', async () => {
    const r = await montar();
    act(() => h.camara?.onMountError({ message: 'no abre' }));
    act(() => r.getByTestId('camara-usar-trasera').click());
    act(() => h.camara?.onCameraReady());
    expect(r.queryByTestId('camara-disparo')).not.toBeNull();
    expect(r.queryByTestId('camara-reintentar')).toBeNull();
  });

  it('el ícono y el círculo de espera del botón llevan el mismo color que su texto', () => {
    const ui = readFileSync(join(__dirname, '../../../../packages/movil/src/ui.tsx'), 'utf8');
    const boton = ui.slice(ui.indexOf('export function Boton({'), ui.indexOf('export const e = '));
    expect(boton).toMatch(/<Icono nombre=\{icono\} tamano=\{20\} color=\{letra\} \/>/);
    expect(boton).toMatch(/<ActivityIndicator color=\{letra\}/);
    expect(boton).toMatch(/\{ color: letra, flexShrink: 1 \}/);
  });
});

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// La pieza de verdad sobre el react-native del navegador: una imitación no vería lo que no se anuncia.
vi.mock('react-native', () => import('react-native-web' as string));
vi.mock('./diseno', async () => {
  const { Text } = (await import('react-native-web' as string)) as { Text: unknown };
  return { Text };
});
const { Opciones } = await import('./OpcionesUnToque');

describe('C-CAMIONES-ASISTENTE · la opción escogida', () => {
  it('se anuncia en el navegador: quien no ve la pantalla sabe cuál está puesta', () => {
    const html = renderToStaticMarkup(
      createElement(Opciones, {
        etiqueta: 'Qué día',
        opciones: [
          { valor: 'hoy', texto: 'Hoy' },
          { valor: 'otro', texto: 'Otro día' },
        ],
        valor: 'otro',
        cambiar: () => undefined,
        testID: 'dia',
      }),
    );
    const boton = (id: string) => html.split('<').find((x) => x.includes(`data-testid="${id}"`));
    expect(boton('dia-otro')).toContain('aria-checked="true"');
    expect(boton('dia-hoy')).toContain('aria-checked="false"');
  });
});

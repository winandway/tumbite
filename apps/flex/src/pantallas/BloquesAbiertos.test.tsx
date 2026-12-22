import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TEXTOS_FLEX } from './textos';
import { BloqueAbiertoRuta } from './BloquesAbiertos';
import type { Contexto } from './PanelEmpresa';

/**
 * C-FLEX-BLOQUES-ABIERTOS en el panel (21 dic 2026) — todos los países. Con el interruptor encendido,
 * la ruta en borrador se publica como bloque abierto con su horario y su pago en centavos; publicado,
 * se puede retirar.
 */
const E = '11111111-2222-3333-4444-555555555555';
const R = '22222222-2222-3333-4444-555555555555';
const ctx: Contexto = {
  empresa: {
    id: E,
    nombre: 'Importadora',
    razonSocial: '',
    pais: 'US',
    moneda: 'USD',
    estado: 'activa',
  },
  rol: 'dueno',
  permisos: ['empresa.ver', 'envios.ver', 'lotes.gestionar', 'empresa.editar'],
  idioma: 'es',
  t: TEXTOS_FLEX.es,
  raiz: `/panel/business/${E}`,
  recargar: () => undefined,
};

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function servidor() {
  const ll: { url: string; metodo: string; cuerpo: unknown }[] = [];
  let bloque: unknown = null;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const cuerpo = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    ll.push({ url, metodo, cuerpo });
    const r = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s });
    if (url.endsWith('/bloques-abiertos/ajuste')) return r({ encendido: true });
    if (url.endsWith(`/rutas/${R}/bloque-abierto`)) {
      if (metodo === 'POST') {
        bloque = { estado: 'abierto', conductor: null, pagoBloque: 4500 };
        return r({ rutaId: R, estado: 'abierto' }, 201);
      }
      return r({ bloque });
    }
    return r({});
  });
  return ll;
}

describe('C-FLEX-BLOQUES-ABIERTOS · panel', () => {
  it('publica la ruta con su horario y el pago en centavos, y queda publicada', async () => {
    const ll = servidor();
    const u = userEvent.setup();
    render(<BloqueAbiertoRuta ctx={ctx} rutaId={R} cambio={() => undefined} />);
    await u.type(await screen.findByLabelText('Empieza'), '2027-01-05T09:00');
    await u.type(screen.getByLabelText('Termina'), '2027-01-05T12:00');
    await u.type(screen.getByLabelText('Pago del bloque (USD)'), '45');
    await u.click(
      screen.getByRole('button', { name: 'Publicar el bloque para los conductores Divoox' }),
    );
    expect(await screen.findByText(/Publicado para los conductores Divoox/)).toBeInTheDocument();
    const post = ll.find((x) => x.metodo === 'POST');
    expect(post?.cuerpo).toEqual({
      bloqueDesde: '2027-01-05T09:00',
      bloqueHasta: '2027-01-05T12:00',
      pagoBloque: 4500,
    });
    expect(screen.getByRole('button', { name: 'Retirar el bloque' })).toBeInTheDocument();
  });
});

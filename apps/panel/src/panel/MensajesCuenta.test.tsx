import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LARGO_CORTO, MensajesCuenta } from './MensajesCuenta';

/**
 * C-HISTORIAL-COMUNICACIONES (2 dic 2026, Richard): la pestaña «Mensajes» de la ficha. Se abre a
 * pedido (cerrada no le pide nada al servidor), trae todo del más nuevo al más viejo, filtra por canal,
 * enseña el texto completo al tocar y nunca pinta un código crudo del servidor.
 */
afterEach(() => vi.unstubAllGlobals());

const LARGO = `Hola, Ana. ${'Tu pedido ya salió del restaurante y va en camino. '.repeat(8)}Fin del mensaje.`;
const LISTA = [
  {
    id: 'correo:1',
    canal: 'correo',
    direccion: 'enviado',
    autor: 'sistema',
    asunto: 'Tu recibo de Divoox',
    texto: LARGO,
    estado: 'enviado',
    fecha: '2026-12-02 15:00:00',
    referencia: null,
  },
  {
    id: 'sms:1',
    canal: 'sms',
    direccion: 'enviado',
    autor: 'sistema',
    asunto: 'codigo_telefono',
    texto: 'Tu código de Divoox es ••••••',
    estado: 'delivered',
    fecha: '2026-12-02 14:00:00',
    referencia: null,
  },
  {
    id: 'rezagado:1',
    canal: 'whatsapp',
    direccion: 'enviado',
    autor: 'sistema',
    asunto: 'pedido_en_camino',
    texto: 'Divoox: tu pedido va en camino.',
    estado: 'read',
    fecha: '2026-12-02 12:00:00',
    referencia: null,
  },
  {
    id: 'ticket:TK-1:2',
    canal: 'ticket',
    direccion: 'recibido',
    autor: 'persona',
    asunto: 'No llegó mi pedido',
    texto: 'No llegó.',
    estado: 'abierto',
    fecha: '2026-12-01 10:00:00',
    referencia: 'TK-1',
  },
];

function servidor() {
  const pedidas: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    pedidas.push(String(url));
    const canal = new URL(String(url), 'https://x').searchParams.get('canal');
    return Response.json({ mensajes: canal ? LISTA.filter((m) => m.canal === canal) : LISTA });
  });
  return pedidas;
}

const RUTA = '/datos/admin/clientes/u1/mensajes';

describe('C-HISTORIAL-COMUNICACIONES · pestaña «Mensajes»', () => {
  it('cerrada no lee nada; al abrirla trae todo, en palabras y del más nuevo al más viejo', async () => {
    const pedidas = servidor();
    const u = userEvent.setup();
    render(<MensajesCuenta ruta={RUTA} idioma="es" />);
    expect(pedidas).toHaveLength(0);
    await u.click(screen.getByText('Mensajes'));
    const filas = await screen.findAllByTestId('mensaje-cuenta');
    expect(pedidas[0]).toContain(`${RUTA}?idioma=es`);
    expect(filas.map((f) => f.getAttribute('data-canal'))).toEqual([
      'correo',
      'sms',
      'whatsapp',
      'ticket',
    ]);
    // Un código del servidor se dice en palabras, nunca crudo.
    expect(within(filas[1]!).getByText('Código para confirmar el celular')).toBeTruthy();
    expect(within(filas[1]!).getByText('Entregado')).toBeTruthy();
    expect(screen.queryByText('codigo_telefono')).toBeNull();
    // Un código que la tabla no conoce no se pinta, ni crudo ni adivinado.
    expect(within(filas[2]!).queryByText(/pedido.en.camino/i)).toBeNull();
    expect(within(filas[2]!).getByText('Leído')).toBeTruthy();
    expect(within(filas[3]!).getByText(/Recibido · La persona/)).toBeTruthy();
    expect(within(filas[3]!).getByText('TK-1')).toBeTruthy();
  });

  it('el texto largo se corta y se ve completo al tocar', async () => {
    servidor();
    const u = userEvent.setup();
    render(<MensajesCuenta ruta={RUTA} idioma="es" />);
    await u.click(screen.getByText('Mensajes'));
    const [correo] = await screen.findAllByTestId('mensaje-cuenta');
    expect(within(correo!).queryByText(LARGO)).toBeNull();
    expect(LARGO.length).toBeGreaterThan(LARGO_CORTO);
    await u.click(within(correo!).getByRole('button', { name: 'Ver el texto completo' }));
    expect(within(correo!).getByText(LARGO)).toBeTruthy();
  });

  it('el filtro por canal le pide al servidor solo ese canal', async () => {
    const pedidas = servidor();
    const u = userEvent.setup();
    render(<MensajesCuenta ruta={RUTA} idioma="en" />);
    await u.click(screen.getByText('Messages'));
    await screen.findAllByTestId('mensaje-cuenta');
    await u.click(screen.getByRole('button', { name: 'Tickets' }));
    await waitFor(() => expect(pedidas.at(-1)).toContain('canal=ticket'));
    await waitFor(() =>
      expect(
        screen.getAllByTestId('mensaje-cuenta').map((f) => f.getAttribute('data-canal')),
      ).toEqual(['ticket']),
    );
    expect(screen.getByRole('button', { name: 'Tickets' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });
});

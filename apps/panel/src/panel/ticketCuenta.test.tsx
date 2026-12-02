import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperTickets } from './Superadmin';

/**
 * C-TICKET-CUENTA, C-TICKET-ESPERA y C-MEJORAR-REDACCION (2 dic 2026) — todos los países.
 * Soporte ve si la persona tiene cuenta (y qué es), la lista de espera va aparte y se entiende sola,
 * y la respuesta se puede mejorar antes de mandarla, viendo el texto nuevo.
 */
function servidor(manejar: (url: string, init?: RequestInit) => unknown) {
  const llamadas: { url: string; metodo: string; cuerpo: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    llamadas.push({
      url,
      metodo: init?.method ?? 'GET',
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const r = manejar(url, init);
    return r instanceof Response ? r : new Response(JSON.stringify(r), { status: 200 });
  });
  return llamadas;
}

const ID = '33333333-3333-3333-3333-333333333333';
const TICKET = {
  id: ID,
  tipo: 'espera_comensal',
  estado: 'abierto',
  nombre: 'Ana Pérez',
  correo: 'ana@ejemplo.com',
  telefono: '',
  asunto: 'Lista de espera en Ciudad Ejemplo',
  ciudad: 'Ciudad Ejemplo',
  pais: '',
  idioma: 'es',
  actualizado: '',
  ultimo: '',
  datos: {},
  enlace: '/t/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG',
  mensajes: [
    {
      autor: 'persona',
      texto: 'Se anotó para pedir comida en Ciudad Ejemplo.',
      fecha: '2026-12-02 18:36:40',
    },
  ],
};

describe('bandeja de Soporte (C-TICKET-CUENTA, C-TICKET-ESPERA, C-MEJORAR-REDACCION)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('separa quien pide ayuda de la lista de espera, con su número, y cada título se entiende solo', async () => {
    const llamadas = servidor((url) => {
      if (url.includes('/datos/admin/tickets?'))
        return {
          tickets: url.includes('grupo=espera')
            ? [{ ...TICKET, actualizado: '2026-12-02 18:36:40', tieneCuenta: false }]
            : [
                {
                  ...TICKET,
                  id: '44444444-4444-4444-4444-444444444444',
                  tipo: 'queja',
                  asunto: 'Reporte de un problema',
                  ciudad: '',
                  actualizado: '2026-12-02 19:24:11',
                  ultimo: '¿Cómo trabajo con ustedes? Tengo moto',
                  tieneCuenta: true,
                },
              ],
          abiertosPorGrupo: { ayuda: 1, espera: 8 },
        };
      return {};
    });
    render(<SuperTickets base="/panel/control-x" idioma="es" ticketId={null} />);
    expect(await screen.findByText('Reporte de un problema')).toBeInTheDocument();
    expect(llamadas.some((l) => l.url.includes('grupo=ayuda'))).toBe(true);
    const grupos = screen.getByTestId('ticket-grupos');
    expect(within(grupos).getByRole('button', { name: /Lista de espera\s*8/ })).toBeInTheDocument();
    // Una «queja» que no habla de ningún pedido es una consulta.
    expect(screen.getByText('Consulta')).toBeInTheDocument();
    expect(screen.getByText('Tiene cuenta')).toBeInTheDocument();

    await userEvent.click(within(grupos).getByRole('button', { name: /Lista de espera/ }));
    expect(
      await screen.findByText('Quiere pedir comida en Ciudad Ejemplo (aún sin servicio)'),
    ).toBeInTheDocument();
    expect(screen.getByText('Todavía no tiene cuenta')).toBeInTheDocument();
  });

  it('arriba del ticket va la cuenta que coincide, con su ficha, y la nota si se registró después', async () => {
    servidor((url) => {
      if (url.includes(`/datos/admin/tickets/${ID}`))
        return {
          ticket: {
            ...TICKET,
            cuenta: {
              id: 'u1',
              nombre: 'Ana Pérez',
              tipos: ['cliente'],
              coincide: 'correo',
              correoConfirmado: false,
              telefonoVerificado: true,
              creado: '2026-12-02 18:35:13',
              ciudad: 'Ciudad Ejemplo',
              saldo: { monto: 500, moneda: 'USD' },
              ficha: '/customers/u1',
              creadaDespues: true,
            },
          },
        };
      return {};
    });
    render(<SuperTickets base="/panel/control-x" idioma="es" ticketId={ID} />);
    const franja = await screen.findByTestId('ticket-cuenta');
    expect(franja).toHaveAttribute('data-cuenta', 'si');
    expect(within(franja).getByText('Cliente')).toBeInTheDocument();
    expect(within(franja).getByText(/Verificada/)).toBeInTheDocument();
    expect(within(franja).getByText(/\$5\.00/)).toBeInTheDocument();
    expect(within(franja).getByRole('link', { name: /Ver su ficha/ })).toHaveAttribute(
      'href',
      '/panel/control-x/customers/u1',
    );
    expect(screen.getByTestId('ticket-cuenta-despues')).toHaveTextContent(
      /Ya creó su cuenta el 2 dic\.? 2026/,
    );
    expect(screen.getByTestId('ticket-espera')).toHaveTextContent(
      'Lista de espera: quiere pedir comida en Ciudad Ejemplo, ciudad aún sin servicio; ya recibió el correo de que le avisamos al abrir.',
    );
  });

  it('sin cuenta lo dice claro', async () => {
    servidor(() => ({ ticket: { ...TICKET, cuenta: null } }));
    render(<SuperTickets base="/panel/control-x" idioma="es" ticketId={ID} />);
    const franja = await screen.findByTestId('ticket-cuenta');
    expect(franja).toHaveAttribute('data-cuenta', 'no');
    expect(franja).toHaveTextContent('Todavía no tiene cuenta');
  });

  it('«Mejorar redacción» pone el texto mejorado en la casilla, sin mandarlo, y se puede volver al mío', async () => {
    const llamadas = servidor((url, init) => {
      if (url.endsWith('/mejorar') && init?.method === 'POST')
        return { texto: 'Hola, Ana. Te avisamos en cuanto abramos en tu ciudad.' };
      if (url.includes(`/datos/admin/tickets/${ID}`))
        return { ticket: { ...TICKET, cuenta: null } };
      return {};
    });
    render(<SuperTickets base="/panel/control-x" idioma="es" ticketId={ID} />);
    await screen.findByTestId('ticket-cuenta');
    const casilla = screen.getByRole('textbox');
    await userEvent.type(casilla, 'hola ana te avisamos');
    await userEvent.click(screen.getByTestId('mejorar-redaccion'));
    await waitFor(() =>
      expect(casilla).toHaveValue('Hola, Ana. Te avisamos en cuanto abramos en tu ciudad.'),
    );
    expect(llamadas.find((l) => l.url.endsWith('/mejorar'))?.cuerpo).toEqual({
      texto: 'hola ana te avisamos',
    });
    expect(llamadas.some((l) => l.url.endsWith('/mensajes'))).toBe(false);
    expect(screen.getByRole('status')).toHaveTextContent('Revisa el texto mejorado');
    await userEvent.click(screen.getByRole('button', { name: 'Volver a mi texto' }));
    expect(casilla).toHaveValue('hola ana te avisamos');
  });
});

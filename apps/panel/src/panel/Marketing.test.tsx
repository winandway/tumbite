import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Marketing } from './Marketing';

/**
 * C-MARKETING-AVISOS en el panel: se elige el grupo y la plantilla, se ve como llega al teléfono
 * y solo se envía lo que ya está guardado. Una plantilla propia no se guarda sin verificar.
 */
type Llamada = { url: string; metodo: string; cuerpo: unknown };

const PLANTILLA = {
  id: 'cli-ciudad-activa',
  nombre: 'La ciudad ya está abierta',
  publico: 'clientes',
  tituloEs: 'Divoox ya está en {ciudad}',
  cuerpoEs: 'Ya puedes pedir tu viaje. Hay conductores cerca y tu moto sale en minutos.',
  tituloEn: 'Divoox is now in {ciudad}',
  cuerpoEn: 'You can request your ride now. Drivers are nearby and your ride leaves in minutes.',
  cuandoEs: 'Cuando una ciudad abre al público.',
  cuandoEn: 'When a city opens to the public.',
  propio: false,
};

function servidor(problemas: string[] = []) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const cuerpo = init?.body ? JSON.parse(String(init.body)) : undefined;
    llamadas.push({ url: String(url), metodo, cuerpo });
    if (String(url).includes('/datos/admin/marketing/alcance'))
      return new Response(JSON.stringify({ personas: 3, conTelefono: 2, telefonos: 2 }), {
        status: 200,
      });
    if (String(url).includes('/datos/admin/marketing/revisar'))
      return new Response(JSON.stringify({ problemas }), { status: 200 });
    if (String(url).includes('/datos/admin/marketing/plantillas') && metodo === 'POST')
      return new Response(
        JSON.stringify({
          plantilla: { ...PLANTILLA, id: 'nueva-1', nombre: 'Aviso propio', propio: true },
        }),
        { status: 201 },
      );
    if (String(url).includes('/datos/admin/marketing/prueba'))
      return new Response(JSON.stringify({ enviados: 1 }), { status: 200 });
    if (String(url).includes('/datos/admin/marketing/enviar'))
      return new Response(JSON.stringify({ enviados: 2, fallos: 0 }), { status: 200 });
    return new Response(
      JSON.stringify({
        plantillas: [PLANTILLA],
        zonas: [{ id: 'VE-SF', nombre: 'San Félix', activa: 1, pais: 'VE' }],
        publicos: ['clientes', 'repartidores', 'moto', 'carro'],
        historial: [],
      }),
      { status: 200 },
    );
  });
  return llamadas;
}

describe('C-MARKETING-AVISOS en el panel', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('muestra la plantilla como llega, en los dos idiomas, y manda prueba y envío real', async () => {
    const llamadas = servidor();
    vi.stubGlobal('confirm', () => true);
    render(<Marketing idioma="es" />);
    expect(await screen.findByRole('heading', { name: 'Marketing' })).toBeInTheDocument();
    const plantilla = await screen.findByRole('button', { name: /La ciudad ya está abierta/ });
    // Sin elegir plantilla no hay vista previa ni envío: se elige a conciencia.
    expect(
      screen.queryByText('Divoox ya está en tu ciudad', { selector: 'strong' }),
    ).not.toBeInTheDocument();
    await userEvent.click(plantilla);
    expect(
      screen.getByText('Divoox ya está en tu ciudad', { selector: 'strong' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/3 personas · 2 con notificaciones activas/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(
      screen.getByText('Divoox is now in your city', { selector: 'strong' }),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Enviar prueba a mi teléfono' }));
    await waitFor(() =>
      expect(
        llamadas.some(
          (l) =>
            l.url === '/datos/admin/marketing/prueba' &&
            l.metodo === 'POST' &&
            (l.cuerpo as { plantillaId: string }).plantillaId === 'cli-ciudad-activa',
        ),
      ).toBe(true),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Prueba enviada a 1 teléfono');

    await userEvent.click(screen.getByRole('button', { name: 'Enviar a 2 teléfonos' }));
    await waitFor(() =>
      expect(
        llamadas.some(
          (l) =>
            l.url === '/datos/admin/marketing/enviar' &&
            l.metodo === 'POST' &&
            JSON.stringify(l.cuerpo) ===
              JSON.stringify({ plantillaId: 'cli-ciudad-activa', publico: 'clientes', zona: '' }),
        ),
      ).toBe(true),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Enviado a 2 teléfonos');
  });

  it('una plantilla propia no se guarda sin verificar, y al verificar se guarda', async () => {
    const llamadas = servidor();
    render(<Marketing idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: /La ciudad ya está abierta/ }));

    const guardar = screen.getByRole('button', { name: 'Guardar plantilla' });
    expect(guardar).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Nombre de la plantilla'), 'Aviso propio');
    await userEvent.type(screen.getByLabelText(/Título en español/), 'Prueba en {ciudad}');
    await userEvent.type(
      screen.getByLabelText(/Mensaje en español/),
      'Estamos probando. Pide un viaje y cuéntanos cómo te fue.',
    );
    await userEvent.type(screen.getByLabelText(/Título en inglés/), 'Test in {ciudad}');
    await userEvent.type(
      screen.getByLabelText(/Mensaje en inglés/),
      'We are testing. Take a ride and tell us how it went.',
    );
    expect(guardar).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Verificar' }));
    expect(await screen.findByText('Todo bien. Ya puedes guardarla.')).toBeInTheDocument();
    await waitFor(() => expect(guardar).toBeEnabled());

    await userEvent.click(guardar);
    await waitFor(() =>
      expect(
        llamadas.some(
          (l) =>
            l.url === '/datos/admin/marketing/plantillas' &&
            l.metodo === 'POST' &&
            (l.cuerpo as { nombre: string }).nombre === 'Aviso propio',
        ),
      ).toBe(true),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Plantilla guardada.');
  });

  it('si la revisión encuentra algo, lo dice y no deja guardar', async () => {
    servidor(['Título en español: empieza con mayúscula.']);
    render(<Marketing idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: /La ciudad ya está abierta/ }));
    await userEvent.type(screen.getByLabelText('Nombre de la plantilla'), 'Aviso propio');
    await userEvent.type(screen.getByLabelText(/Título en español/), 'prueba');
    await userEvent.type(
      screen.getByLabelText(/Mensaje en español/),
      'Estamos probando. Pide un viaje y cuéntanos cómo te fue.',
    );
    await userEvent.type(screen.getByLabelText(/Título en inglés/), 'Test');
    await userEvent.type(
      screen.getByLabelText(/Mensaje en inglés/),
      'We are testing. Take a ride and tell us how it went.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Verificar' }));
    expect(
      await screen.findByText('Título en español: empieza con mayúscula.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar plantilla' })).toBeDisabled();
  });
});

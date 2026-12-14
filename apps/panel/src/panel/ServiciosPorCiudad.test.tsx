import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ServiciosPorCiudad } from './ServiciosPorCiudad';

/**
 * C-SERVICIO-POR-CIUDAD (14 dic 2026, Gerencia: encender el agua en Guayana sin escribir en la base)
 * — todos los países. En «Países y servicios» se enciende o se apaga un servicio en UNA ciudad, con
 * una confirmación en línea. Si el servicio estaba apagado en general, se enciende también (el estado
 * efectivo exige los dos). Nunca toca otra ciudad.
 */
type Llamada = { url: string; metodo: string; cuerpo?: unknown };
const responder = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), { status: estado });

function servidor(llamadas: Llamada[], op: { general?: string; enZona?: string } = {}) {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const u = String(url);
    llamadas.push({
      url: u,
      metodo,
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (metodo === 'GET' && u.endsWith('/datos/admin/servicios'))
      return responder({
        implementadosEnEsteCodigo: ['comida', 'agua'],
        servicios: [
          {
            id: 'comida',
            nombre_es: 'Comida',
            nombre_en: 'Food',
            estado: 'disponible',
            implementado: 1,
            transporta_personas: 0,
            zonas: [{ zona_id: 'VE-BOL-GUAYANA', estado: 'disponible' }],
          },
          {
            id: 'agua',
            nombre_es: 'Agua',
            nombre_en: 'Water',
            estado: op.general ?? 'proximamente',
            implementado: 1,
            transporta_personas: 0,
            zonas: [
              { zona_id: 'VE-BOL-GUAYANA', estado: op.enZona ?? 'proximamente' },
              { zona_id: 'VE-CAR-VALENCIA', estado: 'proximamente' },
            ],
          },
          {
            id: 'envios',
            nombre_es: 'Envíos',
            nombre_en: 'Deliveries',
            estado: 'proximamente',
            implementado: 0,
            transporta_personas: 0,
            zonas: [],
          },
        ],
      });
    if (metodo === 'GET' && u.includes('/datos/admin/zonas'))
      return responder({
        zonas: [
          { id: 'VE-BOL-GUAYANA', nombre: 'Puerto Ordaz y San Félix', pais: 'VE', activa: true },
          { id: 'VE-CAR-VALENCIA', nombre: 'Valencia', pais: 'VE', activa: true },
        ],
      });
    if (metodo === 'PUT') return responder({ zona: { estado: 'disponible' }, servicio: {} });
    return responder({}, 404);
  });
}

afterEach(() => vi.unstubAllGlobals());

async function elegir(servicio: string, ciudad: string) {
  const u = userEvent.setup();
  await u.selectOptions(await screen.findByLabelText('Servicio en la ciudad'), servicio);
  await u.selectOptions(screen.getByLabelText('Ciudad donde cambia'), ciudad);
  return u;
}

describe('C-SERVICIO-POR-CIUDAD', () => {
  it('enciende el agua en Guayana: primero en general, luego en esa ciudad, nada más', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas);
    render(<ServiciosPorCiudad idioma="es" />);
    const u = await elegir('agua', 'VE-BOL-GUAYANA');
    expect(screen.getByTestId('estado-servicio-ciudad')).toHaveTextContent('Apagado');
    await u.click(screen.getByRole('button', { name: 'Encender en esta ciudad' }));
    // Confirmación en línea: nada se manda todavía.
    expect(llamadas.filter((l) => l.metodo === 'PUT')).toHaveLength(0);
    expect(screen.getByRole('group')).toHaveTextContent('Puerto Ordaz y San Félix');
    await u.click(screen.getByRole('button', { name: 'Sí, encender' }));
    await waitFor(() => expect(llamadas.filter((l) => l.metodo === 'PUT')).toHaveLength(2));
    const puts = llamadas.filter((l) => l.metodo === 'PUT');
    expect(puts[0]).toMatchObject({
      url: '/datos/admin/servicios/agua',
      cuerpo: { estado: 'disponible' },
    });
    expect(puts[1]).toMatchObject({
      url: '/datos/admin/servicios/agua/zonas/VE-BOL-GUAYANA',
      cuerpo: { estado: 'disponible' },
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Agua quedó encendido');
  });

  it('si el servicio ya estaba encendido en general, solo cambia la ciudad', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas, { general: 'disponible' });
    render(<ServiciosPorCiudad idioma="es" />);
    const u = await elegir('agua', 'VE-BOL-GUAYANA');
    await u.click(screen.getByRole('button', { name: 'Encender en esta ciudad' }));
    await u.click(screen.getByRole('button', { name: 'Sí, encender' }));
    await waitFor(() => expect(llamadas.filter((l) => l.metodo === 'PUT')).toHaveLength(1));
    expect(llamadas.find((l) => l.metodo === 'PUT')?.url).toBe(
      '/datos/admin/servicios/agua/zonas/VE-BOL-GUAYANA',
    );
  });

  it('apagar va en el menú de tres puntos y pide confirmar', async () => {
    const llamadas: Llamada[] = [];
    servidor(llamadas, { general: 'disponible', enZona: 'disponible' });
    render(<ServiciosPorCiudad idioma="es" />);
    const u = await elegir('agua', 'VE-BOL-GUAYANA');
    expect(screen.getByTestId('estado-servicio-ciudad')).toHaveTextContent('Encendido');
    expect(screen.queryByRole('button', { name: 'Encender en esta ciudad' })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Opciones del servicio en esta ciudad' }));
    await u.click(screen.getByRole('menuitem', { name: 'Apagar en esta ciudad' }));
    await u.click(screen.getByRole('button', { name: 'Sí, apagar' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PUT')).toMatchObject({
        url: '/datos/admin/servicios/agua/zonas/VE-BOL-GUAYANA',
        cuerpo: { estado: 'suspendido' },
      }),
    );
  });

  it('solo ofrece los servicios que este código atiende', async () => {
    servidor([]);
    render(<ServiciosPorCiudad idioma="es" />);
    const select = await screen.findByLabelText('Servicio en la ciudad');
    await waitFor(() => expect(select.querySelectorAll('option').length).toBeGreaterThan(1));
    const ids = [...select.querySelectorAll('option')].map((o) => o.getAttribute('value'));
    expect(ids).toContain('agua');
    expect(ids).not.toContain('envios');
  });
});

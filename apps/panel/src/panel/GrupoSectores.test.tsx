import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GrupoSectores, leerSectores } from './GrupoSectores';

/**
 * C-GRUPO-SECTORES (17 dic 2026, orden de Richard) — Venezuela, Moto de El Vigía. Desde el panel se
 * cargan los sectores de La Blanca y Caño Seco de una vez, con 3 $ de día y 5 $ de noche, ida y vuelta.
 */
const CASCO = { lat: 8.6219, lng: -71.6506, radioKm: 4, nombre: 'El Vigía (casco urbano)' };
const RUTAS = [
  { desde: CASCO, grupo: 'Carreras cortas', activa: true },
  { desde: CASCO, grupo: 'Vía Panamericana', activa: true },
  {
    desde: { lat: 8.63, lng: -71.62, radioKm: 0.45, nombre: 'Alta Vista' },
    grupo: null,
    activa: true,
  },
];

type Llamada = { url: string; metodo: string; cuerpo: Record<string, unknown> | null };
function servidor() {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    const cuerpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    llamadas.push({ url: u, metodo: init?.method ?? 'GET', cuerpo });
    if (u.includes('/grupo-sectores'))
      return new Response(JSON.stringify({ resumen: { nuevas: 24, cambiadas: 14, iguales: 0 } }));
    if (u.includes('/precios-zona')) return new Response(JSON.stringify({ rutas: RUTAS }));
    return new Response('{}');
  });
  return llamadas;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

async function abrir() {
  const llamadas = servidor();
  render(
    <GrupoSectores
      idioma="es"
      zonas={[{ id: 'VE-MER-ELVIGIA', nombre: 'El Vigía' }]}
      monedaDe={() => 'USD'}
    />,
  );
  await userEvent.click(screen.getByTestId('selector-ciudad-ciudad'));
  await userEvent.click(await screen.findByRole('option', { name: 'El Vigía' }));
  await screen.findByTestId('grupo-sectores-grupo');
  return llamadas;
}

describe('C-GRUPO-SECTORES: un grupo de sectores con un precio, desde el panel', () => {
  it('lee las líneas como las pega el equipo (con el radio o sin él, y lat y lng juntas)', () => {
    const r = leerSectores(
      [
        'nombre; latitud; longitud; radio',
        'Caño Seco II; 8.6350337; -71.6186862; 0.5',
        '12 de Octubre;8.6336;-71.6225',
        'La Blanca; 8.6315, -71.621; 1,0',
        'Sin punto',
      ].join('\n'),
    );
    expect(r.sectores).toEqual([
      { nombre: 'Caño Seco II', lat: 8.6350337, lng: -71.6186862, radioKm: 0.5 },
      { nombre: '12 de Octubre', lat: 8.6336, lng: -71.6225, radioKm: 0.5 },
      { nombre: 'La Blanca', lat: 8.6315, lng: -71.621, radioKm: 1 },
    ]);
    expect(r.malas).toEqual([5]);
  });

  it('manda 3 $ de día y 5 $ de noche, ida y vuelta, desde el casco, con los sectores', async () => {
    const llamadas = await abrir();
    // La salida que se ofrece primero es el casco (el círculo más grande).
    expect(screen.getByTestId('grupo-sectores-salida')).toHaveValue('El Vigía (casco urbano)');
    await userEvent.type(screen.getByTestId('grupo-sectores-grupo'), 'La Blanca y Caño Seco');
    await userEvent.type(screen.getByTestId('grupo-sectores-precio'), '3');
    await userEvent.type(screen.getByTestId('grupo-sectores-noche'), '5');
    await userEvent.type(
      screen.getByTestId('grupo-sectores-lista'),
      'Caño Seco II; 8.6350337; -71.6186862; 0.5{enter}Aroa I; 8.648937; -71.633224; 0.45',
    );
    expect(screen.getByText('2 sectores listos para cargar.')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('grupo-sectores-guardar'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('24 rutas nuevas'));
    // Tras guardar queda el grupo escrito (para ajustar su precio al momento) y la lista vacía.
    expect(screen.getByTestId('grupo-sectores-grupo')).toHaveValue('La Blanca y Caño Seco');
    expect(screen.getByTestId('grupo-sectores-lista')).toHaveValue('');
    const put = llamadas.find((l) => l.metodo === 'PUT')?.cuerpo;
    expect(put).toEqual({
      zona: 'VE-MER-ELVIGIA',
      servicio: 'moto',
      grupo: 'La Blanca y Caño Seco',
      desde: CASCO,
      precio: 300,
      precioNoche: 500,
      precioMadrugada: null,
      idaYVuelta: true,
      sectores: [
        { nombre: 'Caño Seco II', lat: 8.6350337, lng: -71.6186862, radioKm: 0.5 },
        { nombre: 'Aroa I', lat: 8.648937, lng: -71.633224, radioKm: 0.45 },
      ],
    });
  });

  it('la noche más barata que el día no se manda, y lo dice', async () => {
    const llamadas = await abrir();
    await userEvent.type(screen.getByTestId('grupo-sectores-grupo'), 'La Blanca');
    await userEvent.type(screen.getByTestId('grupo-sectores-precio'), '3');
    await userEvent.type(screen.getByTestId('grupo-sectores-noche'), '2');
    await userEvent.click(screen.getByTestId('grupo-sectores-guardar'));
    expect(screen.getByRole('alert')).toHaveTextContent('no pueden ser menores que el de día');
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
  });
});

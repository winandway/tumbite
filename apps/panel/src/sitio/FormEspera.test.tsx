import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormEspera } from './FormEspera';

/**
 * C-ESPERA-LUGAR-REAL y C-ESPERA-TIPO-CLARO (2 dic 2026, Richard por Gerencia) — la lista de espera
 * de la web: con «Usar mi ubicación» se ve la ciudad real (ciudad, municipio y estado) y no se pide
 * escribirla; el negocio deja su rubro, su dirección y su teléfono.
 */
function servidor() {
  const llamadas: { url: string; metodo: string; cuerpo: Record<string, unknown> | undefined }[] =
    [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    llamadas.push({
      url,
      metodo: init?.method ?? 'GET',
      cuerpo: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined,
    });
    // El catálogo de lugares de verdad (el mismo archivo que sirve el sitio).
    if (url.startsWith('/lugares/')) {
      try {
        return new Response(readFileSync(join(__dirname, '../../public', url), 'utf8'));
      } catch {
        return new Response('', { status: 404 });
      }
    }
    return new Response(JSON.stringify({ ok: true, lugar: null, sugerencias: [] }), {
      status: 201,
    });
  });
  return llamadas;
}

describe('lista de espera de la web (C-ESPERA-LUGAR-REAL, C-ESPERA-TIPO-CLARO)', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('con su ubicación muestra su ciudad real y manda el punto, sin pedir la ciudad escrita', async () => {
    const llamadas = servidor();
    vi.stubGlobal('navigator', {
      ...navigator,
      geolocation: {
        getCurrentPosition: (ok: (p: unknown) => void) =>
          ok({ coords: { latitude: 9.149896953730629, longitude: -71.0800695978105 } }),
      },
    });
    render(<FormEspera tipo="comensal" idioma="es" titulo="Avísame" />);
    expect(screen.getByLabelText('Ciudad o pueblo')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('espera-usar-ubicacion'));
    const lugar = await screen.findByTestId('espera-ubicacion');
    expect(lugar).toHaveTextContent('Caja Seca, Zulia');
    expect(lugar).toHaveTextContent('Municipio');
    expect(screen.queryByLabelText('Ciudad o pueblo')).toBeNull();
    await userEvent.type(screen.getByLabelText('Nombre'), 'Ana Pérez');
    await userEvent.type(screen.getByLabelText('Correo'), 'ana@ejemplo.com');
    await userEvent.click(screen.getByRole('button', { name: 'Anotarme' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toMatchObject({
        tipo: 'comensal',
        ciudad: '',
        lat: 9.149896953730629,
        lng: -71.0800695978105,
      }),
    );
  });

  it('el negocio pide qué vende, su dirección y su teléfono, y los manda', async () => {
    const llamadas = servidor();
    render(<FormEspera tipo="restaurante" idioma="es" titulo="Quiero traer Divoox" />);
    await userEvent.type(screen.getByLabelText('Nombre del negocio'), 'Pizzería Ejemplo');
    await userEvent.selectOptions(screen.getByLabelText('Qué vende tu negocio'), 'panaderia');
    await userEvent.type(screen.getByLabelText('Dirección del negocio'), 'Avenida Principal 3');
    await userEvent.type(screen.getByLabelText('Teléfono del negocio'), '+58 414 000 0006');
    await userEvent.click(screen.getByRole('button', { name: 'Anotarme' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toMatchObject({
        tipo: 'restaurante',
        negocio: 'Pizzería Ejemplo',
        rubro: 'panaderia',
        direccionNegocio: 'Avenida Principal 3',
        telefonoNegocio: '+58 414 000 0006',
      }),
    );
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperEsperaCiudad } from './SuperEsperaCiudad';

/**
 * C-ESPERA-APERTURA y C-ESPERA-TIPO-CLARO (2 dic 2026, Richard por Gerencia) — todos los países.
 * «Ciudades por abrir»: clientes, conductores y negocios por ciudad; quienes esperan sin cuenta con lo
 * de su tipo; y en una zona recién abierta, el aviso de apertura sale solo con la confirmación.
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

const CAJA_SECA = {
  pais: 'VE',
  estado: 'V',
  municipio: 'Sucre',
  ciudad: 'Ciudad Ejemplo',
  lugarId: 'gn:1',
  clientes: 5,
  conductores: 2,
  negocios: 1,
  anonimos: 3,
  desde: '2026-12-02T12:00:00Z',
};

describe('Ciudades por abrir (C-ESPERA-TIPO-CLARO, C-ESPERA-APERTURA)', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('cada ciudad dice sus clientes, conductores y negocios, y quién espera sin cuenta con lo de su tipo', async () => {
    servidor((url) => {
      if (url.includes('/aperturas')) return { aperturas: [] };
      if (url.includes('/personas'))
        return {
          personas: [],
          anotados: [
            {
              id: 'a1',
              tipo: 'restaurante',
              nombre: 'Rosa Ejemplo',
              negocio: 'Pizzería Ejemplo',
              rubro: 'restaurante',
              direccionNegocio: 'Avenida Principal, local 3',
              telefonoNegocio: '+58 414 000 0006',
              telefono: '+58 414 000 0005',
              lugarOrigen: 'ubicacion',
            },
            { id: 'a2', tipo: 'repartidor', nombre: 'Leo Ejemplo', vehiculo: 'moto' },
          ],
        };
      return { total: 8, ciudades: [CAJA_SECA] };
    });
    render(<SuperEsperaCiudad base="/panel/x" idioma="es" />);
    const tabla = await screen.findByTestId('espera-tabla');
    const encabezados = within(tabla)
      .getAllByRole('columnheader')
      .map((h) => h.textContent);
    expect(encabezados).toEqual([
      'Ciudad',
      'Esperando',
      'Clientes',
      'Conductores',
      'Negocios',
      'Sin cuenta',
      'Desde',
    ]);
    expect(screen.getByTestId('espera-n-gn:1')).toHaveTextContent('8');
    await userEvent.click(screen.getByRole('button', { name: /Ver quiénes esperan en/ }));
    const anotados = await screen.findByTestId('espera-anotados');
    expect(anotados).toHaveTextContent('Pizzería Ejemplo');
    expect(anotados).toHaveTextContent('Negocio');
    expect(anotados).toHaveTextContent('Restaurante');
    expect(anotados).toHaveTextContent('Avenida Principal, local 3');
    expect(anotados).toHaveTextContent('Teléfono del negocio: +58 414 000 0006');
    expect(anotados).toHaveTextContent('Ciudad por su ubicación');
    expect(anotados).toHaveTextContent('Moto');
  });

  it('el aviso de apertura sale solo con el segundo toque, y los pendientes se marcan contactados', async () => {
    const llamadas = servidor((url, init) => {
      if (url.endsWith('/avisar')) return { avisados: 3, fallidos: 0, quedan: 0 };
      if (init?.method === 'PATCH') return { ok: true };
      if (url.includes('/contactos'))
        return {
          contactos: [
            {
              id: 'p1',
              tipo: 'negocio',
              nombre: 'Rosa Ejemplo',
              negocio: 'Pizzería Ejemplo',
              rubro: 'Restaurante',
              direccion: 'Avenida Principal, local 3',
              telefono: '+58 414 000 0005',
              telefonoNegocio: '+58 414 000 0006',
              correo: '',
              vehiculo: '',
              contacto: 'pendiente',
            },
          ],
        };
      if (url.includes('/aperturas'))
        return {
          aperturas: [
            {
              zonaId: 'VE-ZUL-EJEMPLO',
              zona: 'Ciudad Ejemplo',
              porAvisar: 3,
              avisados: 0,
              fallidos: 0,
              porContactar: 1,
            },
          ],
        };
      return { total: 0, ciudades: [] };
    });
    render(<SuperEsperaCiudad base="/panel/x" idioma="es" />);
    const tarjeta = await screen.findByTestId('apertura-VE-ZUL-EJEMPLO');
    expect(tarjeta).toHaveTextContent('3 personas por avisar');
    await userEvent.click(within(tarjeta).getByTestId('apertura-avisar'));
    // El primer toque solo pregunta: no se mandó nada.
    expect(llamadas.some((l) => l.url.endsWith('/avisar'))).toBe(false);
    expect(within(tarjeta).getByTestId('apertura-confirmar')).toHaveTextContent(
      '¿Ya está abierta Ciudad Ejemplo?',
    );
    await userEvent.click(
      within(tarjeta).getByRole('button', { name: 'Sí, confirmar la apertura y avisar' }),
    );
    await waitFor(() =>
      expect(llamadas.find((l) => l.url.endsWith('/avisar'))?.cuerpo).toEqual({ confirmo: true }),
    );
    expect(await within(tarjeta).findByRole('status')).toHaveTextContent('Avisados: 3.');

    await userEvent.click(within(tarjeta).getByRole('button', { name: 'Ver a quién contactar' }));
    const contactos = await within(tarjeta).findByTestId('apertura-contactos');
    expect(contactos).toHaveTextContent('Pizzería Ejemplo');
    expect(contactos).toHaveTextContent('Avenida Principal, local 3');
    await userEvent.click(within(contactos).getByRole('button', { name: 'Marcar contactado' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PATCH')).toMatchObject({
        url: '/datos/admin/aperturas/pendientes/p1',
        cuerpo: { contactado: true },
      }),
    );
  });
});

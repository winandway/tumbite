import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SuperKyc } from './SuperKyc';
import { REFRESCO_FLOTA_MS } from './FlotaVerificaciones';

/**
 * C-VERIFICACIONES-FLOTA (12 dic 2026, Richard por Gerencia) — todos los países. La pantalla de
 * Verificaciones: cabecera compacta con UNA tuerca, la franja de flota (cuántos hay y cuántos están
 * conectados, por grupo), que sigue a los filtros, filtra la lista al tocar una ficha y se actualiza
 * sola sin escribir nada.
 */
const BASE = '/panel/control-x';

type Llamada = { url: string; metodo: string };
const FLOTA = {
  grupos: [
    { grupo: 'moto', vehiculos: 12, conectados: 3 },
    { grupo: 'auto', vehiculos: 5, conectados: 1 },
    { grupo: 'camioneta', vehiculos: 2, conectados: 0 },
    { grupo: 'camion', vehiculos: 1, conectados: 1 },
  ],
  total: { conductores: 19, conectados: 5, vehiculos: 20 },
};

function servidor(flota: unknown = FLOTA) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    llamadas.push({ url, metodo: init?.method ?? 'GET' });
    const r = url.startsWith('/datos/admin/kyc/flota')
      ? flota
      : url.startsWith('/datos/admin/kyc?')
        ? { solicitudes: [], siguiente: null, totales: { por_revisar: 0, pueden_trabajar: 7 } }
        : url.includes('/horario/ciudades')
          ? {
              ciudades: [
                { id: 'VE-BOL-GUAYANA', nombre: 'Ciudad Guayana', pais: 'VE' },
                { id: 'VE-MER-ELVIGIA', nombre: 'El Vigía', pais: 'VE' },
                { id: 'US-MI-NOVI', nombre: 'Novi', pais: 'US' },
              ],
            }
          : url.includes('/preferencias/')
            ? { valor: {}, guardada: false }
            : {};
    return new Response(JSON.stringify(r), { status: 200 });
  });
  return llamadas;
}
const deFlota = (l: Llamada[]) => l.filter((x) => x.url.startsWith('/datos/admin/kyc/flota'));
const deLista = (l: Llamada[]) => l.filter((x) => x.url.startsWith('/datos/admin/kyc?'));

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('C-VERIFICACIONES-FLOTA · la cabecera compacta', () => {
  it('a la vista solo quedan Driver o Merchant y UNA tuerca; Configuración va adentro', async () => {
    servidor();
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    await screen.findByTestId('flota-verificaciones');
    expect(screen.queryByRole('link', { name: /Configuración/ })).toBeNull();
    const tuerca = screen.getByTestId('ajustes-verificaciones');
    expect(tuerca).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(tuerca);
    expect(tuerca).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: /Configuración/ })).toHaveAttribute(
      'href',
      `${BASE}/verifications/settings`,
    );
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('link', { name: /Configuración/ })).toBeNull();
    // Todos los filtros viven en UNA franja, con su botón para plegarla en el celular.
    const franja = screen.getByTestId('kyc-filtros');
    expect(within(franja).getByTestId('selector-ciudad')).toBeInTheDocument();
    expect(within(franja).getByTestId('kyc-lugar-estado')).toBeInTheDocument();
    expect(within(franja).getByTestId('filtro-cuentas')).toBeInTheDocument();
    expect(within(franja).getByTestId('orden-bandeja')).toBeInTheDocument();
    const plegar = screen.getByTestId('kyc-filtros-boton');
    expect(plegar).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(plegar);
    expect(plegar).toHaveAttribute('aria-expanded', 'true');
    const css = readFileSync(join(import.meta.dirname, 'verificaciones.css'), 'utf8');
    expect(css).toMatch(/\.kyc-barra\[data-abierta='false'\] \.kyc-filtros \{\s*display: none;/);
  });
});

describe('C-VERIFICACIONES-FLOTA · la franja', () => {
  it('una ficha por grupo con cuántos hay y cuántos están conectados, y el total de personas', async () => {
    const llamadas = servidor();
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const franja = await screen.findByTestId('flota-verificaciones');
    await screen.findByTestId('flota-moto');
    expect(screen.getByTestId('flota-moto')).toHaveTextContent('Motos');
    expect(screen.getByTestId('flota-moto-hay')).toHaveTextContent('12');
    expect(screen.getByTestId('flota-moto-conectados')).toHaveTextContent('3 conectadas');
    expect(screen.getByTestId('flota-auto')).toHaveTextContent('Autos');
    expect(screen.getByTestId('flota-auto-conectados')).toHaveTextContent('1 conectado');
    expect(screen.getByTestId('flota-camioneta')).toHaveTextContent('Camionetas');
    expect(screen.getByTestId('flota-camioneta-conectados')).toHaveAttribute('data-hay', 'false');
    expect(screen.getByTestId('flota-camion')).toHaveTextContent('Camiones');
    expect(screen.getByTestId('flota-total')).toHaveTextContent('19 conductores');
    expect(screen.getByTestId('flota-total')).toHaveTextContent('5 conectados');
    // Va arriba de la lista y pide solo cuentas reales (el filtro de la pantalla).
    expect(
      franja.compareDocumentPosition(screen.getByTestId('kyc-lista')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(deFlota(llamadas).at(-1)?.url).toContain('cuentas=reales');
  });

  it('sigue a la ciudad, y al país elegido sin ciudad; la lista también', async () => {
    const llamadas = servidor();
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    await screen.findByTestId('flota-moto');
    await userEvent.click(screen.getByTestId('selector-ciudad-ciudad'));
    await userEvent.click(await screen.findByRole('option', { name: 'Ciudad Guayana' }));
    await waitFor(() => expect(deFlota(llamadas).at(-1)?.url).toContain('zona=VE-BOL-GUAYANA'));
    expect(screen.getByTestId('flota-total')).toHaveTextContent('Flota · Ciudad Guayana');
    // Sin ciudad, con el país: la franja y la lista piden ese país.
    await userEvent.click(screen.getByTestId('selector-ciudad-ciudad'));
    await userEvent.click(await screen.findByRole('option', { name: 'Todas las ciudades' }));
    await userEvent.click(screen.getByTestId('selector-ciudad-pais'));
    await userEvent.click(await screen.findByRole('option', { name: 'Estados Unidos' }));
    await waitFor(() => expect(deFlota(llamadas).at(-1)?.url).toContain('zonaPais=US'));
    expect(deFlota(llamadas).at(-1)?.url).not.toContain('zona=');
    await waitFor(() => expect(deLista(llamadas).at(-1)?.url).toContain('zonaPais=US'));
  });

  it('tocar una ficha filtra la lista por ese grupo y abre «Pueden trabajar»; tocarla otra vez lo quita', async () => {
    const llamadas = servidor();
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const motos = await screen.findByTestId('flota-moto');
    expect(motos).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(motos);
    await waitFor(() => expect(deLista(llamadas).at(-1)?.url).toContain('vehiculo=moto'));
    expect(deLista(llamadas).at(-1)?.url).toContain('estado=pueden_trabajar');
    expect(screen.getByTestId('flota-moto')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('flota-filtro')).toHaveTextContent(/solo a quienes tienen motos/);
    // La franja NO se filtra por el grupo: sigue mostrando toda la flota.
    expect(deFlota(llamadas).every((l) => !l.url.includes('vehiculo='))).toBe(true);
    await userEvent.click(screen.getByTestId('flota-moto'));
    await waitFor(() => expect(deLista(llamadas).at(-1)?.url).not.toContain('vehiculo='));
    expect(screen.queryByTestId('flota-filtro')).toBeNull();
  });

  it('C-MOTOCARGA: la Motocarga tiene su ficha propia, en femenino, y filtra la lista', async () => {
    const llamadas = servidor({
      grupos: [
        { grupo: 'moto', vehiculos: 12, conectados: 3 },
        { grupo: 'motocarga', vehiculos: 4, conectados: 1 },
        { grupo: 'auto', vehiculos: 5, conectados: 1 },
      ],
      total: { conductores: 21, conectados: 5, vehiculos: 21 },
    });
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const ficha = await screen.findByTestId('flota-motocarga');
    expect(ficha).toHaveTextContent('Motocargas');
    expect(screen.getByTestId('flota-motocarga-hay')).toHaveTextContent('4');
    expect(screen.getByTestId('flota-motocarga-conectados')).toHaveTextContent('1 conectada');
    await userEvent.click(ficha);
    await waitFor(() => expect(deLista(llamadas).at(-1)?.url).toContain('vehiculo=motocarga'));
  });

  it('se actualiza sola cada minuto con la pestaña a la vista, y mirar no escribe', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const llamadas = servidor();
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    await screen.findByTestId('flota-moto');
    const antes = deFlota(llamadas).length;
    await act(async () => {
      vi.advanceTimersByTime(REFRESCO_FLOTA_MS + 50);
    });
    await waitFor(() => expect(deFlota(llamadas).length).toBe(antes + 1));
    expect(deFlota(llamadas).every((l) => l.metodo === 'GET')).toBe(true);
    // En segundo plano no pide nada.
    const visible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => {
      vi.advanceTimersByTime(REFRESCO_FLOTA_MS * 3);
    });
    expect(deFlota(llamadas).length).toBe(antes + 1);
    visible.mockRestore();
  });

  it('los negocios no tienen flota; si la lectura falla se dice y se puede reintentar', async () => {
    const llamadas = servidor({});
    render(<SuperKyc base={BASE} idioma="es" id={null} />);
    const total = await screen.findByTestId('flota-total');
    await waitFor(() => expect(total).toHaveTextContent('No se pudo leer la flota.'));
    const antes = deFlota(llamadas).length;
    await userEvent.click(within(total).getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(deFlota(llamadas).length).toBe(antes + 1));
    await userEvent.click(screen.getByTestId('tipo-negocios'));
    await waitFor(() => expect(screen.queryByTestId('flota-verificaciones')).toBeNull());
  });

  it('en inglés', async () => {
    servidor();
    render(<SuperKyc base={BASE} idioma="en" id={null} />);
    await screen.findByTestId('flota-moto');
    expect(screen.getByTestId('flota-moto')).toHaveTextContent('Motorcycles');
    expect(screen.getByTestId('flota-moto-conectados')).toHaveTextContent('3 online');
    expect(screen.getByTestId('flota-camioneta')).toHaveTextContent('SUVs and pickups');
    expect(screen.getByTestId('flota-camion')).toHaveTextContent('Trucks');
    expect(screen.getByTestId('flota-total')).toHaveTextContent('19 drivers');
    expect(screen.getByTestId('kyc-filtros-boton')).toHaveTextContent('Filters');
  });
});

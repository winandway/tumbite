// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

/**
 * C-RANGO-FUNDADOR (14 dic 2026) — todos los países. «Conductores fundadores» en el superadmin: por
 * ciudad el tope, los fundadores y los cupos que quedan; el dueño edita el tope y ve cuántos
 * recibieron el rango; con el tope por debajo de los que ya lo tienen, la fila lo explica; quien no es
 * el dueño ve el tope sin poder cambiarlo y sabe por qué.
 */
const llamadas: { metodo: string; ruta: string; cuerpo?: unknown }[] = [];
let dueno = true;
const ciudades = () => [
  {
    zonaId: 'VE-CAR-VALENCIA',
    ciudad: 'Valencia',
    pais: 'VE',
    tope: 500,
    fundadores: 312,
    quedan: 188,
    porEncima: 0,
    porDefecto: true,
  },
  {
    zonaId: 'VE-MER-ELVIGIA',
    ciudad: 'El Vigía',
    pais: 'VE',
    tope: 280,
    fundadores: 300,
    quedan: 0,
    porEncima: 20,
    porDefecto: false,
  },
];
const CAMBIOS = [
  {
    id: 'c1',
    zonaId: 'VE-MER-ELVIGIA',
    ciudad: 'El Vigía',
    antes: 300,
    despues: 280,
    porNombre: 'Divoox Soporte',
    otorgados: 0,
    en: '2026-12-14 10:00:00',
  },
];
vi.mock('./api', () => ({
  pedir: vi.fn(async (metodo: string, ruta: string, cuerpo?: unknown) => {
    llamadas.push({ metodo, ruta, cuerpo });
    if (metodo === 'PUT')
      return {
        ciudades: ciudades().map((c) =>
          c.zonaId === 'VE-CAR-VALENCIA'
            ? { ...c, tope: 520, quedan: 196, fundadores: 324, porDefecto: false }
            : c,
        ),
        cambios: CAMBIOS,
        dueno: true,
        cambio: { antes: 500, despues: 520, otorgados: 12 },
      };
    return { ciudades: ciudades(), cambios: CAMBIOS, dueno };
  }),
}));
vi.mock('./AyudaAqui', () => ({ AyudaAqui: () => null }));
const { RangoFundador } = await import('./RangoFundador');

beforeEach(() => {
  // Cada caso arranca sin borradores del anterior (el campo del tope guarda lo escrito).
  localStorage.clear();
  llamadas.length = 0;
  dueno = true;
});
afterEach(cleanup);

describe('C-RANGO-FUNDADOR: la pantalla Conductores fundadores', () => {
  it('muestra por ciudad el tope, los fundadores, los cupos y el registro de cambios', async () => {
    render(<RangoFundador idioma="es" />);
    const fila = await screen.findByTestId('rango-fundador-VE-CAR-VALENCIA');
    expect(within(fila).getByTestId('rango-fundador-fundadores').textContent).toBe('312');
    expect(within(fila).getByTestId('rango-fundador-quedan').textContent).toBe('188');
    expect(within(fila).getByText('Por defecto')).toBeTruthy();
    const registro = screen.getByTestId('rango-fundador-registro');
    expect(within(registro).getByText('Divoox Soporte')).toBeTruthy();
    expect(within(registro).getByText('De 300 a 280')).toBeTruthy();
  });

  it('con el tope por debajo de los fundadores, explica que nadie pierde el rango', async () => {
    render(<RangoFundador idioma="es" />);
    const aviso = await screen.findByTestId('rango-fundador-por-encima');
    expect(aviso.textContent).toContain('los 20 que pasan del tope conservan su rango');
  });

  it('el dueño cambia el tope y ve cuántos recibieron el rango', async () => {
    render(<RangoFundador idioma="es" />);
    const fila = await screen.findByTestId('rango-fundador-VE-CAR-VALENCIA');
    fireEvent.change(within(fila).getByTestId('rango-fundador-campo'), {
      target: { value: '520' },
    });
    fireEvent.click(within(fila).getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Listo. Valencia ahora tiene 12 fundadores nuevos.');
    expect(llamadas.find((l) => l.metodo === 'PUT')).toEqual({
      metodo: 'PUT',
      ruta: '/datos/admin/rango-fundador/zonas/VE-CAR-VALENCIA',
      cuerpo: { tope: 520 },
    });
  });

  it('un tope inválido no se manda y dice por qué', async () => {
    render(<RangoFundador idioma="es" />);
    const fila = await screen.findByTestId('rango-fundador-VE-CAR-VALENCIA');
    fireEvent.change(within(fila).getByTestId('rango-fundador-campo'), { target: { value: '-3' } });
    fireEvent.click(within(fila).getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Escribe un número entero, de 0 en adelante.');
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
  });

  it('quien no es el dueño ve el tope sin poder cambiarlo y sabe por qué', async () => {
    dueno = false;
    render(<RangoFundador idioma="en" />);
    const fila = await screen.findByTestId('rango-fundador-VE-CAR-VALENCIA');
    expect((within(fila).getByTestId('rango-fundador-campo') as HTMLInputElement).disabled).toBe(
      true,
    );
    expect(within(fila).queryByRole('button')).toBeNull();
    expect(screen.getByText('Only the owner of Divoox can change the limit.')).toBeTruthy();
  });
});

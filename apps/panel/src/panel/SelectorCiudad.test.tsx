import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { estadoDeCiudad } from '@tumbite/compartido';
import { SelectorCiudad } from './SelectorCiudad';

/**
 * C-SELECTOR-CIUDAD-PANEL (30 nov 2026, orden de Richard por Gerencia, roadmap 0.47): la pieza única
 * del panel para elegir País → Estado → Ciudad, con buscador en cada desplegable, el atajo «Mis
 * ciudades» y la última ciudad recordada en las pantallas de una ciudad. Y ninguna pantalla del panel
 * vuelve a pintar una fila de botones de ciudades.
 */
const ZONAS = [
  { id: 'VE-MER-ELVIGIA', nombre: 'El Vigía', pais: 'VE' },
  { id: 'VE-MER-TUCANI', nombre: 'Tucaní', pais: 'VE' },
  { id: 'VE-ZUL-MARACAIBO', nombre: 'Maracaibo', pais: 'VE' },
  { id: 'US-MI-NOVI', nombre: 'Novi', pais: 'US' },
  { id: 'US-MI-DETROIT', nombre: 'Detroit', pais: 'US' },
  { id: 'US-FL-MIAMI', nombre: 'Miami', pais: 'US' },
];

const abrir = (testid: string) => fireEvent.click(screen.getByTestId(testid));
const opciones = () => screen.getAllByRole('option').map((o) => o.textContent);
const elegir = (nombre: string) => fireEvent.click(screen.getByRole('option', { name: nombre }));

describe('C-SELECTOR-CIUDAD-PANEL', () => {
  beforeEach(() => localStorage.clear());

  it('el estado sale del código de la ciudad', () => {
    expect(estadoDeCiudad(ZONAS[0]!).nombre).toBe('Mérida');
    expect(estadoDeCiudad(ZONAS[3]!).nombre).toBe('Michigan');
    expect(estadoDeCiudad({ id: 'VE-ZZ-REVIEW', nombre: 'Revisión', pais: 'VE' }).nombre).toBe(
      'Zonas internas',
    );
    expect(estadoDeCiudad({ id: 'US-XQ-OTRA', nombre: 'Otra', pais: 'US' }).nombre).toBe('XQ');
  });

  it('País → Estado → Ciudad en una línea; cada lista filtra la siguiente', () => {
    const alCambiar = vi.fn();
    render(
      <SelectorCiudad zonas={ZONAS} valor={null} alCambiar={alCambiar} idioma="es" pantalla="x" />,
    );
    const grupo = screen.getByRole('group', { name: 'Elegir ciudad' });
    expect(within(grupo).getAllByRole('button', { expanded: false })).toHaveLength(4);
    abrir('selector-ciudad-pais');
    expect(opciones()).toEqual(['Todos', 'Estados Unidos', 'Venezuela']);
    elegir('Venezuela');
    abrir('selector-ciudad-estado');
    expect(opciones()).toEqual(['Todos', 'Mérida', 'Zulia']);
    elegir('Mérida');
    abrir('selector-ciudad-ciudad');
    expect(opciones()).toEqual(['El Vigía', 'Tucaní']);
    elegir('Tucaní');
    expect(alCambiar).toHaveBeenLastCalledWith('VE-MER-TUCANI');
  });

  it('cada desplegable tiene buscador sin acentos y se elige con el teclado', () => {
    const alCambiar = vi.fn();
    render(
      <SelectorCiudad zonas={ZONAS} valor={null} alCambiar={alCambiar} idioma="es" pantalla="x" />,
    );
    abrir('selector-ciudad-ciudad');
    const buscador = screen.getByRole('combobox', { name: 'Ciudad: Buscar…' });
    fireEvent.change(buscador, { target: { value: 'tucani' } });
    expect(opciones()).toEqual(['Tucaní']);
    fireEvent.keyDown(buscador, { key: 'Enter' });
    expect(alCambiar).toHaveBeenLastCalledWith('VE-MER-TUCANI');
    abrir('selector-ciudad-estado');
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('recuerda la última ciudad de la pantalla y la ofrece en «Mis ciudades»', () => {
    const primera = vi.fn();
    const { unmount } = render(
      <SelectorCiudad
        zonas={ZONAS}
        valor="US-MI-NOVI"
        alCambiar={primera}
        idioma="es"
        pantalla="saldo"
      />,
    );
    abrir('selector-ciudad-ciudad');
    expect(opciones()).toEqual(['Detroit', 'Novi']);
    elegir('Detroit');
    unmount();
    const segunda = vi.fn();
    render(
      <SelectorCiudad
        zonas={ZONAS}
        valor="US-MI-NOVI"
        alCambiar={segunda}
        idioma="en"
        pantalla="saldo"
      />,
    );
    expect(segunda).toHaveBeenCalledWith('US-MI-DETROIT');
    abrir('selector-ciudad-mis');
    const mis = screen.getByRole('menu', { name: 'My cities' });
    fireEvent.click(within(mis).getByRole('menuitem', { name: /Detroit/ }));
    expect(segunda).toHaveBeenLastCalledWith('US-MI-DETROIT');
  });

  it('en una lista con «Todas las ciudades» no recuerda (C-FILTROS-AL-ENTRAR)', () => {
    localStorage.setItem('divoox.ciudad.sin-sesion.lista', 'VE-MER-TUCANI');
    const alCambiar = vi.fn();
    render(
      <SelectorCiudad
        zonas={ZONAS}
        valor={null}
        alCambiar={alCambiar}
        idioma="es"
        pantalla="lista"
        todas
      />,
    );
    expect(alCambiar).not.toHaveBeenCalled();
    expect(screen.getByTestId('selector-ciudad-ciudad')).toHaveTextContent('Todas las ciudades');
  });

  it('ninguna pantalla del panel pinta una fila de botones de ciudades', () => {
    const fuentes = (d: string): string[] =>
      readdirSync(d).flatMap((n) => {
        const r = join(d, n);
        if (statSync(r).isDirectory()) return fuentes(r);
        return /\.tsx$/.test(n) && !n.includes('.test.') ? [r] : [];
      });
    const malas = fuentes(join(__dirname)).filter((f) => {
      const lineas = readFileSync(f, 'utf8').split('\n');
      return lineas.some(
        (l, i) =>
          /\b(zonas|ciudades)\.map\(\(\w+\) => \(/.test(l) &&
          lineas.slice(i + 1, i + 3).some((x) => /<button\b/.test(x)),
      );
    });
    expect(malas).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GastosLimites, type Limite } from './GastosLimites';

/** C-GASTOS-CONECTADOS (1 ene 2027, todos los países): «Límites que nos pusimos». Cifras inventadas. */
const texto = (nombre: string) => ({
  nombre,
  siLlega: `Pasa algo con ${nombre}`,
  evita: 'Evita algo',
  donde: 'Se cambia allá',
});
const LIMITES: Limite[] = [
  {
    id: 'google-a',
    grupo: 'mapas',
    limite: [{ n: 1200, unidad: 'consultas' }],
    periodo: 'dia',
    antes: 50000,
    desde: '2027-03-01',
    comprobado: '2027-03-02',
    es: texto('Lugares'),
    en: texto('Places'),
  },
  {
    id: 'google-b',
    grupo: 'mapas',
    limite: [{ n: 30, unidad: 'usd' }],
    periodo: 'mes',
    desde: null,
    soloAvisa: true,
    comprobado: '2027-03-02',
    es: texto('Aviso'),
    en: texto('Alert'),
  },
  {
    id: 'propio',
    grupo: 'mapas',
    limite: [{ n: 90, unidad: 'consultas' }],
    periodo: 'dia',
    desde: '2027-02-01',
    usado: { n: 18, unidad: 'consultas' },
    es: texto('Rutas'),
    en: texto('Routes'),
  },
  {
    id: 'roto',
    grupo: 'ia',
    limite: null,
    periodo: 'dia',
    desde: '2027-02-01',
    usado: null,
    es: texto('Respuestas'),
    en: texto('Replies'),
  },
];

describe('C-GASTOS-CONECTADOS · límites que nos pusimos', () => {
  it('cada tarjeta dice el límite, qué pasa, qué evita, desde cuándo y dónde se cambia', () => {
    render(<GastosLimites limites={LIMITES} idioma="es" />);
    const t = within(screen.getByTestId('limite-google-a'));
    expect(t.getByText('1.200 consultas al día')).toBeTruthy();
    expect(t.getByText('Antes: 50.000')).toBeTruthy();
    expect(t.getByText('Pasa algo con Lugares')).toBeTruthy();
    expect(t.getByText('Evita algo')).toBeTruthy();
    expect(t.getByText('Se cambia allá')).toBeTruthy();
    expect(t.getByText(/Anotado a mano.*2 mar 2027/)).toBeTruthy();
    // Sin contador propio no hay número de uso.
    expect(t.queryByText(/Hoy/)).toBeNull();
  });

  it('el aviso de gasto dice que avisa y no corta; el nuestro, lo que va hoy', () => {
    render(<GastosLimites limites={LIMITES} idioma="es" />);
    expect(within(screen.getByTestId('limite-google-b')).getByText('Avisa, no corta')).toBeTruthy();
    // Sin fecha anotada lo dice; no inventa una.
    expect(screen.getByText('Sin fecha anotada')).toBeTruthy();
    const mio = within(screen.getByTestId('limite-propio'));
    expect(mio.getByText('Hoy van 18')).toBeTruthy();
    expect(mio.queryByText(/Anotado a mano/)).toBeNull();
  });

  it('solo se mira: los únicos botones cambian de grupo; lo que no se pudo leer no es cero', async () => {
    render(<GastosLimites limites={LIMITES} idioma="es" />);
    expect(screen.getAllByRole('button').every((b) => b.hasAttribute('aria-pressed'))).toBe(true);
    expect(screen.queryByRole('textbox')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Inteligencia artificial/ }));
    const roto = screen.getByTestId('limite-roto');
    expect(within(roto).getByText('No se pudo leer el límite')).toBeTruthy();
    expect(within(roto).getByText('No se pudo leer lo usado hoy')).toBeTruthy();
    expect(roto.textContent).not.toMatch(/\b0\b/);
    expect(screen.queryByTestId('limite-google-a')).toBeNull();
  });

  it('en inglés, en inglés; y si no llegaron, lo dice', () => {
    const { rerender } = render(<GastosLimites limites={LIMITES} idioma="en" />);
    expect(screen.getByText('1,200 requests per day')).toBeTruthy();
    expect(screen.getByText('Places')).toBeTruthy();
    rerender(<GastosLimites limites={null} idioma="en" />);
    expect(screen.getByRole('alert')).toBeTruthy();
  });
});

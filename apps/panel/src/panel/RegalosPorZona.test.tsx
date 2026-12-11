import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { ErrorApi } from '@tumbite/compartido';
import { RegalosPorZona } from './RegalosPorZona';
import { conFirmaDueno } from './firmaDueno';

/**
 * C-REGALOS-TOPE-ZONA en el panel (9 dic 2026): la vista «Regalos encendidos por zona» con lo gastado,
 * la marca del 80 % y la suma de la zona; y el motivo del dueño que se pide solo cuando el servidor lo
 * exige, sin pedírselo a quien no es el dueño.
 */
const DATOS = {
  dueno: false,
  tope: { moneda: 'USD', presupuesto: 10000, diario: 2500 },
  zonas: [
    { id: 'Z1', nombre: 'El Vigía', pais: 'VE', moneda: 'USD' },
    { id: 'Z2', nombre: 'Upata', pais: 'VE', moneda: 'USD' },
  ],
  programas: [
    {
      programa: 'conductor_nuevo',
      zonaId: 'Z1',
      activo: true,
      monto: 500,
      presupuesto: 4000,
      diario: 1000,
      moneda: 'USD',
      gastado: 3300,
      gastado24h: 500,
    },
    {
      programa: 'clientes_bienvenida',
      zonaId: 'Z1',
      activo: true,
      monto: 500,
      presupuesto: 4000,
      diario: 1000,
      moneda: 'USD',
      gastado: 500,
      gastado24h: 0,
    },
    // Apagado: no sale.
    {
      programa: 'conductor_nuevo',
      zonaId: 'Z2',
      activo: false,
      monto: 500,
      presupuesto: 30000,
      diario: null,
      moneda: 'USD',
      gastado: 5500,
      gastado24h: 0,
    },
  ],
};

describe('C-REGALOS-TOPE-ZONA: «Regalos encendidos por zona»', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('muestra solo lo encendido, por zona, con lo gastado, la suma y la marca del 80 %', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(DATOS), { status: 200 }));
    render(<RegalosPorZona idioma="es" />);
    const zona = await screen.findByTestId('regalos-zona-Z1');
    expect(screen.queryByTestId('regalos-zona-Z2')).toBeNull();
    expect(zona.textContent).toContain('Suma de la zona: $80.00 de presupuesto');
    const arranque = within(zona).getByTestId('regalo-Z1-conductor_nuevo');
    expect(arranque.textContent).toContain('Arranque de conductores');
    expect(arranque.textContent).toContain('(83 %)');
    expect(arranque.textContent).toContain('Llegó al 80 %');
    expect(within(zona).getByTestId('regalo-Z1-clientes_bienvenida').textContent).not.toContain(
      'Llegó al 80 %',
    );
    expect(screen.getByTestId('regalos-zona-dueno').textContent).toContain('pídeselo al dueño');
    // C-PANEL-CELULAR: es una frase; a 375 px tiene que bajar de línea, no empujar la página.
    expect(screen.getByTestId('regalos-zona-dueno').className).toContain('frase-larga');
    // Nada crudo del servidor en pantalla.
    expect(screen.getByTestId('regalos-por-zona').textContent).not.toMatch(
      /conductor_nuevo|USD 10000/,
    );
  });

  it('en inglés', async () => {
    vi.stubGlobal(
      'fetch',
      async () => new Response(JSON.stringify({ ...DATOS, dueno: true }), { status: 200 }),
    );
    render(<RegalosPorZona idioma="en" />);
    const zona = await screen.findByTestId('regalos-zona-Z1');
    expect(zona.textContent).toContain('Driver starter');
    expect(zona.textContent).toContain('Reached 80%');
    expect(screen.getByTestId('regalos-zona-dueno').textContent).toContain('You’re the owner');
  });
});

describe('C-REGALOS-TOPE-ZONA: el motivo del dueño', () => {
  const motivoDueno = new ErrorApi('Escribe el motivo', 422, 'motivo', { codigo: 'motivo_dueno' });
  const firmaDueno = new ErrorApi('Lo firma solo el dueño', 403, undefined, {
    codigo: 'firma_dueno',
  });

  it('sin firma pedida, guarda de una vez y no pregunta', async () => {
    const preguntar = vi.fn();
    const enviar = vi.fn(async (m?: string) => m ?? 'sin');
    expect(await conFirmaDueno(enviar, 'es', preguntar)).toBe('sin');
    expect(preguntar).not.toHaveBeenCalled();
  });

  it('si el servidor pide el motivo, lo pregunta y lo manda', async () => {
    const preguntar = vi.fn(() => '  Campaña de diciembre ');
    const enviar = vi.fn(async (m?: string) => {
      if (!m) throw motivoDueno;
      return m;
    });
    expect(await conFirmaDueno(enviar, 'es', preguntar)).toBe('Campaña de diciembre');
    expect(enviar).toHaveBeenCalledTimes(2);
  });

  it('a quien no es el dueño no le pregunta: le muestra el error', async () => {
    const preguntar = vi.fn();
    await expect(
      conFirmaDueno(
        async () => {
          throw firmaDueno;
        },
        'es',
        preguntar,
      ),
    ).rejects.toBe(firmaDueno);
    expect(preguntar).not.toHaveBeenCalled();
  });

  it('si cancela la pregunta, no se guarda nada', async () => {
    const enviar = vi.fn(async (m?: string) => {
      if (!m) throw motivoDueno;
      return m;
    });
    await expect(conFirmaDueno(enviar, 'es', () => null)).rejects.toBe(motivoDueno);
    expect(enviar).toHaveBeenCalledTimes(1);
  });
});

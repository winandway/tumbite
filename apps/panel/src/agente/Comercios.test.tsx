// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ComerciosGerente, type DatosComercios, detalleComercio } from './Comercios';
import { TEXTOS_OPERACIONES } from './textosOperaciones';

/**
 * C-COMERCIOS-DEL-GERENTE (25 dic 2026) — todos los países. La pestaña «Comercios» del Gerente: avisa
 * cuántos comercios aprobados no tienen carta, los muestra arriba con lo que les falta, y el teléfono
 * solo aparece si el servidor lo mandó.
 */
const base = {
  ciudad: 'El Vigía',
  tipo: 'restaurante',
  abierto: false,
  registrado: '2026-12-01 10:00:00',
  aprobado: '2026-12-02 10:00:00',
  recordatorios: 0,
};
const DATOS: DatosComercios = {
  zonas: [{ id: 'VE-MER-EL-VIGIA', nombre: 'El Vigía' }],
  paraEmpezar: 3,
  conContacto: false,
  totales: { sin_carta: 1, pocos: 1, revision: 0, listo: 1, pausado: 0 },
  limitado: false,
  comercios: [
    {
      ...base,
      id: 'a',
      nombre: 'Perros De Ejemplo',
      paso: 'sin_carta',
      productos: 0,
      dias: 6,
      recordatorios: 2,
    },
    { ...base, id: 'b', nombre: 'Arepas De Ejemplo', paso: 'pocos', productos: 1, dias: 2 },
    {
      ...base,
      id: 'c',
      nombre: 'Pizzas De Ejemplo',
      paso: 'listo',
      productos: 8,
      dias: 20,
      abierto: true,
    },
  ],
};

function servir(datos: DatosComercios) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (ruta: string) => {
      expect(String(ruta)).toBe('/datos/agent/city-businesses');
      return new Response(JSON.stringify(datos), {
        headers: { 'content-type': 'application/json' },
      });
    }),
  );
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('C-COMERCIOS-DEL-GERENTE · la pestaña «Comercios»', () => {
  it('la línea de cada comercio dice lo que le falta', () => {
    expect(detalleComercio(DATOS.comercios[0]!, 3, 'es')).toBe(
      '0 productos · aprobado hace 6 días · le enviamos 2 recordatorios',
    );
    expect(detalleComercio(DATOS.comercios[1]!, 3, 'es')).toBe(
      'tiene 1 de 3 para empezar · aprobado hace 2 días',
    );
    expect(detalleComercio(DATOS.comercios[2]!, 3, 'es')).toBe('8 productos · abierto ahora');
    // En revisión no hay productos ni días de aprobado: dice cuándo se registró, nunca queda vacía.
    const nuevo = {
      ...DATOS.comercios[0]!,
      paso: 'revision' as const,
      dias: null,
      recordatorios: 0,
    };
    expect(detalleComercio(nuevo, 3, 'es')).toMatch(/^se registró el 1 dic/);
    expect(detalleComercio(nuevo, 3, 'en')).toBe('signed up on Dec 1');
    expect(detalleComercio(DATOS.comercios[0]!, 3, 'en')).toBe(
      '0 items · approved 6 days ago · we sent 2 reminders',
    );
  });

  it('avisa de los aprobados sin carta, los lista y deja filtrar; sin teléfono si no llegó', async () => {
    servir(DATOS);
    render(<ComerciosGerente idioma="es" />);
    await waitFor(() => expect(screen.getByTestId('comercios-lista')).toBeTruthy());
    expect(screen.getByTestId('comercios-ayudar').textContent).toContain(
      'Un comercio aprobado no tiene carta',
    );
    expect(screen.getByTestId('comercios-ayudar').textContent).toContain('primeros 3 productos');
    // Con uno solo, el texto va en singular.
    expect(screen.getByTestId('comercios-ayudar').textContent).toContain('Visítalo y ayúdalo');
    expect(screen.getByTestId('comercios-lista').querySelectorAll('li')).toHaveLength(3);
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Listo para vender (1)' }));
    const filas = screen.getByTestId('comercios-lista').querySelectorAll('li');
    expect(filas).toHaveLength(1);
    expect(filas[0]?.textContent).toContain('Pizzas De Ejemplo');
  });

  it('con el permiso de contacto, el teléfono se puede tocar para llamar', async () => {
    servir({
      ...DATOS,
      conContacto: true,
      comercios: [{ ...DATOS.comercios[0]!, telefono: '0414-5550000' }],
    });
    render(<ComerciosGerente idioma="es" />);
    await waitFor(() => expect(screen.getByTestId('comercios-lista')).toBeTruthy());
    expect(document.querySelector('a[href="tel:0414-5550000"]')?.textContent).toBe('0414-5550000');
  });
});

describe('C-SALDO-PREPAGO-GERENTE: el historial nombra la venta a un comercio', () => {
  it('nunca sale el código crudo «venta_saldo_comercio», en ningún idioma', () => {
    for (const idioma of ['es', 'en'] as const)
      expect(TEXTOS_OPERACIONES[idioma].tipos.venta_saldo_comercio).toMatch(/comercio|business/);
  });
});

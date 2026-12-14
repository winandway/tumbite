import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ClaveFacilMostrada, opcionClaveFacil } from './CuentasPrueba';

/**
 * C-CLAVE-FACIL-PRUEBA (14 dic 2026, orden de Richard por Gerencia) — todos los países. En la ficha del
 * superadmin, «Poner contraseña fácil» sale SOLO en cuentas de prueba; pide confirmar, llama a la ruta
 * y muestra la contraseña una vez, grande, con «Anótala ahora». El servidor se niega igual con las
 * cuentas reales (apps/servidor/src/claveFacil.test.ts).
 */
afterEach(() => vi.unstubAllGlobals());

describe('C-CLAVE-FACIL-PRUEBA · el panel', () => {
  it('la opción sale solo cuando la cuenta es de prueba', () => {
    const s = readFileSync(join(import.meta.dirname, 'SuperFichas.tsx'), 'utf8');
    expect(s).toContain(
      '...(esPrueba === true ? [opcionClaveFacil(id, idioma, setClaveFacil, setError)] : []),',
    );
  });

  it('pide confirmar, llama a la ruta y entrega la contraseña', async () => {
    const llamadas: { url: string; cuerpo: string }[] = [];
    vi.stubGlobal('confirm', () => true);
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      llamadas.push({ url, cuerpo: String(init?.body) });
      return new Response(JSON.stringify({ correo: 'prueba@ejemplo.com', clave: 'sol-moto-47' }));
    });
    const mostrar = vi.fn();
    const o = opcionClaveFacil('u-1', 'es', mostrar, vi.fn());
    expect(o.texto).toBe('Poner contraseña fácil');
    o.alTocar();
    await vi.waitFor(() =>
      expect(mostrar).toHaveBeenCalledWith({ correo: 'prueba@ejemplo.com', clave: 'sol-moto-47' }),
    );
    expect(llamadas[0]?.url).toContain('/datos/admin/usuarios/u-1/clave-facil');
    expect(llamadas[0]?.cuerpo).toBe('{"confirmar":true}');
  });

  it('si no confirma, no llama a nada', () => {
    vi.stubGlobal('confirm', () => false);
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    opcionClaveFacil('u-1', 'en', vi.fn(), vi.fn()).alTocar();
    expect(f).not.toHaveBeenCalled();
  });

  it('la muestra una vez, grande, y se cierra con «Ya la anoté»', async () => {
    const cerrar = vi.fn();
    render(
      <ClaveFacilMostrada
        valor={{ correo: 'prueba@ejemplo.com', clave: 'sol-moto-47' }}
        idioma="es"
        alCerrar={cerrar}
      />,
    );
    expect(screen.getByTestId('clave-facil-valor').textContent).toBe('sol-moto-47');
    expect(screen.getByText('Anótala ahora: no se vuelve a mostrar.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ya la anoté' }));
    expect(cerrar).toHaveBeenCalled();
  });
});

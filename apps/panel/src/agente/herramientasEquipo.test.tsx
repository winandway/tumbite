import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HerramientasEquipo, TEXTOS_HERRAMIENTAS } from './HerramientasEquipo';

/**
 * C-DELEGAR-GERENTE (13 dic 2026): en «Operaciones», el Gerente de Zona enciende o apaga a cada persona
 * de su equipo las herramientas que él tiene. Lo que él no tiene (o Divoox le bloqueó) no se puede
 * encender, y la pantalla dice por qué.
 */
const h = (clave: string, nombre: string, laTienes: boolean, bloqueada = false) => ({
  clave,
  nombre: { es: nombre, en: nombre },
  descripcion: { es: '', en: '' },
  laTienes,
  bloqueada,
});

function servidor() {
  const puestos: unknown[] = [];
  let soporte = false;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    if (ruta === '/datos/agent/team-permissions')
      return new Response(
        JSON.stringify({
          herramientas: [
            h('kyc', 'Verificar conductores', false),
            h('registros.ver', 'Ver registros', true, true),
            h('soporte.ver', 'Atender el soporte', true),
          ],
          equipo: [
            {
              id: 'op-1',
              nombre: 'Operaciones De Ejemplo',
              estado: 'activo',
              permisos: { kyc: false, 'registros.ver': false, 'soporte.ver': soporte },
            },
          ],
        }),
      );
    if (ruta === '/datos/agent/team-permissions/op-1' && init?.method === 'PUT') {
      const d = JSON.parse(String(init.body)) as { permiso: string; activo: boolean };
      puestos.push(d);
      if (d.permiso === 'soporte.ver') soporte = d.activo;
      return new Response(JSON.stringify({ ok: true }));
    }
    return new Response(JSON.stringify({ error: 'No hay datos.' }), { status: 404 });
  });
  return puestos;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('C-DELEGAR-GERENTE: «Herramientas de tu equipo»', () => {
  it('enciende lo suyo, y lo que no tiene o le bloquearon no se puede encender y dice por qué', async () => {
    const puestos = servidor();
    render(<HerramientasEquipo idioma="es" />);
    await screen.findByTestId('agente-herramientas');
    const t = TEXTOS_HERRAMIENTAS.es;
    expect(screen.getByTestId('herramienta-op-1-kyc')).toHaveProperty('disabled', true);
    expect(screen.getByText(t.noLaTienes)).toBeTruthy();
    expect(screen.getByTestId('herramienta-op-1-registros.ver')).toHaveProperty('disabled', true);
    expect(screen.getByText(t.bloqueada)).toBeTruthy();
    const soporte = screen.getByTestId('herramienta-op-1-soporte.ver');
    expect(soporte.getAttribute('aria-checked')).toBe('false');
    await userEvent.click(soporte);
    expect(
      await screen.findByText(t.listo('Atender el soporte', 'Operaciones De Ejemplo', true)),
    ).toBeTruthy();
    expect(screen.getByTestId('herramienta-op-1-soporte.ver').getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(puestos).toEqual([{ permiso: 'soporte.ver', activo: true }]);
  });
});

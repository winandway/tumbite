import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CapacidadBases, TopesMedidor } from './MedidorBases';
import { PermisosContexto } from './permisosPanel';

/**
 * C-MEDIDOR-BASES (F0-4) en el panel — todos los países. El Resumen muestra cuánto pesa cada base
 * contra su tope, con el estado en palabras (nunca solo el color); Configuración cambia los topes,
 * con lo escrito validado y guardado como borrador hasta que se guarda.
 */
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const MEDICION = {
  medidoEn: '2026-12-16T12:00:00.000Z',
  avisoDesde: 0.7,
  topes: { conductores: 10, viajesHora: null, cuentas: 40000, tamanoGb: 7 },
  estado: 'error',
  bases: [
    {
      base: 'central',
      responde: true,
      conductores: 8,
      conectados: 11,
      viajesHora: 42,
      cuentas: null,
      tamanoMb: 312,
      rechazos: 0,
      picos24h: { conductores: 9, viajesHora: 60, cuentas: 1500, tamanoMb: 312, rechazos: 2 },
    },
    {
      base: 'VE-MER',
      responde: false,
      conductores: 0,
      conectados: 0,
      viajesHora: 0,
      cuentas: null,
      tamanoMb: 0,
      rechazos: 0,
      picos24h: { conductores: 0, viajesHora: 0, cuentas: 0, tamanoMb: 0, rechazos: 0 },
    },
  ],
};

function con(puede: boolean, hijo: React.ReactNode) {
  return (
    <PermisosContexto.Provider
      value={{
        acceso: null,
        cargando: false,
        puedeVer: (p) => puede || p !== 'config.editar',
        recargar: () => undefined,
      }}
    >
      {hijo}
    </PermisosContexto.Provider>
  );
}

describe('C-MEDIDOR-BASES: la capacidad de las bases en el Resumen', () => {
  it('cada cifra con su tope, su porcentaje y su estado en palabras', async () => {
    vi.stubGlobal('fetch', async () => json(MEDICION));
    render(con(true, <CapacidadBases idioma="es" base="/panel/x" />));
    const conductores = await screen.findByTestId('medidor-central-conductores');
    expect(conductores.textContent).toContain('8');
    expect(conductores.textContent).toContain('de 10');
    expect(conductores.textContent).toContain('Cerca del tope');
    expect(conductores.textContent).toContain('80 %');
    expect(within(conductores).getByRole('meter').getAttribute('aria-valuenow')).toBe('80');
    // Sin tope: se cuenta y no se avisa; las cuentas, una vez por hora.
    expect(screen.getByTestId('medidor-central-viajes').textContent).toContain(
      'Sin tope: se cuenta y no avisa',
    );
    expect(screen.getByTestId('medidor-central-cuentas').textContent).toContain(
      'Se cuentan una vez por hora',
    );
    const tamano = screen.getByTestId('medidor-central-tamano');
    expect(tamano.textContent).toContain('312 MB');
    expect(tamano.textContent).toContain('de 7 GB');
    expect(tamano.textContent).toContain('Bien');
    expect(screen.getByTestId('medidor-estado').textContent).toContain(
      'el equipo ya recibió el aviso',
    );
    expect(screen.getByTestId('medidor-base-VE-MER').textContent).toContain('Mérida');
    expect(screen.getByTestId('medidor-base-VE-MER').textContent).toContain('no respondió');
    expect(screen.getByRole('link', { name: 'Cambiar los topes' }).getAttribute('href')).toBe(
      '/panel/x/configuration#topes-medidor',
    );
  });

  it('si no se puede medir lo dice, sin culpar a nadie', async () => {
    vi.stubGlobal('fetch', async () => json({ error: '' }, 503));
    render(con(true, <CapacidadBases idioma="es" base="/panel/x" />));
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo medir ahora');
  });
});

describe('C-MEDIDOR-BASES: los topes del medidor en Configuración', () => {
  function montar(puede = true) {
    const puts: unknown[] = [];
    vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        const cuerpo = JSON.parse(String(init.body)) as unknown;
        puts.push(cuerpo);
        return json({ topes: cuerpo, actualizadoEn: '2026-12-16 12:05:00' });
      }
      return json({
        topes: { conductores: null, viajesHora: null, cuentas: null, tamanoGb: 7 },
        actualizadoEn: null,
        avisoDesde: 0.7,
      });
    });
    render(con(puede, <TopesMedidor idioma="es" />));
    return puts;
  }

  it('carga los topes, valida lo escrito y guarda los vacíos como «sin tope»', async () => {
    const puts = montar();
    const tamano = (await screen.findByLabelText(
      'Tamaño de la base (GB, hasta 10)',
    )) as HTMLInputElement;
    expect(tamano.value).toBe('7');
    const conductores = screen.getByLabelText('Conductores en línea a la vez');
    await userEvent.type(conductores, '1,5');
    await userEvent.click(screen.getByTestId('topes-guardar'));
    expect((await screen.findByRole('alert')).textContent).toContain('va sin decimales');
    expect(puts).toHaveLength(0);
    await userEvent.clear(conductores);
    await userEvent.type(conductores, '120');
    await userEvent.clear(tamano);
    await userEvent.type(tamano, '12');
    await userEvent.click(screen.getByTestId('topes-guardar'));
    expect((await screen.findByRole('alert')).textContent).toContain('de 0,1 a 10 GB');
    await userEvent.clear(tamano);
    await userEvent.type(tamano, '5,5');
    await userEvent.click(screen.getByTestId('topes-guardar'));
    expect((await screen.findByRole('status')).textContent).toContain('Guardado');
    expect(puts).toEqual([{ conductores: 120, viajesHora: null, cuentas: null, tamanoGb: 5.5 }]);
    expect(screen.getByText(/Último cambio:/)).toBeTruthy();
  });

  it('sin permiso de configuración, los ve pero no los cambia', async () => {
    const puts = montar(false);
    const tamano = (await screen.findByLabelText(
      'Tamaño de la base (GB, hasta 10)',
    )) as HTMLInputElement;
    expect(tamano.disabled).toBe(true);
    expect((screen.getByTestId('topes-guardar') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Solo lo cambia quien tiene permiso de configuración.')).toBeTruthy();
    expect(puts).toHaveLength(0);
  });
});

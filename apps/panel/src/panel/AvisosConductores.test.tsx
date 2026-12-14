import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

/**
 * C-AVISOS-GENERALES (13 dic 2026) — todos los países. «Avisos a conductores»: los borradores del
 * tren dicen de dónde salieron, nada sale sin confirmar y, con muchos conductores, el botón no se
 * enciende hasta escribir el número exacto (con o sin separador de miles).
 */
const llamadas: { metodo: string; ruta: string; cuerpo?: unknown }[] = [];
const LISTA = {
  avisos: [
    {
      id: 'a1',
      estado: 'borrador',
      origen: 'tren',
      desde: 'Cambiar la foto de perfil (10 dic 2026)',
      tituloEs: 'Ya puedes cambiar tu foto de perfil',
      cuerpoEs: 'Entra a «Cuenta».',
      tituloEn: 'You can now change your profile photo',
      cuerpoEn: 'Go to “Account.”',
      imagen: '',
      boton: 'foto',
      urgente: false,
      pais: '',
      zonaId: '',
      versionOp: '',
      version: '',
      programadoLocal: null,
      zonaHoraria: '',
      creadoEn: '2026-12-13 10:00:00',
      enviadoEn: null,
      cifras: null,
    },
  ],
  zonas: [{ id: 'EJ', nombre: 'Ciudad de ejemplo', pais: 'VE', zonaHoraria: 'America/Caracas' }],
  paises: ['VE'],
  soloSuCiudad: false,
};
vi.mock('./api', () => ({
  api: { subirFoto: vi.fn() },
  pedir: vi.fn(async (metodo: string, ruta: string, cuerpo?: unknown) => {
    llamadas.push({ metodo, ruta, cuerpo });
    if (ruta.includes('/alcance')) return { conductores: 1240, conCelular: 1172, celulares: 1300 };
    if (metodo === 'POST' && ruta.endsWith('/enviar'))
      return { estado: 'enviando', conductores: 1240 };
    return LISTA;
  }),
}));
const { AvisosConductores } = await import('./AvisosConductores');

afterEach(() => {
  cleanup();
  llamadas.length = 0;
});

describe('C-AVISOS-GENERALES · panel', () => {
  it('el borrador del tren dice de dónde salió y nada sale sin escribir el número', async () => {
    render(<AvisosConductores idioma="es" />);
    const borrador = await screen.findByTestId('avc-borrador');
    expect(borrador.textContent).toContain('Novedad del tren · Cambiar la foto de perfil');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar…' }));
    const dialogo = await screen.findByTestId('avc-dialogo');
    await waitFor(() => expect(dialogo.textContent).toContain('escribe el número 1,240'));
    const si = screen.getByRole('button', { name: 'Sí, enviarlo' }) as HTMLButtonElement;
    expect(si.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Número de conductores'), { target: { value: '124' } });
    expect(si.disabled).toBe(true);
    expect(llamadas.some((l) => l.ruta.endsWith('/enviar'))).toBe(false);
    fireEvent.change(screen.getByLabelText('Número de conductores'), {
      target: { value: '1,240' },
    });
    expect(si.disabled).toBe(false);
    fireEvent.click(si);
    await waitFor(() => expect(llamadas.some((l) => l.ruta.endsWith('/a1/enviar'))).toBe(true));
    const envio = llamadas.find((l) => l.ruta.endsWith('/a1/enviar'));
    expect(envio?.cuerpo).toEqual({ confirmados: 1240 });
  });

  it('en inglés, la ventana muestra el título en inglés', async () => {
    render(<AvisosConductores idioma="en" />);
    await screen.findByTestId('avc-borrador');
    fireEvent.click(screen.getByRole('button', { name: 'Send…' }));
    const dialogo = await screen.findByTestId('avc-dialogo');
    expect(dialogo.textContent).toContain('You can now change your profile photo');
    expect(dialogo.textContent).not.toContain('Ya puedes cambiar');
  });
});

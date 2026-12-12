import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConductorFundador } from './ConductorFundador';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (12 dic 2026, Richard: «que quede abierto como conductores fundadores por
 * defecto todos… nosotros desconectamos a la persona que no quiera») — Venezuela (sirve a cualquier
 * zona). En el panel se ve cuántos participan (todos por defecto), los premios Bronce de 100 y los
 * sacados; el equipo saca a un conductor con motivo y la fila dice quién y cuándo.
 */
const zona = {
  zonaId: 'VE-BOL-GUAYANA',
  zonaNombre: 'Ciudad Guayana',
  activa: true,
  encendidaEn: '2026-12-13 04:00:00',
  venceEn: '2027-01-12 04:00:00',
  terminadaEn: null,
  topeConductores: 100,
  participantes: 2,
  premiados: 0,
  premiosCompletos: false,
  sacados: 0,
  bronce: 0,
  carrerasMax: 20,
  montoMax: 200,
  topeDiario: 6,
  radioKm: 9,
  usadas: 0,
  enCurso: 0,
  invitado: 0,
  vivas: 0,
  dormidas: 0,
};
const conductor = (id: string, nombre: string, extra: Record<string, unknown> = {}) => ({
  conductorId: id,
  nombre,
  telefono: null,
  zonaId: 'VE-BOL-GUAYANA',
  apuntadoEn: null,
  puntos: 0,
  carreras: 0,
  hechas: 0,
  nivel: 'ninguno',
  sinCobroHasta: null,
  nombrado: false,
  participa: true,
  sacadoEn: null,
  sacadoMotivo: null,
  sacadoPor: null,
  ...extra,
});

function servidor() {
  const posts: { url: string; cuerpo: unknown }[] = [];
  const antes = {
    zonas: [zona],
    conductores: [conductor('c1', 'Conductor Uno'), conductor('c2', 'Conductor Dos')],
  };
  const despues = {
    zonas: [{ ...zona, participantes: 1, sacados: 1 }],
    conductores: [
      conductor('c1', 'Conductor Uno', {
        participa: false,
        sacadoEn: '2026-12-13 15:00:00',
        sacadoPor: 'Soporte Divoox',
        sacadoMotivo: 'Lo pidió por su Gerente de Zona',
      }),
      conductor('c2', 'Conductor Dos'),
    ],
  };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      const cuerpo = JSON.parse(String(init.body)) as { motivo: string };
      posts.push({ url: String(url), cuerpo });
      if (cuerpo.motivo.length < 5)
        return new Response(JSON.stringify({ error: 'Escribe el motivo.' }), { status: 422 });
      return new Response(JSON.stringify(despues), { status: 200 });
    }
    if (String(url).includes('/admin/zonas')) return new Response(JSON.stringify({ zonas: [] }));
    return new Response(JSON.stringify({ ...antes, dueno: false }), { status: 200 });
  });
  return posts;
}

afterEach(() => vi.unstubAllGlobals());

describe('C-PROMO-CONDUCTOR-FUNDADOR en el panel: todos participan y la salida es del equipo', () => {
  it('muestra cuántos participan, los premios Bronce de 100 y los sacados (no «cupos»)', async () => {
    servidor();
    render(<ConductorFundador idioma="es" />);
    const linea = await screen.findByTestId('fundador-cupo');
    expect(linea.textContent).toBe(
      '2 conductores participan · 0 de 100 premios Bronce entregados · 0 en Bronce en total · 0 sacados',
    );
    expect(screen.getByTestId('conductor-fundador').textContent).not.toMatch(/cupos|Apuntado/);
  });

  it('el equipo (aunque no sea el dueño) saca a un conductor con motivo y la fila dice quién y cuándo', async () => {
    const posts = servidor();
    render(<ConductorFundador idioma="es" />);
    await userEvent.click(await screen.findByTestId('fundador-sacar-c1'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Escribe el motivo.');
    await userEvent.type(
      screen.getByTestId('fundador-motivo-salida'),
      'Lo pidió por su Gerente de Zona',
    );
    await userEvent.click(screen.getByTestId('fundador-sacar-c1'));
    expect(await screen.findByRole('status')).toHaveTextContent('Conductor Uno ya no participa');
    expect(posts.at(-1)).toEqual({
      url: '/datos/admin/fundador/conductores/c1/sacar',
      cuerpo: { motivo: 'Lo pidió por su Gerente de Zona' },
    });
    expect(screen.getByTestId('fundador-participa-c1').textContent).toBe(
      'NoSacado el 2026-12-13 15:00:00 (UTC) por Soporte Divoox: Lo pidió por su Gerente de Zona',
    );
    expect(screen.getByTestId('fundador-incluir-c1')).toHaveTextContent('Volver a incluir');
  });
});

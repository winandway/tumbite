// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SesionArmazon } from './armazon/Armazon';
import { SuperViajes } from './SuperViajes';

/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026, orden de Gerencia) — todos los países. En «Viajes ·
 * Emergencias y tarifas» se ve la emergencia que tocó un conductor, se atiende con la misma tarjeta y,
 * si quedó sin cerrar de antes, sale aparte con su fecha y sin parecer que pasa ahora.
 */
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const SESION = {
  usuario: { id: 'emp-1', nombre: 'Equipo', correo: 'e@ejemplo.com', rol: 'admin' },
  idioma: 'es',
  cambiar: () => {},
  salir: () => {},
} as never;

const emergencia = (extra: Record<string, unknown> = {}) => ({
  id: 'inc-1',
  repartidor_id: 'cond-1',
  rol: 'repartidor',
  nombre: 'Conductor De Ejemplo',
  codigo: 'DVX-0001',
  conductor_nombre: 'Conductor De Ejemplo',
  conductor_telefono: '+1 555 0100',
  zona: 'Novi',
  creado_en: '2026-12-26 18:00:00',
  toques: 2,
  anterior: 0,
  ...extra,
});

function pintar(emergencias: unknown[], cerradas: unknown[] = []) {
  const llamadas: { url: string; metodo: string; cuerpo?: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    llamadas.push({
      url: u,
      metodo: init?.method ?? 'GET',
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (u.includes('/chat')) return new Response(JSON.stringify({ mensajes: [] }));
    if (u.includes('cerradas=1')) return new Response(JSON.stringify({ cerradas }));
    if (u.endsWith('/datos/admin/seguridad/emergencias'))
      return new Response(JSON.stringify({ emergencias }));
    if (u.includes('/datos/admin/viajes/ajustes'))
      return new Response(JSON.stringify({ ajustes: [] }));
    if (u.includes('/datos/admin/viajes?'))
      return new Response(JSON.stringify({ emergencias: [], viajes: [], tarifas: [] }));
    return new Response(JSON.stringify({}));
  });
  render(
    <SesionArmazon.Provider value={SESION}>
      <SuperViajes base="/panel/super" idioma="es" />
    </SesionArmazon.Provider>,
  );
  return llamadas;
}

describe('C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: la pantalla del equipo', () => {
  it('la que está pasando sale en rojo, con sus toques, y se cierra con las opciones de siempre', async () => {
    const llamadas = pintar([emergencia()]);
    const tarjeta = within(await screen.findByTestId('caso-panico-inc-1'));
    expect(tarjeta.getByRole('alert').textContent).toBe('LLAMAR YA · Tocó el botón de emergencia');
    expect(tarjeta.getByText('Tocó 2 veces')).toBeTruthy();
    expect(
      tarjeta
        .getByText(/Llamar al conductor/)
        .closest('a')
        ?.getAttribute('href'),
    ).toBe('tel:+15550100');
    expect(screen.queryByText('No hay emergencias abiertas.')).toBeNull();
    // No tiene sentido preguntarle por «el conductor».
    expect(tarjeta.queryByText('¿El conductor sigue contigo?')).toBeNull();
    fireEvent.click(tarjeta.getByRole('button', { name: 'Se avisó a la policía' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')).toMatchObject({
        url: expect.stringContaining(
          '/datos/admin/seguridad/conductores/cond-1/emergencias/inc-1/atender',
        ),
        cuerpo: { cierre: 'policia' },
      }),
    );
  });

  it('sin nada en curso: ámbar, lo dice con su hora, y «Hablamos: fue sin querer» la cierra en un toque', async () => {
    const llamadas = pintar([emergencia({ en_curso: 0, abrio_llamada: 1, pais: 'US' })]);
    const caja = await screen.findByTestId('caso-panico-inc-1');
    const tarjeta = within(caja);
    expect(caja.className).toContain('caso-panico-ambar');
    expect(tarjeta.queryByRole('alert')).toBeNull();
    expect(caja.textContent).toContain('sin viaje en curso, puede ser un toque sin querer');
    expect(caja.textContent).toContain('La app abrió la llamada al 911.');
    expect(caja.querySelector('time')?.getAttribute('datetime')).toBe('2026-12-26 18:00:00');
    // Nadie se lo preguntó en la app: no se ofrece como si lo hubiera contestado.
    expect(tarjeta.queryByRole('button', { name: /lo contestó en la app/ })).toBeNull();
    fireEvent.click(tarjeta.getByRole('button', { name: 'Hablamos: fue sin querer' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({
        cierre: 'sin_querer_hablado',
      }),
    );
  });

  it('una de antes va aparte, con su fecha, sin rojo ni «LLAMAR YA»', async () => {
    pintar([
      emergencia({ id: 'inc-vieja', creado_en: '2026-10-30 14:00:00', anterior: 1, plegada: 1 }),
    ]);
    const aparte = within(await screen.findByTestId('emergencias-anteriores'));
    expect(aparte.getByText('Anteriores sin cerrar (1)')).toBeTruthy();
    const tarjeta = aparte.getByTestId('caso-panico-inc-vieja');
    expect(tarjeta.className).not.toContain('caso-panico-rojo');
    expect(tarjeta.textContent).not.toContain('LLAMAR YA');
    expect(tarjeta.textContent).toContain('no está pasando ahora');
    expect(tarjeta.querySelector('time')?.getAttribute('datetime')).toBe('2026-10-30 14:00:00');
    expect(within(tarjeta).queryByRole('alert')).toBeNull();
    // Ninguna está pasando ahora: la pantalla lo dice.
    expect(screen.getByText('No hay emergencias abiertas.')).toBeTruthy();
  });

  it('una de antes pero de hoy queda arriba, a la vista y en ámbar, debajo de la que está pasando', async () => {
    pintar([
      emergencia({ id: 'inc-hoy', anterior: 1, plegada: 0 }),
      emergencia({ id: 'inc-viva' }),
      emergencia({ id: 'inc-vieja', anterior: 1, plegada: 1 }),
    ]);
    const hoy = await screen.findByTestId('caso-panico-inc-hoy');
    expect(hoy.className).toContain('caso-panico-ambar');
    expect(hoy.textContent).toContain('Quedó sin cerrar: confirma cómo está');
    expect(hoy.closest('details')).toBeNull();
    const orden = screen
      .getAllByTestId(/^caso-panico-inc-/)
      .map((x) => x.getAttribute('data-testid'));
    expect(orden).toEqual(['caso-panico-inc-viva', 'caso-panico-inc-hoy', 'caso-panico-inc-vieja']);
    expect(screen.queryByText('No hay emergencias abiertas.')).toBeNull();
  });

  it('las cerradas dicen quién la atendió y cómo terminó; se leen solo al pedirlas', async () => {
    const llamadas = pintar(
      [],
      [
        {
          id: 'inc-2',
          nombre: 'Conductor De Ejemplo',
          codigo: null,
          zona: 'Novi',
          creado_en: '2026-12-25 18:00:00',
          atendida_en: '2026-12-25 18:04:00',
          atendida_por_nombre: 'Soporte Divoox',
          cierre: 'policia',
          nota: 'Llegó la patrulla',
        },
      ],
    );
    const boton = await screen.findByRole('button', {
      name: 'Ver las emergencias de conductores ya cerradas',
    });
    expect(llamadas.some((l) => l.url.includes('cerradas=1'))).toBe(false);
    fireEvent.click(boton);
    const renglon = await screen.findByText(/Soporte Divoox/);
    expect(renglon.textContent).toContain('Se avisó a la policía');
    expect(renglon.textContent).toContain('Llegó la patrulla');
  });

  it('sin ninguna, no dibuja la sección', async () => {
    pintar([]);
    expect(await screen.findByText('No hay emergencias abiertas.')).toBeTruthy();
    expect(screen.queryByTestId('emergencias-conductores')).toBeNull();
  });
});

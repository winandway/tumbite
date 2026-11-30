import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RobotIdentidad } from './RobotIdentidad';
import { SuperEmbudo } from './SuperEmbudo';

/**
 * C-ROBOT-IDENTIDAD y C-EMBUDO-TIEMPOS en el panel (30 nov 2026, roadmap 0.5): el interruptor, el tope y
 * la muestra del día del robot; y cuántos empiezan, terminan y cuánto tardan en el embudo.
 */
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status });

afterEach(() => vi.unstubAllGlobals());

describe('C-ROBOT-IDENTIDAD · Configuración', () => {
  it('enciende el robot con su tope y muestra la muestra del día con enlace a cada ficha', async () => {
    const puestos: unknown[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (String(url) === '/datos/admin/robot-identidad' && init?.method === 'PUT') {
        puestos.push(JSON.parse(String(init.body)));
        return json({ config: { activo: true, topeHora: 30, muestraDia: 5 }, aprobadas: 2 });
      }
      if (String(url) === '/datos/admin/robot-identidad')
        return json({
          config: { activo: puestos.length > 0, topeHora: 20, muestraDia: 5 },
          aprobadas24h: puestos.length ? 2 : 0,
          aprobadasUltimaHora: puestos.length ? 2 : 0,
          muestra: puestos.length
            ? [
                {
                  id: 'u1',
                  nombre: 'Persona Uno',
                  aprobada: '2026-11-30 10:00:00',
                  ciudad: 'Ciudad Norte',
                },
              ]
            : [],
        });
      return json({});
    });
    render(<RobotIdentidad base="/panel/control-x" idioma="es" />);
    expect(
      await screen.findByText('Todavía no aprobó a nadie en las últimas 24 horas.'),
    ).toBeTruthy();
    await userEvent.click(screen.getByTestId('robot-encendido'));
    await userEvent.clear(screen.getByTestId('robot-tope'));
    await userEvent.type(screen.getByTestId('robot-tope'), '30');
    await userEvent.click(screen.getByTestId('robot-guardar'));
    await waitFor(() => expect(puestos).toEqual([{ activo: true, topeHora: 30, muestraDia: 5 }]));
    expect(await screen.findByText('Guardado. Aprobó 2 que estaban en verde.')).toBeTruthy();
    const enlace = await screen.findByRole('link', { name: 'Ver ficha' });
    expect(enlace.getAttribute('href')).toBe('/panel/control-x/verifications/u1');
  });
});

describe('C-EMBUDO-TIEMPOS · el embudo', () => {
  it('dice cuántos empiezan, cuántos terminan y cuánto tardan', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      const ruta = String(url);
      if (ruta.includes('/datos/admin/preferencias/')) return json({ valor: {}, guardada: false });
      if (ruta.includes('/datos/admin/zonas')) return json({ zonas: [] });
      if (ruta.includes('/datos/admin/embudo'))
        return json({
          app: 'cliente',
          desde: '2026-11-01',
          hasta: '2026-11-30',
          pasos: [
            { paso: 'abrio', personas: 40, seQuedan: 10 },
            { paso: 'cuenta', personas: 30, seQuedan: 10 },
            { paso: 'telefono', personas: 20, seQuedan: null },
          ],
          porPais: [],
          resumen: {
            empiezan: 40,
            terminan: 20,
            pasoFin: 'telefono',
            minutosMediana: 4,
            minutosP90: 90,
          },
        });
      return json({});
    });
    render(<SuperEmbudo idioma="es" />);
    const r = await screen.findByTestId('embudo-resumen');
    expect(r.textContent).toContain('Empiezan40');
    expect(r.textContent).toContain('Terminan20 con el celular confirmado');
    expect(r.textContent).toContain('4 min');
    expect(r.textContent).toContain('2 h');
  });
});

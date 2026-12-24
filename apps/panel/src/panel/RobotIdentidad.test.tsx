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
          zonas: [
            { id: 'VE-UNO', nombre: 'Ciudad Norte', pais: 'VE' },
            { id: 'CO-UNO', nombre: 'Ciudad Sur', pais: 'CO' },
          ],
          ia: 'atrasado',
          pedidas24h: puestos.length ? 3 : 0,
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
    // C-KYC-AUTO: Venezuela nace encendida; se enciende otro país, se apaga una ciudad, se cambia el
    // tope del día y se apaga una de las cosas que hace sola.
    expect((screen.getByTestId('robot-pais-VE') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByTestId('robot-pais-CO') as HTMLInputElement).checked).toBe(false);
    await userEvent.click(screen.getByTestId('robot-pais-CO'));
    await userEvent.selectOptions(screen.getByTestId('robot-zona-VE-UNO'), 'no');
    await userEvent.clear(screen.getByTestId('robot-tope-dia'));
    await userEvent.type(screen.getByTestId('robot-tope-dia'), '60');
    await userEvent.click(screen.getByTestId('robot-recordatorios'));
    // Si la IA falla, se dice aquí: nada se aprueba sin lectura.
    expect(screen.getByTestId('robot-ia').textContent).toContain('Nada se aprueba sin lectura');
    await userEvent.click(screen.getByTestId('robot-guardar'));
    await waitFor(() =>
      expect(puestos).toEqual([
        {
          activo: true,
          topeHora: 30,
          muestraDia: 5,
          topeDia: 60,
          paises: { VE: true, CO: true },
          zonas: { 'VE-UNO': false },
          vehiculo: true,
          pedirFotos: true,
          avisosVencimiento: true,
          recordatorios: false,
          segundaMirada: 'observar',
        },
      ]),
    );
    expect(await screen.findByText('Guardado. Aprobó 2 que estaban claros.')).toBeTruthy();
    const enlace = await screen.findByRole('link', { name: 'Ver ficha' });
    expect(enlace.getAttribute('href')).toBe('/panel/control-x/verifications/u1');
  });
});

describe('C-SEGUNDA-MIRADA · Configuración', () => {
  const cruce = {
    total: 0,
    equipoAprobo: 0,
    equipoRechazo: 0,
    otraFoto: 0,
    aproboSola: 0,
    sinDecidir: 0,
  };
  const poner = (puedeActivar: boolean, miradas = 41) =>
    vi.stubGlobal('fetch', async () =>
      json({
        config: { activo: true, segundaMirada: 'observar' },
        segundaMirada: {
          dias: 30,
          miradas,
          habriaAprobado: {
            ...cruce,
            total: 34,
            equipoAprobo: 31,
            equipoRechazo: 1,
            sinDecidir: 2,
          },
          noHabriaAprobado: { ...cruce, total: 7, equipoAprobo: 6, otraFoto: 1 },
          sinRespuesta: 1,
          costoPorMiradaMicro: 1100,
          rechazadas: [{ id: 'u9', nombre: 'Persona Nueve', mirada: '2026-12-24 10:00:00' }],
          puedeActivar,
        },
      }),
    );

  it('muestra cuántas habría aprobado, qué decidió el equipo, el costo y las que hay que mirar', async () => {
    poner(true);
    render(<RobotIdentidad base="/panel/control-x" idioma="es" />);
    const tabla = await screen.findByTestId('robot-segunda-tabla');
    expect(tabla.textContent).toContain('Habría aprobado34311002');
    expect(tabla.textContent).toContain('La habría dejado al equipo760100');
    expect(screen.getByText('41 miradas · 0.0011 dólares cada una · 1 sin respuesta')).toBeTruthy();
    expect(screen.getByTestId('robot-segunda-rechazadas').textContent).toContain('Persona Nueve');
    const modo = screen.getByTestId('robot-segunda') as HTMLSelectElement;
    expect(modo.value).toBe('observar');
    expect([...modo.options].map((x) => x.disabled)).toEqual([false, false, false]);
  });

  it('quien no es el dueño no puede elegir «Activa» y ve por qué', async () => {
    poner(false, 0);
    render(<RobotIdentidad base="/panel/control-x" idioma="en" />);
    expect(await screen.findByText(/Only the owner of Divoox can make it active\./)).toBeTruthy();
    expect(screen.getByText('It hasn’t taken any second look yet.')).toBeTruthy();
    const modo = screen.getByTestId('robot-segunda') as HTMLSelectElement;
    expect([...modo.options].map((x) => x.disabled)).toEqual([false, false, true]);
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

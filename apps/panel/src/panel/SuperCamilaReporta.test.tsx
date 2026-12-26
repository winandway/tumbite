import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperCamila } from './SuperCamila';

/**
 * C-CAMILA-REPORTA-CON-CASO en el panel (Richard, 26 dic 2026) — todos los países. El equipo ve el
 * mismo número de caso que Camila le dio a la persona, el motivo dicho en palabras, y tiene el
 * interruptor para apagarlo al instante sin compilar.
 */
type Llamada = { metodo: string; ruta: string; cuerpo: unknown };

function servidor(ajustes: Record<string, unknown>) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url);
    const metodo = init?.method ?? 'GET';
    llamadas.push({ metodo, ruta, cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined });
    const json = (d: unknown, status = 200) =>
      new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
    if (ruta.endsWith('/camila/bandeja'))
      return json({
        casos: [
          {
            id: 'a1b2c3d4',
            numero: 'S-A1B2C3',
            persona_id: 'per-1',
            resumen: 'No puede conectarse en Driver.',
            motivo: 'reporte',
            creado_en: '2026-12-26 14:05:00',
            nombre: 'Persona de ejemplo',
            canal_ultimo: 'whatsapp',
            humano_hasta: null,
          },
        ],
        atendiendo: [],
        hoy: { microdolares: 0, llamadas: 0, regalos: 0, topeMicro: 1_000_000 },
      });
    if (ruta.includes('/camila/hilos')) return json({ hilos: [] });
    if (ruta.endsWith('/camila/ajustes') && metodo === 'PUT') return json({ ok: true });
    if (ruta.endsWith('/camila/ajustes'))
      return json({
        ajustes: { ia: true, topeDiarioCentavos: 100, regalosPorDia: 20, ...ajustes },
        limites: { topeMaximoCentavos: 500, regalosPorDiaMaximo: 50 },
        modelos: {},
        iaConectada: true,
      });
    if (ruta.endsWith('/admin/zonas')) return json({ zonas: [] });
    return json({}, 404);
  });
  return llamadas;
}

describe('C-CAMILA-REPORTA-CON-CASO: el panel', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('la bandeja muestra el número del caso y el motivo en palabras, en español y en inglés', async () => {
    servidor({});
    window.history.replaceState(null, '', '/panel/control-x/camila');
    render(<SuperCamila idioma="es" />);
    expect(await screen.findByText('Camila prometió reportarlo al equipo')).toBeTruthy();
    expect(document.body.textContent).toContain('Caso S-A1B2C3');
    expect(document.body.textContent).not.toMatch(/\breporte\b/);
    cleanup();
    render(<SuperCamila idioma="en" />);
    expect(await screen.findByText('Camila promised to report it to the team')).toBeTruthy();
    expect(document.body.textContent).toContain('Case S-A1B2C3');
  });

  it('el interruptor sale encendido, se apaga y se guarda', async () => {
    const llamadas = servidor({ reportaConCaso: true });
    window.history.replaceState(null, '', '/panel/control-x/camila?view=ajustes');
    render(<SuperCamila idioma="es" />);
    const form = await screen.findByTestId('camila-ajustes');
    const casilla = within(form).getByLabelText(
      'Abrir un caso con número cuando Camila promete reportar',
    ) as HTMLInputElement;
    await waitFor(() => expect(casilla.checked).toBe(true));
    await userEvent.click(casilla);
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar los ajustes' }));
    await within(form).findByText('Ajustes guardados.');
    expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toMatchObject({
      reportaConCaso: false,
    });
  });

  it('con un servidor que todavía no trae el ajuste, no sale el interruptor ni se manda', async () => {
    const llamadas = servidor({});
    window.history.replaceState(null, '', '/panel/control-x/camila?view=ajustes');
    render(<SuperCamila idioma="es" />);
    const form = await screen.findByTestId('camila-ajustes');
    await waitFor(() =>
      expect(
        (within(form).getByLabelText('Tope diario de IA (dólares)') as HTMLInputElement).value,
      ).toBe('1'),
    );
    expect(within(form).queryByTestId('camila-reporta-con-caso')).toBeNull();
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar los ajustes' }));
    await within(form).findByText('Ajustes guardados.');
    expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).not.toHaveProperty('reportaConCaso');
  });
});

describe('C-CAMILA-SOPORTE-SIN-PERMISO: quien pidió que no se usen sus datos con IA', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  it.each([
    [
      'es',
      'Quitar la marca de solo personas',
      'Sí, quitar la marca',
      /siempre lo atiende el equipo/,
    ],
    ['en', 'Remove the people-only mark', 'Yes, remove the mark', /the team always answers/],
  ] as const)(
    '%s: lo dice en vez de una hora, y quitar la marca pide confirmarlo',
    async (idioma, quitar, si, dice) => {
      const llamadas = servidor({});
      const antes = globalThis.fetch;
      vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
        const r = await antes(url, init);
        if (!String(url).includes('/camila/hilos/per-1')) return r;
        return new Response(
          JSON.stringify({
            persona: {
              id: 'per-1',
              nombre: 'Persona de ejemplo',
              correo: null,
              canal_ultimo: 'whatsapp',
              usuario_id: null,
              equipoAtendiendo: true,
              soloPersonas: true,
            },
            mensajes: [],
            casos: [],
          }),
          { headers: { 'content-type': 'application/json' } },
        );
      });
      window.history.replaceState(null, '', '/panel/control-x/camila');
      render(<SuperCamila idioma={idioma} />);
      await userEvent.click(await screen.findByText('Persona de ejemplo'));
      const boton = await screen.findByRole('button', { name: quitar });
      expect(document.body.textContent).toMatch(dice);
      await userEvent.click(boton);
      const posts = () => llamadas.filter((l) => l.ruta.endsWith('/devolver'));
      expect(posts()).toHaveLength(0);
      expect(screen.getByRole('alert').textContent).toMatch(
        idioma === 'es'
          ? /se quita en todas las cuentas unidas por ese celular, se cierra el caso/
          : /removed from every account linked by that phone number, the case for their request is closed/,
      );
      await userEvent.click(screen.getByRole('button', { name: si }));
      await waitFor(() => expect(posts()[0]?.cuerpo).toEqual({ quitarMarca: true }));
    },
  );

  it.each([
    ['es', 'Atender solo con personas', 'Sí, solo personas', 'No, dejarlo como está'],
    ['en', 'People only', 'Yes, people only', 'No, leave it as is'],
  ] as const)(
    '%s: el equipo la pone a mano, y antes dice a quién afecta',
    async (idioma, poner, si, no) => {
      const llamadas = servidor({});
      const antes = globalThis.fetch;
      let marcada = false;
      vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
        const r = await antes(url, init);
        if (String(url).endsWith('/solo-personas')) marcada = true;
        if (!String(url).includes('/camila/hilos/per-1')) return r;
        return new Response(
          JSON.stringify({
            persona: {
              id: 'per-1',
              nombre: 'Persona de ejemplo',
              correo: null,
              canal_ultimo: 'whatsapp',
              usuario_id: null,
              equipoAtendiendo: marcada,
              soloPersonas: marcada,
            },
            mensajes: [],
            casos: [],
          }),
          { headers: { 'content-type': 'application/json' } },
        );
      });
      window.history.replaceState(null, '', '/panel/control-x/camila');
      render(<SuperCamila idioma={idioma} />);
      await userEvent.click(await screen.findByText('Persona de ejemplo'));
      const posts = () => llamadas.filter((l) => l.ruta.endsWith('/solo-personas'));
      const boton = () => screen.findByRole('button', { name: poner });
      await userEvent.click(await boton());
      expect(screen.getByRole('alert').textContent).toContain('Persona de ejemplo');
      await userEvent.click(screen.getByRole('button', { name: no }));
      expect(posts()).toHaveLength(0);
      await userEvent.click(await boton());
      await userEvent.click(screen.getByRole('button', { name: si }));
      await waitFor(() => expect(posts()).toHaveLength(1));
      // Ya puesta, el botón de ponerla se va y queda el de quitarla.
      await waitFor(() => expect(screen.queryByRole('button', { name: poner })).toBeNull());
    },
  );

  it.each([
    [
      'es',
      'Quitar el «no» de Persona de ejemplo',
      'Sí, quitar el «no» de Persona de ejemplo',
      'No, dejarlo',
      /en iPhone todavía tiene que dar su permiso/,
    ],
    [
      'en',
      'Remove the “no” from Persona de ejemplo',
      'Yes, remove the “no” from Persona de ejemplo',
      'No, keep it',
      /on iPhone they still have to give permission/,
    ],
  ] as const)(
    'C-CAMILA-ANDROID-SIN-PERMISO %s: quitar el «no» de la app dice a quién afecta y pide confirmarlo',
    async (idioma, quitar, si, no, dice) => {
      const llamadas = servidor({});
      const antes = globalThis.fetch;
      let conNo = true;
      vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
        const r = await antes(url, init);
        if (String(url).endsWith('/quitar-no')) conNo = false;
        if (!String(url).includes('/camila/hilos/per-1')) return r;
        return new Response(
          JSON.stringify({
            persona: {
              id: 'per-1',
              nombre: 'Persona de ejemplo',
              correo: null,
              canal_ultimo: 'app',
              usuario_id: 'u-1',
              equipoAtendiendo: false,
              soloPersonas: false,
              noEnLaApp: conNo,
            },
            mensajes: [],
            casos: [],
          }),
          { headers: { 'content-type': 'application/json' } },
        );
      });
      window.history.replaceState(null, '', '/panel/control-x/camila');
      render(<SuperCamila idioma={idioma} />);
      await userEvent.click(await screen.findByText('Persona de ejemplo'));
      const posts = () => llamadas.filter((l) => l.ruta.endsWith('/quitar-no'));
      await userEvent.click(await screen.findByRole('button', { name: quitar }));
      expect(screen.getByRole('alert').textContent).toMatch(dice);
      await userEvent.click(screen.getByRole('button', { name: no }));
      expect(posts()).toHaveLength(0);
      await userEvent.click(screen.getByRole('button', { name: quitar }));
      await userEvent.click(screen.getByRole('button', { name: si }));
      await waitFor(() => expect(posts()).toHaveLength(1));
      await waitFor(() => expect(screen.queryByRole('button', { name: quitar })).toBeNull());
    },
  );
});

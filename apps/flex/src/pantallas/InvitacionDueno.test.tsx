import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PanelApp } from '../../../panel/src/panel/PanelApp';
import { SuperEmpresasFlex } from '../../../panel/src/panel/SuperEmpresasFlex';

/**
 * C-FLEX-ALTA-POR-EQUIPO en el panel (21 dic 2026, importadora de China) — todos los países. El equipo crea
 * la cuenta de una empresa y el dueño la recibe por su enlace: sin sesión ve qué empresa le
 * entregan y crea su cuenta con el correo ya escrito; con sesión acepta con un botón que dice el
 * nombre de la empresa, sin que la puerta del celular lo frene antes.
 */
const TOKEN = 'tok_ABC-123';
const E = '11111111-2222-3333-4444-555555555555';
const invitacion = (extra: Record<string, unknown> = {}) => ({
  invitacion: {
    empresa: 'Importadora Ejemplo',
    correo: 'dueno@ejemplo.com',
    nombre: 'Ana Ejemplo',
    motivo: 'alta',
    idioma: 'es',
    estado: 'pendiente',
    cuentaExiste: false,
    correoCoincide: null,
    ...extra,
  },
});

type Ll = { url: string; metodo: string; cuerpo: unknown };
function servidor(rutas: Record<string, (metodo: string) => Response>) {
  const llamadas: Ll[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const cuerpo = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body;
    llamadas.push({ url, metodo, cuerpo });
    const ruta = url.split('?')[0]!;
    for (const [fin, f] of Object.entries(rutas)) if (ruta.endsWith(fin)) return f(metodo);
    return new Response('{}', { status: 404 });
  });
  return llamadas;
}
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s });

describe('C-FLEX-ALTA-POR-EQUIPO · el enlace del dueño', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('tumbite.idioma', 'es');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sin sesión: dice qué empresa le entregan y abre «Crear cuenta» con su correo escrito', async () => {
    servidor({
      '/datos/cuentas/yo': () => json({}, 401),
      [`/invitacion-dueno/${TOKEN}`]: () => json(invitacion()),
      '/datos/publico': () => json({ turnstileSitio: '' }),
    });
    render(<PanelApp ruta={`/panel/business/owner/${TOKEN}`} />);
    expect(
      await screen.findByText(/Divoox creó la cuenta de Importadora Ejemplo en Divoox Flex/),
    ).toBeInTheDocument();
    expect(screen.getByText('La invitación es para dueno@ejemplo.com.')).toBeInTheDocument();
    const correo = await screen.findByDisplayValue('dueno@ejemplo.com');
    expect(correo).toBeInTheDocument();
    // Arranca en crear cuenta: está la casilla de la clave nueva y el botón para volver a «Entrar».
    expect(screen.getByRole('button', { name: /Ya tienes cuenta/ })).toBeInTheDocument();
  });

  it('con sesión: «Aceptar la propiedad de …» sin pasar antes por la puerta del celular', async () => {
    const ll = servidor({
      '/datos/cuentas/yo': () =>
        json({
          usuario: {
            id: 'u1',
            nombre: 'Ana Ejemplo',
            correo: 'dueno@ejemplo.com',
            rol: 'cliente',
            idioma: 'es',
          },
        }),
      '/datos/mi-franquicia': () => json({ ruta: null }),
      [`/invitacion-dueno/${TOKEN}`]: () =>
        json(invitacion({ cuentaExiste: true, correoCoincide: true })),
      [`/invitacion-dueno/${TOKEN}/aceptar`]: () => json({ ok: true, empresaId: E, rol: 'dueno' }),
    });
    const u = userEvent.setup();
    render(<PanelApp ruta={`/panel/business/owner/${TOKEN}`} />);
    const boton = await screen.findByRole('button', {
      name: 'Aceptar la propiedad de Importadora Ejemplo',
    });
    expect(ll.some((x) => x.url.includes('/datos/cuentas/telefono'))).toBe(false);
    await u.click(boton);
    expect(
      ll.some((x) => x.metodo === 'POST' && x.url.endsWith(`/invitacion-dueno/${TOKEN}/aceptar`)),
    ).toBe(true);
  });

  it('con otra cuenta: lo dice con el correo de la invitación y no ofrece aceptar', async () => {
    servidor({
      '/datos/cuentas/yo': () =>
        json({
          usuario: {
            id: 'u2',
            nombre: 'Otro',
            correo: 'otro@ejemplo.com',
            rol: 'cliente',
            idioma: 'es',
          },
        }),
      '/datos/mi-franquicia': () => json({ ruta: null }),
      [`/invitacion-dueno/${TOKEN}`]: () =>
        json(invitacion({ cuentaExiste: true, correoCoincide: false })),
    });
    render(<PanelApp ruta={`/panel/business/owner/${TOKEN}`} />);
    expect(
      await screen.findByText(/Esta invitación es para dueno@ejemplo.com/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Aceptar la propiedad/ })).toBeNull();
  });
});

describe('C-FLEX-ALTA-POR-EQUIPO · «Empresas Flex» del superadmin', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('cada empresa en su tarjeta con su ciudad y su botón con el nombre; crear manda empresa, centro y dueño', async () => {
    const ll = servidor({
      '/datos/admin/flex/empresas': (m) =>
        m === 'POST'
          ? json({ empresa: { id: E, nombre: 'Importadora Ejemplo' }, correoEnviado: true }, 201)
          : json({
              empresas: [
                {
                  id: E,
                  nombre: 'Importadora Ejemplo',
                  razonSocial: 'Importadora Ejemplo, C.A.',
                  pais: 'VE',
                  estado: 'activa',
                  numeroFiscal: '',
                  creadoEn: '2026-12-21 10:00:00',
                  dueno: null,
                  invitacion: {
                    correo: 'd•••@ejemplo.com',
                    venceEn: '2026-12-28 10:00:00',
                    vencida: false,
                  },
                  centros: 1,
                  ciudad: 'Caracas',
                },
              ],
            }),
    });
    const u = userEvent.setup();
    render(<SuperEmpresasFlex base="/panel/control-x" idioma="es" />);
    const tarjeta = await screen.findByTestId(`empresa-flex-${E}`);
    expect(within(tarjeta).getByText('Caracas')).toBeInTheDocument();
    expect(
      within(tarjeta).getByRole('link', { name: 'Abrir la ficha de Importadora Ejemplo' }),
    ).toBeInTheDocument();
    expect(
      within(tarjeta).getByText(/Invitación de dueño enviada a d•••@ejemplo.com/),
    ).toBeInTheDocument();

    const form = screen.getByTestId('alta-empresa-flex');
    // Sin los datos del dueño no se manda nada.
    await u.click(within(form).getByRole('button', { name: /Crear y mandar la invitación/ }));
    expect(await within(form).findByRole('alert')).toHaveTextContent(/Faltan datos/);
    await u.type(within(form).getByLabelText('Nombre comercial'), 'Importadora Ejemplo');
    await u.type(within(form).getByLabelText('Razón social'), 'Importadora Ejemplo, C.A.');
    await u.selectOptions(within(form).getByLabelText('País donde entrega'), 'VE');
    await u.type(within(form).getByLabelText('Nombre del centro'), 'Centro Caracas');
    await u.type(within(form).getByLabelText('Dirección del centro'), 'Galpón 4, La Yaguara');
    await u.type(within(form).getByLabelText('Ciudad del centro'), 'Caracas');
    // Sin cuenta en Divoox: se invita por correo (C-FLEX-DUENO-CUENTA-EXISTENTE).
    await u.click(within(form).getByLabelText('Invitar por correo'));
    await u.type(within(form).getByLabelText('Nombre del dueño'), 'Ana Ejemplo');
    await u.type(within(form).getByLabelText('Correo del dueño'), 'dueno@ejemplo.com');
    await u.click(
      within(form).getByRole('button', {
        name: 'Crear Importadora Ejemplo y mandar la invitación',
      }),
    );
    await vi.waitFor(() =>
      expect(
        ll.some((x) => x.metodo === 'POST' && x.url.endsWith('/datos/admin/flex/empresas')),
      ).toBe(true),
    );
    const post = ll.find((x) => x.metodo === 'POST')!;
    expect(post.cuerpo).toMatchObject({
      empresa: { nombre: 'Importadora Ejemplo', pais: 'VE', moneda: 'USD' },
      centro: { nombre: 'Centro Caracas', ciudad: 'Caracas', zonaHoraria: 'America/Caracas' },
      dueno: { nombre: 'Ana Ejemplo', correo: 'dueno@ejemplo.com' },
    });
  });
});

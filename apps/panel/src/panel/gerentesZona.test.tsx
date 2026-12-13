import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('qrcode', () => ({
  default: { toDataURL: vi.fn(async () => 'data:image/png;base64,QR') },
}));

import { SuperGerentesZona } from './SuperGerentesZona';
import { HacerGerente } from './HacerGerente';
import { ChuloGerente } from './ChuloGerente';

/**
 * C-GERENTE-ZONA (30 nov 2026, modelo de Richard) — todos los países. «Gerentes de Zona» en el
 * superadmin: UN Gerente por zona, su equipo con código, enlace y QR, sus ganancias y liquidaciones
 * («Marcar pagada»), los porcentajes, y ascender, cambiar de zona o quitar el cargo. El botón «Hacer
 * Gerente de Zona» vive en las fichas de Verificaciones y de Repartidores, y el chulito azul marca al
 * Gerente en todas las listas. Las respuestas del servidor se simulan con la forma exacta del contrato.
 */
const L = (o: Record<string, unknown> = {}) => ({
  moneda: 'USD',
  saldoVendido: 100000,
  comisionEquipo: 20000,
  pctSaldo: 10,
  pctEquipo: 15,
  montoSaldo: 10000,
  montoEquipo: 3000,
  total: 13000,
  ...o,
});
const G = (o: Record<string, unknown> = {}) => ({
  id: 'gz-1',
  usuarioId: 'u1',
  nombre: 'Persona Ejemplo',
  telefono: '+10000000000',
  zona: { id: 'VE-EJ-UNO', nombre: 'Zona Uno' },
  cargo: 'gerente',
  inicioEn: '2026-11-01 10:00:00',
  finEn: null,
  venceEn: '2027-11-01 10:00:00',
  acuerdoAceptadoEn: '2026-11-02 10:00:00',
  equipo: {
    id: 'e1',
    codigo: 'EJEMPLO01',
    enlace: 'https://divoox.com/join/EJEMPLO01',
    registrados: 12,
    aprobados: 8,
    activos: 5,
  },
  caja: { agenteId: 'a1', nombre: 'Punto Ejemplo', fondo: 250000, moneda: 'USD' },
  ganancias: {
    semanaEnCurso: [L()],
    porPagar: [{ moneda: 'USD', total: 13000 }],
    pagado: [{ moneda: 'USD', total: 50000 }],
  },
  ...o,
});
const ZONAS = [
  { id: 'VE-EJ-UNO', nombre: 'Zona Uno', pais: 'VE' },
  { id: 'VE-EJ-DOS', nombre: 'Zona Dos', pais: 'VE' },
  { id: 'VE-EJ-TRES', nombre: 'Ciudad Tres', pais: 'VE' },
];

type Llamada = { metodo: string; ruta: string; cuerpo: unknown };
function servidor(
  respuestas: Record<string, (c: Llamada) => [number, unknown] | undefined>,
): Llamada[] {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url);
    const c = {
      metodo: init?.method ?? 'GET',
      ruta,
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    llamadas.push(c);
    for (const [clave, f] of Object.entries(respuestas)) {
      const [m, r] = clave.split(' ');
      if (m === c.metodo && ruta.endsWith(r ?? '')) {
        const res = f(c);
        if (res) return new Response(JSON.stringify(res[1]), { status: res[0] });
      }
    }
    if (ruta.endsWith('/datos/admin/zonas'))
      return new Response(JSON.stringify({ zonas: ZONAS }), { status: 200 });
    return new Response(JSON.stringify({ error: `sin simular: ${c.metodo} ${ruta}` }), {
      status: 404,
    });
  });
  return llamadas;
}

const LISTA = (gerentes = [G()], anteriores: unknown[] = []) => ({
  porcentajes: { saldo: 10, equipo: 15, extraDirector: 5, meses: 12 },
  gerentes,
  anteriores,
});

/** Elige una ciudad con la pieza única (desplegable «Ciudad» con su lista). */
async function elegirCiudad(nombre: string) {
  const [boton] = await screen.findAllByTestId('selector-ciudad-ciudad');
  await userEvent.click(boton!);
  await userEvent.click(await screen.findByRole('option', { name: nombre }));
}

describe('C-GERENTE-ZONA · la sección «Gerentes de Zona»', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('cada Gerente en su tarjeta: chulito, zona, cargo, equipo, caja y ganancias, sin código', async () => {
    servidor({ 'GET /datos/admin/gerentes-zona': () => [200, LISTA()] });
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    const tarjeta = await screen.findByTestId('gerente-gz-1');
    const t = within(tarjeta);
    expect(t.getByText('Persona Ejemplo')).toBeTruthy();
    expect(t.getByRole('img', { name: 'Gerente de Zona' })).toBeTruthy();
    expect(tarjeta.textContent).toContain('Zona Uno');
    // C-GERENTE-POR-CIUDAD: ni código, ni enlace, ni QR.
    expect(tarjeta.textContent).not.toContain('EJEMPLO01');
    expect(tarjeta.textContent).not.toContain('/join/');
    expect(t.queryByRole('link', { name: 'Descargar el QR' })).toBeNull();
    expect(tarjeta.textContent).toMatch(/Registrados\s*12/);
    expect(tarjeta.textContent).toMatch(/Aprobados\s*8/);
    expect(tarjeta.textContent).toMatch(/Activos\s*5/);
    expect(tarjeta.textContent).toContain('Punto Ejemplo');
    // Semana en curso: el 10 % del saldo y el 15 % del equipo, con su total.
    expect(tarjeta.textContent).toMatch(/130[.,]00/);
    // Nada de «línea» en lo que se ve.
    expect(document.body.textContent).not.toMatch(/línea/i);
  });

  it('C-GERENTE-CON-PANEL: un Gerente sin panel lleva «Sin acceso al panel» con el porqué', async () => {
    servidor({
      'GET /datos/admin/gerentes-zona': () => [
        200,
        LISTA([
          G({ panel: { estado: 'listo' } }),
          G({ id: 'gz-2', usuarioId: 'u2', panel: { estado: 'sin_celular' } }),
        ]),
      ],
    });
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    const sin = await screen.findByTestId('gerente-gz-2');
    expect(within(sin).getByTestId('gerente-sin-panel').textContent).toContain(
      'Sin acceso al panel',
    );
    expect(within(sin).getByRole('alert').textContent).toMatch(/no tiene celular/);
    expect(
      within(screen.getByTestId('gerente-gz-1')).queryByTestId('gerente-sin-panel'),
    ).toBeNull();
  });

  it('sin acuerdo aceptado lo dice y no deja marcar pagada', async () => {
    servidor({
      'GET /datos/admin/gerentes-zona': () => [200, LISTA([G({ acuerdoAceptadoEn: null })])],
      'GET /datos/admin/gerentes-zona/gz-1/liquidaciones': () => [
        200,
        {
          liquidaciones: [
            {
              ...L(),
              id: 'liq1',
              semana: '2026-11-23',
              estado: 'por_pagar',
              pagadaEn: null,
              referenciaPago: null,
            },
          ],
        },
      ],
    });
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    const tarjeta = await screen.findByTestId('gerente-gz-1');
    expect(tarjeta.textContent).toContain('Falta que acepte su acuerdo');
    await userEvent.click(within(tarjeta).getByRole('button', { name: 'Ver liquidaciones' }));
    const boton = await within(tarjeta).findByRole('button', { name: 'Marcar pagada' });
    expect((boton as HTMLButtonElement).disabled).toBe(true);
  });

  it('«Marcar pagada» pide la referencia y la manda', async () => {
    let estado = 'por_pagar';
    const llamadas = servidor({
      'GET /datos/admin/gerentes-zona': () => [200, LISTA()],
      'GET /datos/admin/gerentes-zona/gz-1/liquidaciones': () => [
        200,
        {
          liquidaciones: [
            {
              ...L(),
              id: 'liq1',
              semana: '2026-11-23',
              estado,
              pagadaEn: estado === 'pagada' ? '2026-11-30 10:00:00' : null,
              referenciaPago: estado === 'pagada' ? 'REF-1' : null,
            },
          ],
        },
      ],
      'POST /datos/admin/gerentes-zona/liquidaciones/liq1/pagada': () => {
        estado = 'pagada';
        return [200, { ok: true }];
      },
    });
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    const tarjeta = await screen.findByTestId('gerente-gz-1');
    await userEvent.click(within(tarjeta).getByRole('button', { name: 'Ver liquidaciones' }));
    const boton = await within(tarjeta).findByRole('button', { name: 'Marcar pagada' });
    expect((boton as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(
      within(tarjeta).getByRole('textbox', { name: 'Referencia del pago' }),
      'REF-1',
    );
    await userEvent.click(boton);
    await waitFor(() =>
      expect(llamadas.find((c) => c.ruta.endsWith('/liq1/pagada'))?.cuerpo).toEqual({
        referencia: 'REF-1',
      }),
    );
    expect(await within(tarjeta).findByText('Pagada')).toBeTruthy();
  });

  it('los porcentajes se editan y se guardan como enteros', async () => {
    const llamadas = servidor({
      'GET /datos/admin/gerentes-zona': () => [200, LISTA()],
      'PUT /datos/admin/gerentes-zona/porcentajes': () => [200, { ok: true }],
    });
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    const saldo = await screen.findByRole('spinbutton', { name: 'Del saldo que vende (%)' });
    await userEvent.clear(saldo);
    await userEvent.type(saldo, '12');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar los porcentajes' }));
    await waitFor(() =>
      expect(llamadas.find((c) => c.ruta.endsWith('/porcentajes'))?.cuerpo).toEqual({
        saldo: 12,
        equipo: 15,
        extraDirector: 5,
      }),
    );
  });

  it('C-GERENTE-OFICIAL: con varios Gerentes en la ciudad, «Hacer oficial de la zona» pide confirmación y llama a la ruta; el oficial lleva su insignia', async () => {
    const llamadas = servidor({
      'GET /datos/admin/gerentes-zona': () => [
        200,
        LISTA([
          G({ variosEnZona: true, oficial: false }),
          G({
            id: 'gz-2',
            usuarioId: 'u2',
            nombre: 'Otra Persona',
            variosEnZona: true,
            oficial: true,
          }),
        ]),
      ],
      'POST /datos/admin/gerentes-zona/gz-1/oficial': () => [200, { movidos: 3 }],
    });
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    const otra = await screen.findByTestId('gerente-gz-2');
    expect(within(otra).getByText('Oficial de la zona')).toBeInTheDocument();
    expect(within(otra).queryByRole('button', { name: 'Hacer oficial de la zona' })).toBeNull();
    const tarjeta = screen.getByTestId('gerente-gz-1');
    await userEvent.click(
      within(tarjeta).getByRole('button', { name: 'Hacer oficial de la zona' }),
    );
    expect(confirmar).toHaveBeenCalled();
    await waitFor(() => expect(llamadas.some((c) => c.ruta.endsWith('/gz-1/oficial'))).toBe(true));
    expect(
      await within(tarjeta).findByText(/3 conductores pasaron a su equipo/),
    ).toBeInTheDocument();
  });

  it('con un solo Gerente en la ciudad no hay botón de oficial', async () => {
    servidor({
      'GET /datos/admin/gerentes-zona': () => [200, LISTA([G({ variosEnZona: false })])],
    });
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    const tarjeta = await screen.findByTestId('gerente-gz-1');
    expect(within(tarjeta).queryByRole('button', { name: 'Hacer oficial de la zona' })).toBeNull();
  });

  it('ascender pide confirmación y llama a la ruta', async () => {
    const llamadas = servidor({
      'GET /datos/admin/gerentes-zona': () => [200, LISTA()],
      'POST /datos/admin/gerentes-zona/gz-1/ascender': () => [200, { ok: true }],
    });
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    const tarjeta = await screen.findByTestId('gerente-gz-1');
    await userEvent.click(
      within(tarjeta).getByRole('button', { name: 'Ascender a Director de Zona' }),
    );
    expect(confirmar).toHaveBeenCalled();
    await waitFor(() => expect(llamadas.some((c) => c.ruta.endsWith('/ascender'))).toBe(true));
  });

  it('C-GERENTE-DEL-ESTADO: «Darle todo su estado» pide confirmación, llama a la ruta y dice qué ciudades sumó; quien ya lo es lleva su insignia', async () => {
    let marcado = false;
    const llamadas = servidor({
      'GET /datos/admin/gerentes-zona': () => [
        200,
        { ...LISTA(), ...(marcado ? { estados: { u1: 'Carabobo' } } : {}) },
      ],
      'POST /datos/admin/gerentes-zona/gz-1/estado': () => {
        marcado = true;
        return [200, { estado: 'Carabobo', sumadas: ['Ciudad Tres', 'Zona Dos'] }];
      },
    });
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    const tarjeta = await screen.findByTestId('gerente-gz-1');
    await userEvent.click(within(tarjeta).getByRole('button', { name: 'Darle todo su estado' }));
    expect(confirmar.mock.calls[0]?.[0]).toMatch(/no se tocan/);
    await waitFor(() => expect(llamadas.some((c) => c.ruta.endsWith('/gz-1/estado'))).toBe(true));
    expect(
      await within(tarjeta).findByText(
        'Listo: ahora dirige todo Carabobo. Le sumamos Ciudad Tres, Zona Dos.',
      ),
    ).toBeInTheDocument();
    expect(await within(tarjeta).findByText('Gerente de todo Carabobo')).toBeInTheDocument();
    expect(within(tarjeta).queryByRole('button', { name: 'Darle todo su estado' })).toBeNull();
  });

  it('quitar el cargo exige el motivo y lo manda', async () => {
    const llamadas = servidor({
      'GET /datos/admin/gerentes-zona': () => [200, LISTA()],
      'POST /datos/admin/gerentes-zona/gz-1/quitar': () => [200, { ok: true }],
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    const tarjeta = await screen.findByTestId('gerente-gz-1');
    await userEvent.click(within(tarjeta).getByRole('button', { name: 'Quitar el cargo' }));
    const confirmar = within(tarjeta).getByRole('button', { name: 'Confirmar: quitar el cargo' });
    expect((confirmar as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(
      within(tarjeta).getByRole('textbox', { name: 'Motivo' }),
      'No atendió la zona',
    );
    await userEvent.click(confirmar);
    await waitFor(() =>
      expect(llamadas.find((c) => c.ruta.endsWith('/quitar'))?.cuerpo).toEqual({
        motivo: 'No atendió la zona',
      }),
    );
  });

  it('cambiar de zona: la zona con Gerente avisa quién está y deja sumarse (C-VARIOS-GERENTES); un 409 se explica', async () => {
    const llamadas = servidor({
      'GET /datos/admin/gerentes-zona': () => [
        200,
        LISTA([
          G(),
          G({
            id: 'gz-2',
            usuarioId: 'u2',
            nombre: 'Otra Persona',
            zona: { id: 'VE-EJ-DOS', nombre: 'Zona Dos' },
          }),
        ]),
      ],
      'POST /datos/admin/gerentes-zona/gz-1/zona': () => [
        409,
        { error: 'zona_ocupada', codigo: 'zona_ocupada' },
      ],
    });
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    const tarjeta = await screen.findByTestId('gerente-gz-1');
    await userEvent.click(within(tarjeta).getByRole('button', { name: 'Cambiar de zona' }));
    await elegirCiudad('Zona Dos');
    expect(tarjeta.textContent).toContain('Esta zona ya tiene Gerente: Otra Persona');
    expect(tarjeta.textContent).toContain('Se suma como otro Gerente de Zona');
    expect(
      (within(tarjeta).getByRole('button', { name: 'Guardar la zona' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    await elegirCiudad('Ciudad Tres');
    await userEvent.click(within(tarjeta).getByRole('button', { name: 'Guardar la zona' }));
    await waitFor(() =>
      expect(llamadas.find((c) => c.ruta.endsWith('/gz-1/zona'))?.cuerpo).toEqual({
        zonaId: 'VE-EJ-TRES',
      }),
    );
    expect(await within(tarjeta).findByText(/Esa zona ya tiene Gerente de Zona/)).toBeTruthy();
  });

  it('C-GERENTE-DOS-ZONAS: «Agregar otra zona» elige la zona y llama a su ruta', async () => {
    const llamadas = servidor({
      'GET /datos/admin/gerentes-zona': () => [200, LISTA([G()])],
      'POST /datos/admin/gerentes-zona/gz-1/zonas': () => [201, { gerente: G({ id: 'gz-9' }) }],
    });
    render(<SuperGerentesZona base="/panel/x" idioma="es" />);
    const tarjeta = await screen.findByTestId('gerente-gz-1');
    await userEvent.click(within(tarjeta).getByRole('button', { name: 'Agregar otra zona' }));
    expect(tarjeta.textContent).toContain('su propio equipo y su propio código');
    await elegirCiudad('Ciudad Tres');
    await userEvent.click(within(tarjeta).getByRole('button', { name: 'Agregar la zona' }));
    await waitFor(() =>
      expect(llamadas.find((c) => c.ruta.endsWith('/gz-1/zonas'))?.cuerpo).toEqual({
        zonaId: 'VE-EJ-TRES',
      }),
    );
    expect(await within(tarjeta).findByText(/ya dirige también esa zona/)).toBeTruthy();
  });

  it('en inglés dice Zone Manager y Zone Director', async () => {
    servidor({
      'GET /datos/admin/gerentes-zona': () => [200, LISTA([G({ cargo: 'director' })])],
    });
    render(<SuperGerentesZona base="/panel/x" idioma="en" />);
    const tarjeta = await screen.findByTestId('gerente-gz-1');
    expect(tarjeta.textContent).toContain('Zone Director');
    expect(within(tarjeta).queryByRole('button', { name: /Promote/ })).toBeNull();
  });
});

describe('C-GERENTE-ZONA · «Hacer Gerente de Zona» desde una ficha', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('pide la zona con buscador y llama al POST con la cuenta y la zona', async () => {
    const llamadas = servidor({
      'GET /datos/admin/gerentes-zona': () => [200, LISTA()],
      'POST /datos/admin/gerentes-zona': () => [201, { gerente: G({ usuarioId: 'u9' }) }],
    });
    render(<HacerGerente usuarioId="u9" esGerente={false} base="/panel/x" idioma="es" />);
    await userEvent.click(screen.getByRole('button', { name: 'Hacer Gerente de Zona' }));
    // C-VARIOS-GERENTES: la zona con Gerente dice quién está y deja nombrar a otro más.
    await elegirCiudad('Zona Uno');
    expect(await screen.findByText(/Esta zona ya tiene Gerente/)).toBeTruthy();
    expect(screen.getByText(/Se suma como otro Gerente de Zona/)).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Nombrar Gerente de Zona' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    await elegirCiudad('Zona Dos');
    await userEvent.click(screen.getByRole('button', { name: 'Nombrar Gerente de Zona' }));
    await waitFor(() =>
      expect(
        llamadas.find((c) => c.metodo === 'POST' && c.ruta.endsWith('/admin/gerentes-zona'))
          ?.cuerpo,
      ).toEqual({ usuarioId: 'u9', zonaId: 'VE-EJ-DOS' }),
    );
    expect(await screen.findByText(/ya es Gerente de Zona de Zona Uno/)).toBeTruthy();
  });

  it('C-GERENTE-CON-PANEL: si al nombrar no pudo nacer su panel, lo dice claro', async () => {
    servidor({
      'GET /datos/admin/gerentes-zona': () => [200, LISTA([])],
      'POST /datos/admin/gerentes-zona': () => [
        201,
        { gerente: G({ usuarioId: 'u9', panel: { estado: 'sin_celular' } }) },
      ],
    });
    render(<HacerGerente usuarioId="u9" esGerente={false} base="/panel/x" idioma="es" />);
    await userEvent.click(screen.getByRole('button', { name: 'Hacer Gerente de Zona' }));
    await elegirCiudad('Zona Dos');
    await userEvent.click(screen.getByRole('button', { name: 'Nombrar Gerente de Zona' }));
    expect((await screen.findByTestId('nombrado-sin-panel')).textContent).toMatch(
      /no puede entrar a su panel: su cuenta no tiene celular/,
    );
    expect(screen.queryByText(/ya entra a su panel/)).toBeNull();
  });

  it('409 zona_ocupada y ya_es_gerente se explican con claridad', async () => {
    let codigo = 'zona_ocupada';
    servidor({
      'GET /datos/admin/gerentes-zona': () => [200, LISTA([])],
      'POST /datos/admin/gerentes-zona': () => [409, { error: codigo, codigo }],
    });
    render(<HacerGerente usuarioId="u9" esGerente={false} base="/panel/x" idioma="es" />);
    await userEvent.click(screen.getByRole('button', { name: 'Hacer Gerente de Zona' }));
    await elegirCiudad('Zona Dos');
    await userEvent.click(screen.getByRole('button', { name: 'Nombrar Gerente de Zona' }));
    expect(await screen.findByText(/Esa zona ya tiene Gerente de Zona/)).toBeTruthy();
    codigo = 'ya_es_gerente';
    await userEvent.click(screen.getByRole('button', { name: 'Nombrar Gerente de Zona' }));
    expect(await screen.findByText(/Esta persona ya tiene un cargo de Gerente/)).toBeTruthy();
  });

  it('si ya es Gerente, la ficha muestra la insignia y «Ver en Gerentes de Zona»', () => {
    render(<HacerGerente usuarioId="u1" esGerente base="/panel/x" idioma="es" />);
    expect(screen.queryByRole('button', { name: 'Hacer Gerente de Zona' })).toBeNull();
    expect(screen.getByRole('img', { name: 'Gerente de Zona' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver en Gerentes de Zona' }).getAttribute('href')).toBe(
      '/panel/x/zone-managers',
    );
  });
});

describe('C-GERENTE-ZONA · el chulito azul, uno solo para todas las listas', () => {
  const AQUI = __dirname;
  const fuente = (a: string) => readFileSync(join(AQUI, a), 'utf8');

  it('dice «Gerente de Zona» a quien lee la pantalla y no pinta nada si no lo es', () => {
    const { container, rerender } = render(<ChuloGerente si={false} idioma="es" />);
    expect(container.innerHTML).toBe('');
    rerender(<ChuloGerente si idioma="en" />);
    expect(screen.getByRole('img', { name: 'Zone Manager' }).getAttribute('title')).toBe(
      'Zone Manager',
    );
  });

  it('está junto al nombre en Repartidores, Clientes, Verificaciones, Saldo y el buscador', () => {
    const casos: [string, number][] = [
      ['SuperFichas.tsx', 4],
      ['SuperKyc.tsx', 1],
      ['SuperKycFicha.tsx', 1],
      ['SuperSaldoConductores.tsx', 1],
      ['BuscadorSuper.tsx', 1],
      ['SuperGerentesZona.tsx', 1],
    ];
    for (const [archivo, n] of casos)
      expect(
        [...fuente(archivo).matchAll(/<ChuloGerente\b/g)].length,
        `${archivo} sin chulito`,
      ).toBeGreaterThanOrEqual(n);
  });

  it('el botón «Hacer Gerente de Zona» está en las dos fichas', () => {
    expect(fuente('SuperKycFicha.tsx')).toMatch(/<HacerGerente\b/);
    expect(fuente('SuperFichas.tsx')).toMatch(/<HacerGerente\b/);
  });

  // C-GERENTE-DESDE-CLIENTE (9 dic 2026, José en Valencia): una cuenta de cliente no tenía cómo
  // nombrarse Gerente; el botón va también en la ficha de cliente.
  it('el botón «Hacer Gerente de Zona» está en la ficha de cliente y en la de repartidor', () => {
    const f = fuente('SuperFichas.tsx');
    const cuerpo = (nombre: string) => {
      const i = f.indexOf(`export function ${nombre}(`);
      const j = f.indexOf('\nexport function ', i + 1);
      return f.slice(i, j < 0 ? undefined : j);
    };
    expect(cuerpo('SuperCliente')).toMatch(/<HacerGerente\b[^>]*usuarioId=\{c\.id\}/);
    expect(cuerpo('SuperRepartidor')).toMatch(/<HacerGerente\b/);
  });
});

describe('C-GERENTE-ZONA · «Equipos de zona» se retira', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('SuperLineas ya no existe y el menú lleva «Gerentes de Zona»', () => {
    expect(existsSync(join(__dirname, 'SuperLineas.tsx'))).toBe(false);
    const menus = readFileSync(join(__dirname, 'armazon', 'menus.ts'), 'utf8');
    expect(menus).toContain("'zone-managers'");
    expect(menus).not.toMatch(/^\s+'lines',$/m);
  });

  it('la dirección vieja /lines lleva a /zone-managers', async () => {
    servidor({ 'GET /datos/admin/gerentes-zona': () => [200, LISTA()] });
    window.history.replaceState(null, '', '/panel/x/lines');
    const { seccionAdmin } = await import('./PanelApp');
    render(<>{seccionAdmin('/lines', '/panel/x', { id: 'a', rol: 'admin' } as never, 'es')}</>);
    await waitFor(() => expect(window.location.pathname).toBe('/panel/x/zone-managers'));
  }, 30_000);
});

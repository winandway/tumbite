import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  COMPONENTES_ESTADO,
  type EstadoPublico,
  type IncidentePublico,
  type NivelEstado,
} from '@tumbite/compartido';
import { Estado, TEXTOS_ESTADO } from './Estado';

/**
 * C-PAGINA-ESTADO: la franja grande cambia de color con el estado (verde, amarillo, rojo, gris), el
 * rojo dice desde cuándo y su contador corre solo; el historial muestra la duración; las barras
 * tienen su día; y los textos de la página no dicen nada interno ni de empresa pequeña.
 */
const dias = (nivel: NivelEstado = 'operativo') =>
  Array.from({ length: 90 }, (_, k) => ({
    fecha: new Date(Date.UTC(2026, 8, 17 + k)).toISOString().slice(0, 10),
    nivel,
    minutos: 0,
    medidos: nivel === 'sin_datos' ? 0 : 1440,
    disponibilidad: nivel === 'sin_datos' ? null : 100,
    degradados: 0,
    caidos: 0,
    incidentes: [] as string[],
  }));

const incidente = (extra: Partial<IncidentePublico> = {}): IncidentePublico => ({
  id: 'i1',
  tipo: 'incidente',
  tituloEs: 'Errores intermitentes en las apps y el panel',
  tituloEn: 'Intermittent errors in the apps and dashboards',
  gravedad: 'mayor',
  estado: 'identificado',
  componentes: ['driver', 'web'],
  inicio: '2026-12-15T21:27:00.000Z',
  fin: null,
  finPrevisto: null,
  actualizaciones: [
    {
      estado: 'identificado',
      textoEs: 'Alta demanda sobre la base de datos tras una actualización.',
      textoEn: 'High demand on the database after an update.',
      en: '2026-12-15T21:40:00.000Z',
    },
  ],
  ...extra,
});

function estado(e: Partial<EstadoPublico>): EstadoPublico {
  return {
    generado: '2026-12-15T21:45:00.000Z',
    general: 'operativo',
    comprobado: '2026-12-15T21:44:30.000Z',
    desde: null,
    componentes: COMPONENTES_ESTADO.map((clave) => ({
      clave,
      nivel: 'operativo',
      dias: dias(),
      disponibilidad: 100,
      medidoDesde: '2026-12-01',
    })),
    activos: [],
    mantenimientos: [],
    historial: [],
    ...e,
  };
}

function servidor(e: EstadoPublico) {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(e), { status: 200 }));
}

const franja = () => document.querySelector('.est-franja');

describe('C-PAGINA-ESTADO · la página pública', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('verde: todos los sistemas funcionan, sin contador', async () => {
    servidor(estado({}));
    render(<Estado idioma="es" />);
    expect(await screen.findByText('Todos los sistemas funcionan')).toBeInTheDocument();
    expect(franja()?.className).toContain('est-operativo');
    expect(screen.queryByText(/Lleva/)).toBeNull();
    expect(screen.getAllByText('Funciona', { selector: '.est-nivel' })).toHaveLength(10);
  });

  it('amarillo: rendimiento degradado', async () => {
    servidor(estado({ general: 'degradado', desde: new Date(Date.now() - 60_000).toISOString() }));
    render(<Estado idioma="en" />);
    expect(await screen.findByText('Degraded performance in some services')).toBeInTheDocument();
    expect(franja()?.className).toContain('est-degradado');
  });

  it('rojo: el título del incidente, la hora de inicio y el contador que corre solo', async () => {
    const desde = new Date(Date.now() - 5 * 60_000).toISOString();
    servidor(estado({ general: 'caida', desde, activos: [incidente({ inicio: desde })] }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<Estado idioma="es" />);
    expect(
      await screen.findAllByText('Errores intermitentes en las apps y el panel'),
    ).not.toHaveLength(0);
    expect(franja()?.className).toContain('est-caida');
    expect(screen.getByText('Incidente en curso')).toBeInTheDocument();
    expect(screen.getByText(/UTC/, { selector: '.est-franja time .est-utc' })).toBeInTheDocument();
    const contador = () => document.querySelector('.est-contador strong')?.textContent ?? '';
    const antes = contador();
    expect(antes).toMatch(/^5 min/);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });
    expect(contador()).toMatch(/^6 min/);
    expect(screen.getByText('Identificado')).toBeInTheDocument();
  });

  it('gris: mantenimiento en curso', async () => {
    servidor(
      estado({
        general: 'mantenimiento',
        desde: new Date().toISOString(),
        activos: [
          incidente({
            tipo: 'mantenimiento',
            estado: 'en_curso',
            tituloEs: 'Actualización de la plataforma',
            tituloEn: 'Platform update',
          }),
        ],
      }),
    );
    render(<Estado idioma="en" />);
    expect(await screen.findAllByText('Platform update')).not.toHaveLength(0);
    expect(franja()?.className).toContain('est-mantenimiento');
  });

  it('el historial muestra el incidente resuelto con su duración', async () => {
    servidor(
      estado({
        historial: [
          incidente({
            estado: 'resuelto',
            fin: '2026-12-15T21:42:00.000Z',
          }),
        ],
      }),
    );
    render(<Estado idioma="es" />);
    expect(
      await screen.findByText('Errores intermitentes en las apps y el panel'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Duración: 15 min/)).toBeInTheDocument();
    expect(screen.getByText('Resuelto')).toBeInTheDocument();
  });

  it('cada barra dice su día; los días sin registro no se pintan de verde', async () => {
    const e = estado({});
    e.componentes[0]!.dias = dias('sin_datos');
    servidor(e);
    render(<Estado idioma="en" />);
    await screen.findByText('All systems operational');
    const barras = document.querySelectorAll('.est-componente:first-child .est-barra');
    expect(barras).toHaveLength(90);
    expect(barras[0]?.className).toContain('est-b-sin_datos');
    expect(barras[0]?.getAttribute('aria-label')).toMatch(/No data/);
  });

  it('C-ESTADO-VENTANITA-DIA: al pasar el mouse sale la ventanita con el día, su % y el detalle', async () => {
    const e = estado({
      historial: [incidente({ id: 'inc-9', estado: 'resuelto', fin: '2026-12-15T21:42:00.000Z' })],
    });
    const d = e.componentes[0]!.dias;
    d[88] = {
      ...d[88]!,
      nivel: 'degradado',
      disponibilidad: 99.12,
      degradados: 30,
      caidos: 4,
      incidentes: ['inc-9'],
    };
    d[10] = { ...d[10]!, nivel: 'sin_datos', disponibilidad: null, medidos: 0 };
    servidor(e);
    render(<Estado idioma="en" />);
    await screen.findByText('All systems operational');
    const barras = document.querySelectorAll<HTMLButtonElement>(
      '.est-componente:first-child .est-barra',
    );
    expect(barras[88]?.className).toContain('est-b-degradado');
    await userEvent.hover(barras[88]!);
    const v = screen.getByRole('tooltip');
    expect(v.querySelector('strong')?.textContent).toBe('99.12 %');
    expect(v.textContent).toMatch(/4 min of outage/);
    expect(v.textContent).toMatch(/30 min with errors or slow responses/);
    const enlace = v.querySelector('a');
    expect(enlace?.getAttribute('href')).toBe('#incidente-inc-9');
    expect(document.getElementById('incidente-inc-9')).not.toBeNull();
    // Un día sin medición: «No data yet», nunca un porcentaje.
    await userEvent.hover(barras[10]!);
    const v2 = screen.getByRole('tooltip');
    expect(v2.textContent).toMatch(/No data yet/);
    expect(v2.textContent).not.toMatch(/%/);
  });

  it('C-ESTADO-VENTANITA-DIA: en el celular se abre al tocar y se cierra con «Cerrar»', async () => {
    servidor(estado({}));
    render(<Estado idioma="es" />);
    await screen.findByText('Todos los sistemas funcionan');
    const barra = document.querySelectorAll<HTMLButtonElement>(
      '.est-componente:first-child .est-barra',
    )[80]!;
    await userEvent.click(barra);
    const v = screen.getByRole('tooltip');
    expect(v.textContent).toMatch(/100 % disponible/);
    expect(v.textContent).toMatch(/Sin fallas medidas/);
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('si no carga, lo dice y deja reintentar (nunca dice que todo funciona)', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 503 }));
    render(<Estado idioma="es" />);
    expect(await screen.findByText(/No pudimos cargar el estado/)).toBeInTheDocument();
    expect(screen.queryByText('Todos los sistemas funcionan')).toBeNull();
  });

  it('los textos públicos no dicen nada interno ni de empresa pequeña', () => {
    const todo = JSON.stringify(TEXTOS_ESTADO);
    expect(todo).not.toMatch(
      /\b(beta|piloto|pilot|startup|pronto|soon|superadmin|cloudflare|yadominios|stripe|d1|sql)\b/i,
    );
  });

  it('C-ESTADO-NACE-ABIERTO: a la vista las tres más nuevas; las demás detrás de «Ver las N anteriores», la más nueva primero', async () => {
    const pasos = ['resuelto', 'vigilando', 'identificado', 'investigando'] as const;
    const actualizaciones = Array.from({ length: 11 }, (_, k) => ({
      estado: pasos[Math.min(k, 3)]!,
      textoEs: `Paso número ${11 - k} del incidente.`,
      textoEn: `Incident step number ${11 - k}.`,
      en: new Date(Date.UTC(2026, 11, 16, 2, 0) - k * 15 * 60_000).toISOString(),
    }));
    const abierto = incidente({ estado: 'vigilando', actualizaciones: actualizaciones.slice(1) });
    servidor(estado({ general: 'caida', desde: abierto.inicio, activos: [abierto] }));
    render(<Estado idioma="es" />);
    for (const n of [10, 9, 8])
      expect(await screen.findByText(`Paso número ${n} del incidente.`)).toBeVisible();
    expect(screen.queryByText('Paso número 7 del incidente.')).toBeNull();
    const ver = screen.getByRole('button', { name: 'Ver las 7 actualizaciones anteriores' });
    expect(ver).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(ver);
    expect(screen.getByText('Paso número 1 del incidente.')).toBeVisible();
    const textos = [
      ...document.querySelectorAll('.est-actualizaciones > li > span:first-of-type'),
    ].map((n) => n.textContent);
    expect(textos[0]).toBe('Paso número 10 del incidente.');
    expect(textos.at(-1)).toBe('Paso número 1 del incidente.');
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar las anteriores' }));
    expect(screen.queryByText('Paso número 1 del incidente.')).toBeNull();
  });

  it('C-ESTADO-NACE-ABIERTO: con tres o menos actualizaciones no hay botón de anteriores', async () => {
    const abierto = incidente();
    servidor(estado({ general: 'caida', desde: abierto.inicio, activos: [abierto] }));
    render(<Estado idioma="en" />);
    expect(await screen.findByText('High demand on the database after an update.')).toBeVisible();
    expect(screen.queryByRole('button', { name: /earlier update/ })).toBeNull();
  });

  it('C-ESTADO-NACE-ABIERTO: un incidente anterior nace abierto y su flecha lo encoge y lo vuelve a abrir', async () => {
    const viejo = incidente({
      estado: 'resuelto',
      fin: new Date(Date.UTC(2026, 11, 15, 5, 0)).toISOString(),
    });
    servidor(estado({ historial: [viejo] }));
    render(<Estado idioma="es" />);
    // Nace abierto: «Afecta a» y la actualización a la vista, sin tocar nada.
    expect(await screen.findByText(/Afecta a:/)).toBeVisible();
    expect(
      screen.getByText('Alta demanda sobre la base de datos tras una actualización.'),
    ).toBeVisible();
    const flecha = screen.getByRole('button', { name: /^Encoger:/ });
    expect(flecha).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(flecha);
    expect(screen.getByText(/Afecta a:/)).not.toBeVisible();
    // Cerrada sigue mostrando la flecha, para que se entienda que se abre.
    const abrir = screen.getByRole('button', { name: /^Abrir:/ });
    expect(abrir).toHaveAttribute('aria-expanded', 'false');
    // Con el teclado: foco y Enter.
    abrir.focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText(/Afecta a:/)).toBeVisible();
    expect(document.querySelector('details')).toBeNull();
  });

  it('C-ESTADO-MEDIDO: sin datos recientes la franja es gris y lo dice; nunca «todo funciona»', async () => {
    const e = estado({ general: 'sin_datos' });
    e.componentes = e.componentes.map((c) => ({ ...c, nivel: 'sin_datos' }));
    servidor(e);
    render(<Estado idioma="es" />);
    expect(await screen.findByText('Estado desconocido: sin datos recientes')).toBeInTheDocument();
    expect(franja()?.className).toContain('est-sin_datos');
    expect(screen.queryByText('Todos los sistemas funcionan')).toBeNull();
    expect(screen.getAllByText('Sin datos').length).toBeGreaterThan(0);
  });

  it('C-ESTADO-MEDIDO: la última comprobación se ve con su hora', async () => {
    servidor(estado({}));
    render(<Estado idioma="en" />);
    expect(await screen.findByText(/Last checked: .* ago/)).toBeInTheDocument();
  });

  it('C-ESTADO-MEDIDO: llega con los datos dentro de la página: se ven sin esperar a la red', () => {
    vi.stubGlobal('fetch', () => new Promise(() => undefined));
    const nodo = document.createElement('script');
    nodo.id = 'estado-inicial';
    nodo.type = 'application/json';
    nodo.textContent = JSON.stringify(estado({}));
    document.body.appendChild(nodo);
    try {
      render(<Estado idioma="es" />);
      // Sin «Cargando…»: el primer dibujo ya trae la franja.
      expect(screen.getByText('Todos los sistemas funcionan')).toBeInTheDocument();
      expect(screen.queryByText(/Cargando/)).toBeNull();
    } finally {
      nodo.remove();
    }
  });

  it('C-ESTADO-DISPONIBILIDAD-MEDIDA: el porcentaje dice desde cuándo se mide', async () => {
    servidor(estado({}));
    render(<Estado idioma="es" />);
    expect(await screen.findAllByText('100 % · medido desde el 1 dic')).toHaveLength(10);
  });

  it('C-ESTADO-DISPONIBILIDAD-MEDIDA: sin 24 horas medidas, «Midiendo desde…» y ningún porcentaje', async () => {
    const e = estado({});
    e.componentes = e.componentes.map((c) => ({
      ...c,
      disponibilidad: null,
      medidoDesde: '2026-12-16',
    }));
    servidor(e);
    render(<Estado idioma="en" />);
    expect(await screen.findAllByText('Measuring since Dec 16')).toHaveLength(10);
    expect(screen.queryByText(/%/)).toBeNull();
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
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
const dias = (nivel: NivelEstado | 'sin_datos' = 'operativo') =>
  Array.from({ length: 90 }, (_, k) => ({
    fecha: new Date(Date.UTC(2026, 8, 17 + k)).toISOString().slice(0, 10),
    nivel,
    minutos: 0,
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
    desde: null,
    componentes: COMPONENTES_ESTADO.map((clave) => ({
      clave,
      nivel: 'operativo',
      dias: dias(),
      disponibilidad: 100,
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
    expect(screen.getAllByText('Funciona')).toHaveLength(6);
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
    expect(screen.getByText(/UTC/, { selector: '.est-franja .est-utc' })).toBeInTheDocument();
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
});

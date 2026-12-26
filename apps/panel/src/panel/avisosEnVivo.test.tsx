import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SesionArmazon } from './armazon/Armazon';
import {
  ControlesAvisos,
  type Marca,
  ProveedorAvisosEnVivo,
  SONDEO_ACTIVO_MS,
  SONDEO_OCULTO_MS,
  SONDEO_QUIETO_MS,
  compararMarca,
  intervaloSondeo,
  textoQuienSubio,
} from './avisosEnVivo';
import { ALARMA_PANEL, SONIDOS, type Entorno, crearSonador, entornoNavegador } from './sonarEvento';
import { SuperKyc } from './SuperKyc';

/**
 * C-VERIFICACIONES-EN-VIVO (23 nov 2026, Richard): la lista de Verificaciones se actualiza sola, suena
 * UNA vez por verificación nueva (nunca al recargar ni por lo ya visto), el silencio se guarda por
 * cuenta en el servidor y el permiso del navegador se pide solo con el botón.
 */
const usuario = {
  id: 'u-equipo',
  nombre: 'Equipo Soporte',
  correo: 'equipo@ejemplo.com',
  rol: 'admin' as const,
  idioma: 'es' as const,
};

function navegadorDeMentira(oculta = false): Entorno & {
  sonidos: string[];
  titulos: string[];
  callados: number;
  terminar: () => void;
} {
  const sonidos: string[] = [];
  const titulos: string[] = [];
  let fin: () => void = () => undefined;
  const nav = {
    sonidos,
    titulos,
    callados: 0,
    terminar: () => fin(),
    sonarUnaVez: (src: string, alTerminar: () => void) => {
      sonidos.push(src);
      fin = alTerminar;
      return () => {
        nav.callados++;
      };
    },
    oculta: () => oculta,
    avisoNavegador: () => undefined,
    parpadearTitulo: (t: string) => {
      titulos.push(t);
      return () => undefined;
    },
  };
  return nav;
}

const marca = (n: number, ultima: string | null): Marca => ({
  pendientes: n,
  ultimaEnviada: ultima,
  firma: `${n}|${ultima}`,
});

/** El servidor de mentira: las marcas en orden (la última se repite) y la preferencia guardada. */
function servidor(marcas: Marca[], pref: Record<string, string> = {}) {
  const guardadas: unknown[] = [];
  let i = 0;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/datos/admin/kyc/marca')) {
      const m = marcas[Math.min(i, marcas.length - 1)];
      i++;
      return new Response(JSON.stringify(m), { status: 200 });
    }
    if (u.includes('/datos/admin/preferencias/avisos')) {
      if (init?.method === 'PUT') guardadas.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ valor: pref, guardada: true }), { status: 200 });
    }
    return new Response('{}', { status: 200 });
  });
  return { guardadas, pedidas: () => i };
}

function montar(entorno: Entorno, hijos: React.ReactNode = null) {
  return render(
    <SesionArmazon.Provider value={{ usuario, idioma: 'es', cambiar: vi.fn(), salir: vi.fn() }}>
      <ProveedorAvisosEnVivo activo idioma="es" entorno={entorno} intervalo={() => 15}>
        {hijos}
      </ProveedorAvisosEnVivo>
    </SesionArmazon.Provider>,
  );
}

describe('C-VERIFICACIONES-EN-VIVO · sonar por evento nuevo', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('la pieza suena UNA vez por evento, nunca por lo que ya estaba, y no suena silenciada', () => {
    const nav = navegadorDeMentira();
    let silencio = false;
    const s = crearSonador(nav, () => silencio);
    s.yaEstaba('verificacion', 'a');
    expect(s.sonar('verificacion', 'a', { titulo: 'x', cuerpo: 'y' })).toBe(false);
    expect(s.sonar('verificacion', 'b', { titulo: 'x', cuerpo: 'y' })).toBe(true);
    expect(s.sonar('verificacion', 'b', { titulo: 'x', cuerpo: 'y' })).toBe(false);
    silencio = true;
    expect(s.sonar('verificacion', 'c', { titulo: 'x', cuerpo: 'y' })).toBe(false);
    expect(nav.sonidos).toEqual([SONIDOS.verificacion]);
  });

  it('el título de la pestaña parpadea mientras suena', () => {
    const nav = navegadorDeMentira(true);
    crearSonador(nav, () => false).sonar('verificacion', 'b', {
      titulo: 'Verificación',
      cuerpo: '',
    });
    expect(nav.titulos).toEqual(['Verificación']);
  });

  it('el sonido es original: lo genera un guion del repositorio, y es una alarma, no un «plin»', () => {
    const raiz = join(__dirname, '..', '..', '..', '..');
    expect(SONIDOS.verificacion).toBe('/sonidos/alarma-panel.wav');
    expect(SONIDOS.soporte).toBe(ALARMA_PANEL);
    expect(SONIDOS.documento).toBe(ALARMA_PANEL);
    const guion = readFileSync(join(raiz, 'scripts/sonidos/generar-alarma-panel.mjs'), 'utf8');
    expect(guion).toContain('alarma-panel.wav');
    const wav = readFileSync(join(raiz, 'apps/panel/public/sonidos/alarma-panel.wav'));
    expect(wav.subarray(0, 4).toString()).toBe('RIFF');
    // Más de un segundo de tonos (el «plin» de antes duraba menos de medio).
    expect(wav.length).toBeGreaterThan(22_050 * 2);
  });

  it('el panel abierto: la primera marca no suena; una verificación nueva suena una vez', async () => {
    const nav = navegadorDeMentira();
    const s = servidor([
      marca(1, '2026-11-23 10:00:00'),
      marca(1, '2026-11-23 10:00:00'),
      marca(2, '2026-11-23 10:05:00'),
      marca(2, '2026-11-23 10:05:00'),
    ]);
    const cambios: unknown[] = [];
    const oir = (e: Event) => cambios.push((e as CustomEvent).detail);
    window.addEventListener('divoox:cambio-verificaciones', oir);
    const r = montar(nav);
    await waitFor(() => expect(s.pedidas()).toBeGreaterThanOrEqual(5));
    expect(nav.sonidos).toEqual([SONIDOS.verificacion]);
    expect(cambios).toEqual([{ nueva: true }]);
    r.unmount();
    // Recargar: la primera marca de la página nueva es la base, no suena otra vez.
    const nav2 = navegadorDeMentira();
    servidor([marca(2, '2026-11-23 10:05:00')]);
    const r2 = montar(nav2);
    await new Promise((ok) => setTimeout(ok, 80));
    expect(nav2.sonidos).toEqual([]);
    r2.unmount();
    window.removeEventListener('divoox:cambio-verificaciones', oir);
  });

  it('silenciado (guardado por cuenta en el servidor) no suena', async () => {
    const nav = navegadorDeMentira();
    const s = servidor(
      [marca(0, null), marca(1, '2026-11-23 10:05:00'), marca(1, '2026-11-23 10:05:00')],
      { sonido: 'no' },
    );
    const r = montar(nav);
    await waitFor(() => expect(s.pedidas()).toBeGreaterThanOrEqual(4));
    expect(nav.sonidos).toEqual([]);
    r.unmount();
  });

  it('el interruptor de sonido guarda el silencio en el servidor, por cuenta', async () => {
    const nav = navegadorDeMentira();
    const s = servidor([marca(0, null)]);
    const r = montar(nav, <ControlesAvisos idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Sonido de avisos' }));
    expect(screen.getByTestId('interruptor-sonido')).toHaveTextContent('Sonido silenciado');
    await waitFor(
      () =>
        expect(s.guardadas).toEqual([{ valor: { sonido: 'no', aparato: 'no', volumen: '100' } }]),
      {
        timeout: 4_000,
      },
    );
    r.unmount();
  });

  it('el sondeo pregunta cada 5 s trabajando, cada 30 s quieto y cada 60 s en segundo plano', () => {
    expect(intervaloSondeo(false, 0)).toBe(SONDEO_ACTIVO_MS);
    expect(intervaloSondeo(false, 11 * 60_000)).toBe(SONDEO_QUIETO_MS);
    expect(intervaloSondeo(true, 0)).toBe(SONDEO_OCULTO_MS);
    expect(compararMarca(null, marca(1, 'x'))).toEqual({ cambio: false, nueva: null });
    // Aprobar una (baja la cuenta) cambia la lista pero no suena.
    expect(compararMarca(marca(2, 'b'), marca(1, 'a'))).toEqual({ cambio: true, nueva: null });
  });

  it('el permiso del navegador nunca se pide al cargar (solo con el botón)', () => {
    const fuente = readFileSync(join(__dirname, 'avisosEnVivo.tsx'), 'utf8');
    const llamadas = [...fuente.matchAll(/activarAvisosWeb\(/g)];
    expect(llamadas).toHaveLength(1);
    expect(fuente.indexOf('activarAvisosWeb(api')).toBeGreaterThan(fuente.indexOf('cambiarFuera:'));
    expect(fuente).not.toMatch(/requestPermission/);
  });
});

describe('C-ALARMA-INSISTENTE · el aviso insiste hasta «Visto»', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());
  const conEventos = (
    firma: string,
    eventos: { verificacion?: string | null; documento?: string | null; soporte?: string | null },
  ): Marca => ({ pendientes: 0, ultimaEnviada: eventos.verificacion ?? null, firma, eventos });

  it('la pieza: suena una vez y para; el aviso sigue hasta «Visto»; un evento nuevo vuelve a empezar', () => {
    const nav = navegadorDeMentira();
    const estados: unknown[] = [];
    const s = crearSonador(
      nav,
      () => false,
      (e) => estados.push(e),
    );
    expect(s.sonar('soporte', '1', { titulo: 'Mensaje', cuerpo: '' })).toBe(true);
    // C-TIMBRE-UNA-VEZ (6 dic): el sonido suena una vez; la franja sigue hasta «Visto».
    expect(nav.sonidos).toEqual([ALARMA_PANEL]);
    expect(s.sonando()).toBe(true);
    s.visto();
    expect(s.sonando()).toBe(false);
    expect(nav.callados).toBe(1);
    // Al terminar calla el sonido, pero el aviso (franja y título) sigue hasta «Visto».
    s.sonar('documento', '2', { titulo: 'Documento', cuerpo: '' });
    nav.terminar();
    expect(s.sonando()).toBe(true);
    expect(estados.at(-1)).toMatchObject({ nombre: 'documento' });
    s.visto();
    expect(s.sonando()).toBe(false);
    expect(estados.at(-1)).toBeNull();
  });

  it('suena por un mensaje a soporte y por un documento, no solo por una verificación', async () => {
    const nav = navegadorDeMentira();
    const s = servidor([
      conEventos('a', { soporte: '2026-12-01 01:00:00', documento: null }),
      conEventos('b', { soporte: '2026-12-01 01:07:17', documento: null }),
      conEventos('b', { soporte: '2026-12-01 01:07:17', documento: null }),
      conEventos('c', { soporte: '2026-12-01 01:07:17', documento: '2026-12-01 02:00:00' }),
      conEventos('c', { soporte: '2026-12-01 01:07:17', documento: '2026-12-01 02:00:00' }),
    ]);
    const r = montar(nav);
    await waitFor(() => expect(s.pedidas()).toBeGreaterThanOrEqual(5));
    expect(nav.sonidos).toEqual([ALARMA_PANEL, ALARMA_PANEL]);
    expect(nav.titulos).toEqual(['Mensaje nuevo en soporte', 'Documento nuevo para revisar']);
    r.unmount();
  });

  it('C-COMERCIOS-REVISOR y C-PENDIENTE-UNA-FUENTE: suena cuando un comercio espera aprobación', async () => {
    const nav = navegadorDeMentira();
    const s = servidor([
      { ...conEventos('a', {}), eventos: { comercio: null } },
      { ...conEventos('b', {}), eventos: { comercio: '2026-12-02 10:00:00' } },
      { ...conEventos('b', {}), eventos: { comercio: '2026-12-02 10:00:00' } },
    ]);
    const r = montar(nav);
    await waitFor(() => expect(s.pedidas()).toBeGreaterThanOrEqual(3));
    expect(nav.sonidos).toEqual([ALARMA_PANEL]);
    expect(nav.titulos).toEqual(['Un comercio espera tu aprobación']);
    r.unmount();
  });

  it('la franja con «Visto» aparece mientras suena; tocar la pantalla o «Visto» la calla', async () => {
    const nav = navegadorDeMentira();
    servidor([
      conEventos('a', { soporte: null }),
      conEventos('b', { soporte: '2026-12-01 01:07:17' }),
    ]);
    const r = montar(nav);
    const franja = await screen.findByTestId('alarma-insistente');
    expect(franja).toHaveTextContent('Mensaje nuevo en soporte');
    await userEvent.click(screen.getByTestId('alarma-visto'));
    await waitFor(() => expect(screen.queryByTestId('alarma-insistente')).toBeNull());
    expect(nav.callados).toBeGreaterThanOrEqual(1);
    r.unmount();
  });

  it('C-KYC-UN-SOLO-LUGAR: la franja dice quién fue y qué subió, y «Revisar» abre su ficha en ese documento', async () => {
    const nav = navegadorDeMentira();
    const ultimo = {
      id: 'conductor-1',
      nombre: 'Persona Uno',
      que: 'licencia_conducir',
      en: '2026-12-06 10:00:00',
      doc: 'licencia_conducir',
    };
    servidor([
      conEventos('a', { documento: null }),
      { ...conEventos('b', { documento: '2026-12-06 10:00:00' }), ultimo },
    ]);
    window.history.pushState(null, '', '/panel/control-x/verifications');
    const r = render(
      <SesionArmazon.Provider value={{ usuario, idioma: 'es', cambiar: vi.fn(), salir: vi.fn() }}>
        <ProveedorAvisosEnVivo
          activo
          idioma="es"
          base="/panel/control-x"
          entorno={nav}
          intervalo={() => 15}
        >
          {null}
        </ProveedorAvisosEnVivo>
      </SesionArmazon.Provider>,
    );
    const titulo = await screen.findByTestId('alarma-titulo');
    expect(titulo).toHaveTextContent('Nuevo: Persona Uno subió licencia de conducir');
    // El título de la pestaña también lo dice.
    expect(nav.titulos).toEqual(['Nuevo: Persona Uno subió licencia de conducir']);
    await userEvent.click(screen.getByTestId('alarma-revisar'));
    expect(window.location.pathname).toBe('/panel/control-x/verifications/conductor-1');
    expect(window.location.hash).toBe('#doc-licencia_conducir');
    await waitFor(() => expect(screen.queryByTestId('alarma-insistente')).toBeNull());
    r.unmount();
  });

  it('C-KYC-UN-SOLO-LUGAR: en inglés, «New: … uploaded …»', () => {
    expect(
      textoQuienSubio('en', {
        id: 'x',
        nombre: 'Jane Doe',
        que: 'vehiculo:carro',
        en: '',
        doc: 'vehiculo',
      }),
    ).toBe('New: Jane Doe uploaded their vehicle');
  });

  it('un toque en cualquier parte de la pantalla también la calla', async () => {
    const nav = navegadorDeMentira();
    servidor([
      conEventos('a', { soporte: null }),
      conEventos('b', { soporte: '2026-12-01 03:00:00' }),
    ]);
    const r = montar(nav, <p>contenido</p>);
    await screen.findByTestId('alarma-insistente');
    await userEvent.click(screen.getByText('contenido'));
    await waitFor(() => expect(screen.queryByTestId('alarma-insistente')).toBeNull());
    r.unmount();
  });

  // C-TOQUE-NO-SE-PIERDE (26 dic 2026): la franja ocupa lugar arriba. Si desaparece al APOYAR el dedo,
  // la página sube antes de soltar y el toque cae en otro lugar: el botón tocado «no hace nada».
  it('C-TOQUE-NO-SE-PIERDE: apoyar el dedo no quita la franja de la alarma; se quita al completar el toque, y el botón tocado recibe su clic', async () => {
    const nav = navegadorDeMentira();
    servidor([
      conEventos('a', { soporte: null }),
      conEventos('b', { soporte: '2026-12-01 04:00:00' }),
    ]);
    const tocado = vi.fn();
    const r = montar(
      nav,
      <button type="button" onClick={tocado}>
        Cargar
      </button>,
    );
    await screen.findByTestId('alarma-insistente');
    const boton = screen.getByRole('button', { name: 'Cargar' });
    fireEvent.pointerDown(boton);
    // Entre apoyar y soltar, la franja sigue en su lugar: nada se mueve bajo el dedo.
    await act(async () => {
      await new Promise((ok) => setTimeout(ok, 30));
    });
    expect(screen.queryByTestId('alarma-insistente')).not.toBeNull();
    fireEvent.pointerUp(boton);
    fireEvent.click(boton);
    expect(tocado).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('alarma-insistente')).toBeNull());
    r.unmount();
  });

  it('C-TOQUE-NO-SE-PIERDE: la franja «Activa el sonido» tampoco se quita al apoyar el dedo', async () => {
    vi.stubGlobal('navigator', { ...navigator, userActivation: { hasBeenActive: false } });
    const nav = navegadorDeMentira();
    servidor([conEventos('a', { soporte: null })]);
    const tocado = vi.fn();
    const r = montar(
      nav,
      <button type="button" onClick={tocado}>
        Cargar
      </button>,
    );
    await screen.findByTestId('alarma-activar');
    const boton = screen.getByRole('button', { name: 'Cargar' });
    fireEvent.pointerDown(boton);
    await act(async () => {
      await new Promise((ok) => setTimeout(ok, 30));
    });
    expect(screen.queryByTestId('alarma-activar')).not.toBeNull();
    fireEvent.pointerUp(boton);
    fireEvent.click(boton);
    expect(tocado).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('alarma-activar')).toBeNull());
    r.unmount();
  });

  it('C-TOQUE-NO-SE-PIERDE: ninguna franja del panel cambia al apoyar el dedo (candado del código)', () => {
    const fuente = readFileSync(join(__dirname, 'avisosEnVivo.tsx'), 'utf8');
    // Las dos franjas escuchan el toque COMPLETO («click»), nunca «pointerdown» ni «mousedown».
    expect(fuente).toMatch(/addEventListener\('click', toque/);
    expect(fuente).toMatch(/addEventListener\('click', visto/);
    expect(fuente).not.toMatch(
      /addEventListener\('(pointerdown|mousedown|touchstart)', (toque|visto)/,
    );
  });

  it('candados: el interruptor está en Configuración y en Soporte; el sonido nunca se repite solo', () => {
    const conf = readFileSync(join(__dirname, 'SuperConfiguracion.tsx'), 'utf8');
    expect(conf).toContain('<ControlesAvisos idioma={idioma} />');
    const camila = readFileSync(join(__dirname, 'SuperCamila.tsx'), 'utf8');
    expect(camila).toContain('<ControlesAvisos idioma={idioma} />');
    const pieza = readFileSync(join(__dirname, 'sonarEvento.ts'), 'utf8');
    // C-TIMBRE-UNA-VEZ: «ended» solo cierra; nada vuelve a empezar el sonido.
    expect(pieza).toContain("audio.addEventListener('ended', acabo)");
    expect(pieza).not.toMatch(/currentTime = 0/);
    expect(pieza).not.toMatch(/setInterval\([^)]*play/);
  });
});

describe('C-TIMBRE-UNA-VEZ · el timbre del panel suena UNA sola vez', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('el navegador de verdad: suena una vez, no se repite al terminar, y avisa que acabó', () => {
    // 6 dic 2026, Richard por Gerencia: «suena tres veces y dura unos 3 segundos… que suene UNA sola
    // vez». Antes el sonido se volvía a empezar en su evento «ended» hasta cumplir 4 s.
    vi.useFakeTimers();
    const audios: { src: string; plays: number; fin: () => void }[] = [];
    class AudioDeMentira {
      currentTime = 0;
      private oyentes: (() => void)[] = [];
      readonly registro: { src: string; plays: number; fin: () => void };
      constructor(src: string) {
        this.registro = { src, plays: 0, fin: () => this.oyentes.forEach((f) => f()) };
        audios.push(this.registro);
      }
      play() {
        this.registro.plays++;
        return Promise.resolve();
      }
      pause() {}
      addEventListener(_e: string, f: () => void) {
        this.oyentes.push(f);
      }
      removeEventListener(_e: string, f: () => void) {
        this.oyentes = this.oyentes.filter((x) => x !== f);
      }
    }
    vi.stubGlobal('Audio', AudioDeMentira);
    const terminado = vi.fn();
    entornoNavegador().sonarUnaVez(ALARMA_PANEL, terminado);
    expect(audios).toHaveLength(1);
    expect(audios[0]?.src).toBe(ALARMA_PANEL);
    expect(audios[0]?.plays).toBe(1);
    // Termina el sonido (1,2 s): no vuelve a empezar.
    vi.advanceTimersByTime(1_300);
    audios[0]?.fin();
    expect(audios[0]?.plays).toBe(1);
    expect(terminado).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_000);
    expect(audios[0]?.plays).toBe(1);
    expect(terminado).toHaveBeenCalledTimes(1);
  });
});

describe('C-VERIFICACIONES-EN-VIVO · la bandeja se actualiza sola', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('al cambiar la marca, la lista se vuelve a traer sin recargar y la fila nueva se resalta', async () => {
    const fila = (id: string, nombre: string) => ({
      id,
      nombre,
      correo: `${id}@ejemplo.com`,
      rol: 'repartidor',
      estado: 'pendiente',
      enviado: '2026-11-23 10:00:00',
      miniatura: null,
    });
    let vuelta = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      const u = String(url);
      if (u.includes('/datos/admin/kyc?')) {
        vuelta++;
        const lista = vuelta === 1 ? [fila('a', 'Ana')] : [fila('b', 'Beto'), fila('a', 'Ana')];
        return new Response(
          JSON.stringify({ solicitudes: lista, siguiente: null, totales: null }),
          {
            status: 200,
          },
        );
      }
      return new Response('{}', { status: 200 });
    });
    render(
      <SesionArmazon.Provider value={{ usuario, idioma: 'es', cambiar: vi.fn(), salir: vi.fn() }}>
        <SuperKyc base="/panel/control-x" idioma="es" id={null} />
      </SesionArmazon.Provider>,
    );
    await screen.findByText('Ana');
    expect(document.querySelector('.kyc-fila-nueva')).toBeNull();
    act(() => {
      window.dispatchEvent(
        new CustomEvent('divoox:cambio-verificaciones', { detail: { nueva: true } }),
      );
    });
    await screen.findByText('Beto');
    const nuevas = [...document.querySelectorAll('.kyc-fila-nueva')];
    expect(nuevas).toHaveLength(1);
    expect(nuevas[0]).toHaveTextContent('Beto');
  });

  it('candado: el panel del equipo monta la vigía y la campana se relee al cambiar', () => {
    const app = readFileSync(join(__dirname, 'PanelApp.tsx'), 'utf8');
    expect(app).toContain('<ProveedorAvisosEnVivo activo');
    expect(app).toContain('window.addEventListener(EVENTO_CAMBIO, alCambiar)');
  });
});

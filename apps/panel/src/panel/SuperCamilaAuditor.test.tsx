import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperCamila } from './SuperCamila';

/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. La pestaña «Auditor» del buzón de Camila: dice qué
 * se puede comprobar y qué no, cada estado abre su lista, cada asunto abre su conversación, avisa si
 * está detenido y se apaga con un botón. Todo inventado.
 */
const json = (d: unknown) =>
  new Response(JSON.stringify(d), { status: 200, headers: { 'content-type': 'application/json' } });

const NUMEROS = {
  resuelto_confirmado: 2,
  resuelto_persona: 1,
  parcial: 0,
  pendiente: 3,
  sin_evidencia: 9,
  reabierto: 0,
  fallido: 1,
};
const asunto = (id: string, nombre: string) => ({
  id,
  persona_id: `p-${id}`,
  nombre,
  canal: 'whatsapp',
  tema: 'conectarse',
  temas: ['conectarse'],
  estado: 'resuelto_confirmado',
  razon: id === 'b' ? 'dice_que_sigue' : 'con_constancia',
  depende: id === 'b' ? 'sin_saber' : null,
  contesto: 'camila',
  inicio_en: id === 'a' ? '2027-02-08 12:00:00' : '2027-02-09 12:00:00',
  respuesta_en: '2027-02-08 13:00:00',
  evidencia: [
    {
      tema: 'conectarse',
      uso: 'antes',
      clase: 'rechazo_conexion',
      tabla: 'conexion_intentos',
      en: '2027-02-08 11:00:00',
    },
    {
      tema: 'conectarse',
      uso: 'buena',
      clase: 'conexion',
      tabla: 'conexion_intentos',
      en: '2027-02-08 15:00:00',
    },
    {
      tema: 'documentos_aprobacion',
      uso: 'paso',
      clase: 'documento_subido',
      tabla: 'vehiculo_documentos',
      en: '2027-02-08 10:00:00',
      tipo: 'seguro',
    },
  ],
});

function servidor({ detenido = false, observacion = true, errores = 0 } = {}) {
  const llamadas: { metodo: string; url: string; cuerpo: unknown }[] = [];
  let encendido = true;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const ruta = String(url);
    const cuerpo = init?.body ? (JSON.parse(String(init.body)) as unknown) : null;
    llamadas.push({ metodo, url: ruta, cuerpo });
    if (ruta.endsWith('/auditor/interruptor')) {
      encendido = (cuerpo as { encendido: boolean }).encendido;
      return json({ ok: true });
    }
    if (ruta.includes('/auditor/asuntos'))
      return ruta.includes('sigue=')
        ? json({ asuntos: [asunto('b', 'Persona Dos')], siguiente: null })
        : json({
            asuntos: [asunto('a', 'Persona Uno')],
            siguiente: 'celdas~abc',
          });
    if (ruta.endsWith('/camila/auditor'))
      return json({
        encendido,
        reglas: 6,
        enObservacion: observacion,
        calculadoEn: '2027-02-10 12:00:00',
        totales: { asuntos: 16, comprobables: 7, sinAsunto: 4 },
        numeros: [
          { clave: 'con_prueba', cuantos: 3 },
          { clave: 'no_resuelto', cuantos: 2 },
          { clave: 'no_se_sabe', cuantos: 11 },
        ],
        constancia: [
          { clave: 'registro', cuantos: 1 },
          { clave: 'palabras', cuantos: 1 },
        ],
        dependen: [
          { clave: 'equipo', cuantos: 1 },
          { clave: 'persona', cuantos: 0 },
          { clave: 'sin_saber', cuantos: 1 },
        ],
        porques: [
          { clave: 'sin_fuente', cuantos: 6 },
          { clave: 'sin_antes', cuantos: 4 },
          { clave: 'plazo', cuantos: 1 },
          { clave: 'sin_cuenta', cuantos: 0 },
          { clave: 'error', cuantos: errores },
          { clave: 'otra', cuantos: 0 },
        ],
        estados: Object.entries(NUMEROS).map(([clave, cuantos]) => ({ clave, cuantos })),
        faltan: detenido ? 1001 : 0,
        // Dos bases: la detenida es la del estado.
        bases: [
          {
            leidoHasta: '2027-02-10 11:00:00',
            faltanDesde: null,
            detenido: false,
            historia: [
              { tema: 'conectarse', desde: '2027-01-05 12:00:00' },
              { tema: 'papeles_vehiculo', desde: '2026-10-15 17:00:00' },
              { tema: 'papeles_conductor', desde: '2027-01-08 12:00:00' },
            ],
          },
          {
            leidoHasta: '2027-02-09 10:00:00',
            faltanDesde: detenido ? '2027-02-09 11:00:00' : null,
            detenido,
            historia: [
              { tema: 'conectarse', desde: '2027-01-05 12:00:00' },
              { tema: 'papeles_vehiculo', desde: '2026-10-15 17:00:00' },
              { tema: 'papeles_conductor', desde: null },
            ],
          },
        ],
      });
    if (ruta.endsWith('/camila/hilos')) return json({ hilos: [] });
    // La conversación queda cargando: aquí solo importa que se abrió la suya.
    if (ruta.includes('/camila/hilos/')) return new Promise<Response>(() => {});
    return json({});
  });
  return llamadas;
}

beforeEach(() => {
  window.history.replaceState(null, '', '/panel/camila?view=auditor');
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('C-CAMILA-AUDITOR: la pestaña «Auditor»', () => {
  it('dice cuántos se pueden comprobar, qué no se puede y los siete estados con su número', async () => {
    servidor();
    render(<SuperCamila idioma="es" />);
    const seccion = await screen.findByTestId('camila-auditor');
    expect(within(seccion).getByText(/De 16 asuntos.*7 se pueden comprobar enteros/)).toBeTruthy();
    expect(within(seccion).getByText(/No se puede comprobar: precios/)).toBeTruthy();
    expect(within(seccion).getByText(/recibir carreras.*actualizar la app/)).toBeTruthy();
    expect(seccion.textContent).toMatch(/Revisado hasta el .*9/);
    expect(within(seccion).getByText(/todavía no se midió a mano/)).toBeTruthy();
    expect(within(seccion).getByText(/No prueba que Camila lo causó/)).toBeTruthy();
    for (const [estado, n] of Object.entries(NUMEROS))
      expect(
        within(screen.getByTestId(`camila-auditor-${estado}`)).getByText(String(n)),
        estado,
      ).toBeTruthy();
    expect(within(seccion).getByText('Sin evidencia suficiente')).toBeTruthy();
  });

  it('arriba, los tres números juntos: suman el total, sin porcentajes, y dicen que están en observación', async () => {
    servidor();
    render(<SuperCamila idioma="es" />);
    const tres = await screen.findByTestId('camila-auditor-numeros');
    expect(
      within(tres)
        .getAllByRole('listitem')
        .map((x) => x.textContent),
    ).toEqual([
      expect.stringMatching(/^3.*Resuelto con prueba/) as string,
      expect.stringMatching(/^2.*No resuelto/) as string,
      expect.stringMatching(/^11.*No se puede saber/) as string,
    ]);
    const seccion = screen.getByTestId('camila-auditor');
    expect(seccion.textContent).not.toContain('%');
    expect(within(seccion).getByText(/en observación/)).toBeTruthy();
    // Van antes que los siete estados.
    expect(
      tres.compareDocumentPosition(screen.getByTestId('camila-auditor-parcial')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // No hay botón que quite el aviso.
    expect(within(seccion).queryByRole('button', { name: /observación/ })).toBeNull();
  });

  it('dice cuántos de cuántos, y debajo de cada número de dónde sale y de quién depende', async () => {
    servidor();
    render(<SuperCamila idioma="es" />);
    const seccion = await screen.findByTestId('camila-auditor');
    expect(within(seccion).getByText('3 comprobados de 16; 11 sin forma de saberlo.')).toBeTruthy();
    const [bien, mal, nose] = within(screen.getByTestId('camila-auditor-numeros')).getAllByRole(
      'listitem',
    );
    expect(bien?.textContent).toMatch(/^3 de 16/);
    // «Con prueba» solo se dice de lo que consta.
    expect(mal?.textContent).not.toMatch(/con prueba/);
    for (const x of [
      'Constan en un registro: 1',
      'Porque la persona lo dijo: 1',
      'Depende del equipo: 1',
      'Depende de la persona: 0',
      'No se sabe de quién depende: 1',
    ])
      expect(mal?.textContent).toContain(x);
    expect(mal?.textContent).not.toContain('Camila');
    for (const x of [
      'El tema no deja registro: 6',
      'No consta que antes estuviera mal: 4',
      'El plazo corre, o se venció sin resultado: 1',
    ])
      expect(nose?.textContent).toContain(x);
    expect(screen.getByTestId('camila-auditor-historia').textContent).toMatch(
      /Conectarse: .*5.* · Papeles del vehículo: .*15.* · Papeles del conductor: .*8/,
    );
  });

  it('los tramos de solo cortesías van aparte y a la vista, fuera del total', async () => {
    servidor();
    const { unmount } = render(<SuperCamila idioma="es" />);
    expect((await screen.findByTestId('camila-auditor-sin-asunto')).textContent).toMatch(
      /^Sin asunto: 4\..*fuera del total/,
    );
    unmount();
    render(<SuperCamila idioma="en" />);
    expect((await screen.findByTestId('camila-auditor-sin-asunto')).textContent).toMatch(
      /^No matter: 4\..*outside the total/,
    );
  });

  it('con la muestra ya revisada, el aviso no sale', async () => {
    servidor({ observacion: false });
    render(<SuperCamila idioma="es" />);
    const seccion = await screen.findByTestId('camila-auditor');
    expect(within(seccion).queryByText(/en observación/)).toBeNull();
    // Los dos límites se quedan, con la muestra revisada o sin ella (Gerencia, 27 dic 2026).
    const limites = screen.getByTestId('camila-auditor-limites').textContent;
    expect(limites).toMatch(/no son una nota de Camila/);
    expect(limites).toMatch(/«No resuelto» se queda corto/);
  });

  it('un estado abre sus asuntos de esa misma semana, con la señal en palabras, y trae los demás', async () => {
    const llamadas = servidor();
    render(<SuperCamila idioma="es" />);
    await userEvent.click(await screen.findByTestId('camila-auditor-resuelto_confirmado'));
    const lista = await screen.findByTestId('camila-auditor-lista');
    const primero = await within(lista).findByRole('listitem');
    expect(primero.textContent).toContain('Persona Uno');
    expect(primero.textContent).toContain('Conectarse');
    expect(primero.textContent).toContain(
      'Consta en su cuenta: antes estaba mal y después quedó bien',
    );
    expect(primero.textContent).toMatch(
      /La app no permitió conectarse.*así estaba antes.*Se conectó.*lo arregló/,
    );
    expect(primero.textContent).not.toMatch(/con_constancia|conexion_intentos/);
    // Dice cuál papel falta.
    expect(primero.textContent).toMatch(/Subió un documento: seguro · .*sigue esperando/);
    const pedida = llamadas.find((l) => l.url.includes('/auditor/asuntos'))?.url ?? '';
    const d = new URL(pedida, 'http://localhost').searchParams;
    expect([d.get('estado'), d.get('hasta')]).toEqual([
      'resuelto_confirmado',
      '2027-02-10 12:00:00',
    ]);
    await userEvent.click(within(lista).getByRole('button', { name: 'Ver más asuntos' }));
    await waitFor(() => expect(within(lista).getAllByRole('listitem')).toHaveLength(2));
    // Lo más nuevo arriba, aunque haya llegado en la segunda página.
    expect(within(lista).getAllByRole('listitem')[0]?.textContent).toContain('Persona Dos');
    // Lo no resuelto dice de quién depende.
    expect(within(lista).getAllByRole('listitem')[0]?.textContent).toContain(
      'No se sabe de quién depende.',
    );
    expect(llamadas.some((l) => l.url.includes('sigue=celdas%7Eabc'))).toBe(true);
    expect(within(lista).queryByRole('button', { name: 'Ver más asuntos' })).toBeNull();
  });

  it('un asunto abre la conversación de esa persona', async () => {
    servidor();
    render(<SuperCamila idioma="es" />);
    await userEvent.click(await screen.findByTestId('camila-auditor-resuelto_confirmado'));
    await userEvent.click(await screen.findByRole('button', { name: /Persona Uno/ }));
    await waitFor(() => expect(window.location.search).toContain('p-a'));
    expect(window.location.search).not.toContain('view=auditor');
  });

  it('avisa si está detenido y el interruptor lo apaga', async () => {
    const llamadas = servidor({ detenido: true });
    render(<SuperCamila idioma="es" />);
    expect((await screen.findByRole('alert')).textContent).toContain('El auditor está detenido');
    expect(screen.getByText(/Faltan más de 1.000 mensajes por revisar/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Apagar el auditor' }));
    await screen.findByText(/Auditor: apagado/);
    expect(llamadas.find((l) => l.metodo === 'PUT')).toMatchObject({
      url: expect.stringContaining('/datos/admin/camila/auditor/interruptor') as string,
      cuerpo: { encendido: false },
    });
  });

  it('un asunto que no se pudo medir se ve: cuántos son, con un aviso', async () => {
    servidor();
    const { unmount } = render(<SuperCamila idioma="es" />);
    await screen.findByTestId('camila-auditor');
    expect(screen.queryByRole('alert')).toBeNull();
    unmount();
    servidor({ errores: 2 });
    render(<SuperCamila idioma="es" />);
    expect((await screen.findByRole('alert')).textContent).toContain(
      '2 asuntos no se pudieron medir',
    );
    expect(screen.getByTestId('camila-auditor-numeros').textContent).toContain(
      'No se pudo medir por un error: 2',
    );
  });

  it('en inglés', async () => {
    servidor();
    render(<SuperCamila idioma="en" />);
    const seccion = await screen.findByTestId('camila-auditor');
    expect(within(seccion).getByText(/Of 16 matters.*7 can be fully checked/)).toBeTruthy();
    expect(within(seccion).getByText('Not enough evidence')).toBeTruthy();
    expect(within(seccion).getByText('Cannot be known')).toBeTruthy();
    expect(within(seccion).getByText(/under observation/)).toBeTruthy();
    expect(screen.getByTestId('camila-auditor-limites').textContent).toMatch(
      /not a grade for Camila.*“Not solved” falls short/,
    );
    expect(within(seccion).getByText('3 verified out of 16; 11 with no way to know.')).toBeTruthy();
    expect(within(seccion).getByText('Up to the team: 1')).toBeTruthy();
    expect(seccion.textContent).not.toMatch(/asunto|evidencia/);
  });
});

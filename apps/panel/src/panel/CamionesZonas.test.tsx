import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CONFIG_CAMIONES_FABRICA } from '@tumbite/compartido';
import { CamionesZonas } from './CamionesZonas';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard) — Venezuela. La tarjeta «Camiones por
 * ciudad» de Países y servicios: el interruptor por ciudad dice la ciudad, los cambios se guardan con
 * un solo botón, y cada acuerdo va en su tarjeta con la comisión en verde y su botón con los nombres.
 */
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const ZONAS = [
  {
    id: 'z-val',
    nombre: 'Valencia',
    pais: 'VE',
    estado: 'proximamente',
    camiones: 4,
    noSeVen: { cuenta: 0, identidad: 1, escondido: 2 },
    cargasAbiertas: 0,
  },
  {
    id: 'z-gua',
    nombre: 'Ciudad Guayana',
    pais: 'VE',
    estado: 'disponible',
    camiones: 2,
    cargasAbiertas: 1,
  },
];
const ACUERDOS = [
  {
    id: 'a3',
    estado: 'aceptado',
    paso: 'entregado',
    precio: 5000,
    moneda: 'USD',
    queLleva: 'Sacos de cemento',
    recoger: 'Naguanagua',
    entregar: 'Guacara',
    dia: '2026-12-24',
    cuandoPaga: 'al_entregar',
    pagoCargaAvisadoEn: null,
    pagoCargaEn: null,
    comisionPrevista: 750,
    comisionCobrada: 750,
    comisionEstado: 'cobrada',
    aceptadoEn: '2026-12-23 10:00:00',
    creadoEn: '2026-12-23 09:00:00',
    ciudad: 'Valencia',
    zonaId: 'z-val',
    cliente: 'Rosa',
    conductor: 'Tomás Díaz',
  },
  {
    id: 'a1',
    estado: 'aceptado',
    paso: 'en_viaje',
    precio: 12000,
    moneda: 'USD',
    queLleva: 'Una nevera y diez cajas',
    recoger: 'Av. Bolívar',
    entregar: 'San Diego',
    dia: '2026-12-28',
    cuandoPaga: 'al_entregar',
    pagoCargaAvisadoEn: null,
    pagoCargaEn: null,
    comisionPrevista: 1800,
    comisionCobrada: 0,
    comisionEstado: null,
    aceptadoEn: '2026-12-26 15:00:00',
    creadoEn: '2026-12-26 14:00:00',
    ciudad: 'Valencia',
    zonaId: 'z-val',
    cliente: 'Mariana',
    conductor: 'José Pérez',
  },
  {
    id: 'a2',
    estado: 'aceptado',
    paso: 'pagado',
    precio: 8000,
    moneda: 'USD',
    queLleva: 'Mudanza pequeña',
    recoger: 'Alta Vista',
    entregar: 'Unare',
    dia: '2026-12-20',
    cuandoPaga: 'al_entregar',
    pagoCargaAvisadoEn: null,
    pagoCargaEn: null,
    comisionPrevista: 800,
    comisionCobrada: 800,
    comisionEstado: 'cobrada',
    aceptadoEn: '2026-12-19 10:00:00',
    creadoEn: '2026-12-19 09:00:00',
    ciudad: 'Ciudad Guayana',
    zonaId: 'z-gua',
    cliente: 'Luis',
    conductor: 'Ana Gómez',
  },
];

function montar(acuerdos: object[] = ACUERDOS) {
  const llamadas: { url: string; metodo: string; cuerpo: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const cuerpo = init?.body ? JSON.parse(String(init.body)) : null;
    llamadas.push({ url, metodo, cuerpo });
    if (metodo === 'PUT' && url.includes('/camiones/config'))
      return Response.json({ config: { ...CONFIG_CAMIONES_FABRICA, ...cuerpo } });
    if (metodo !== 'GET') return Response.json({ ok: true });
    return Response.json({
      config: CONFIG_CAMIONES_FABRICA,
      fabrica: CONFIG_CAMIONES_FABRICA,
      zonas: ZONAS,
      acuerdos,
      totales: { cargas7: 9, respuestas7: 14, acuerdos7: 3, smsHoy: 0, avisosCelular7: 2 },
    });
  });
  render(<CamionesZonas idioma="es" />);
  return llamadas;
}

describe('C-CAMIONES-CLASIFICADOS · Camiones en Países y servicios', () => {
  it('cada ciudad dice su estado y su botón nombra la ciudad', async () => {
    const llamadas = montar();
    const fila = await screen.findByTestId('camiones-zona-z-val');
    expect(within(fila).getByText('Apagada')).toBeTruthy();
    expect(within(screen.getByTestId('camiones-zona-z-gua')).getByText('Encendida')).toBeTruthy();
    await userEvent.click(within(fila).getByRole('button', { name: 'Encender en Valencia' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PUT')).toMatchObject({
        url: expect.stringContaining('/datos/admin/camiones/zonas/z-val'),
        cuerpo: { activo: true },
      }),
    );
  });

  it('dice cuántos camiones aprobados no ve el cliente y por qué; si los ve todos, no dice nada', async () => {
    montar();
    const fila = await screen.findByTestId('camiones-zona-z-val');
    expect(within(fila).getByText('1 no se ve: falta aprobar la identidad')).toBeTruthy();
    expect(within(fila).getByText('2 no se ven: el conductor escondió su aviso')).toBeTruthy();
    expect(within(fila).queryByText(/cuenta apagada/)).toBeNull();
    expect(screen.getByTestId('camiones-zona-z-gua').textContent).not.toMatch(/no se ve/);
  });

  it('el nombre de la ciudad se lee: el encabezado de un renglón no se fija arriba con la cabecera', () => {
    const css = readFileSync(join(import.meta.dirname, 'armazon', 'armazon.css'), 'utf8');
    const regla = /\.pd-contenido table\.tabla tbody th,[^{]*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(regla).toContain('position: static');
    expect(regla).toContain('text-transform: none');
  });

  it('el dato que no coincide conserva su fondo en la comparación de documentos', () => {
    const hoja = document.createElement('style');
    // En los dos órdenes: la hoja que el navegador lea última no puede cambiar el resultado.
    const [tablas, comparacion] = ['armazon/armazon.css', 'verificaciones.css'].map((f) =>
      readFileSync(join(import.meta.dirname, f), 'utf8').replaceAll(
        'var(--pd-pendiente-fondo, #fff3d4)',
        '#fff3d4',
      ),
    );
    document.head.append(hoja);
    render(
      <div className="pd">
        <div className="pd-contenido">
          <table className="tabla kyc-comparar">
            <tbody>
              <tr className="kyc-no-coincide">
                <th scope="row">Placa</th>
              </tr>
            </tbody>
          </table>
        </div>
      </div>,
    );
    for (const css of [`${tablas}${comparacion}`, `${comparacion}${tablas}`]) {
      hoja.textContent = css;
      expect(getComputedStyle(screen.getByText('Placa')).backgroundColor).toBe(
        'rgb(255, 243, 212)',
      );
    }
    hoja.remove();
  });

  it('C-CAMIONES-CUANDO-PAGA: el equipo ve cuándo se paga y lo que ya pagó al cargar', async () => {
    const base = { ...ACUERDOS[1], cuandoPaga: 'mitad', precio: 12_001 };
    montar([
      { ...base, id: 'p1', pagoCargaAvisadoEn: '2026-12-28 10:00:00' },
      { ...base, id: 'p2', pagoCargaEn: '2026-12-28 11:00:00' },
      { ...base, id: 'p3' },
    ]);
    const sinConfirmar = await screen.findByTestId('camiones-pago-carga-p1');
    expect(sinConfirmar.textContent).toContain('El cliente dice que pagó $60.00 al cargar');
    expect(screen.getByTestId('camiones-pago-carga-p2').textContent).toContain(
      'Ya pagó $60.00 al cargar, confirmado',
    );
    expect(sinConfirmar.textContent).toContain('Divoox no tiene ese dinero');
    expect(screen.queryByTestId('camiones-pago-carga-p3')).toBeNull();
    expect(screen.getAllByText('Se paga: $60.00 al cargar y $60.01 al entregar')).toHaveLength(3);
  });

  it('los interruptores nacen como en la fábrica y guardar manda solo lo que cambió', async () => {
    const llamadas = montar();
    const sms = (await screen.findByTestId('camiones-smsActivo')) as HTMLInputElement;
    expect(sms.checked).toBe(false);
    expect((screen.getByTestId('camiones-taparCelular') as HTMLInputElement).checked).toBe(false);
    // C-CAMIONES-REFERENCIA nace apagado: se enciende con el sí de Gerencia a los montos.
    expect((screen.getByTestId('camiones-precioReferencia') as HTMLInputElement).checked).toBe(
      false,
    );
    // Solo los interruptores que hacen algo: nada de compartir el celular.
    const ajustes = within(screen.getByTestId('camiones-ajustes'));
    expect(ajustes.getAllByRole('checkbox')).toHaveLength(5);
    expect(ajustes.getAllByRole('spinbutton')).toHaveLength(13);
    expect((screen.getByTestId('camiones-bannerInicio') as HTMLInputElement).checked).toBe(true);
    const guardar = screen.getByRole('button', { name: 'Guardar los cambios de Camiones' });
    expect((guardar as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByTestId('camiones-bannerInicio'));
    await userEvent.click(guardar);
    await waitFor(() =>
      expect(llamadas.find((l) => l.url.includes('/camiones/config'))?.cuerpo).toEqual({
        bannerInicio: false,
      }),
    );
    expect(await screen.findByText('Guardado.')).toBeTruthy();
  });

  it('lo que cambió sin guardar no se pierde al salir, y lo avisa; al guardar se borra', async () => {
    montar();
    await userEvent.click(await screen.findByTestId('camiones-bannerInicio'));
    cleanup();
    const llamadas = montar();
    const banner = (await screen.findByTestId('camiones-bannerInicio')) as HTMLInputElement;
    await waitFor(() => expect(banner.checked).toBe(false));
    expect(screen.getByText(/Recuperamos/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Guardar los cambios de Camiones' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.url.includes('/camiones/config'))?.cuerpo).toEqual({
        bannerInicio: false,
      }),
    );
    await screen.findByText('Guardado.');
    expect(screen.queryByText(/Recuperamos/)).toBeNull();
  });

  it('cada acuerdo va en su tarjeta, con la ciudad, la comisión en verde y el botón con los nombres', async () => {
    const llamadas = montar();
    const tarjeta = await screen.findByTestId('camiones-acuerdo-a1');
    expect(tarjeta.getAttribute('data-caso')).toBe('');
    expect(within(tarjeta).getByTestId('caso-ciudad').textContent).toBe('Valencia');
    const monto = tarjeta.querySelector('.pd-caso-monto');
    expect(monto?.className).toContain('pd-caso-monto-exito');
    expect(monto?.textContent).toBe('$18.00');
    // El botón está DENTRO de la tarjeta y dice a quién afecta.
    const acciones = tarjeta.querySelector('[data-caso-acciones]') as HTMLElement;
    const boton = within(acciones).getByRole('button', {
      name: 'Cancelar el flete de Mariana con José Pérez',
    });
    await userEvent.click(boton);
    // Sin motivo no se cancela nada.
    await userEvent.click(
      within(acciones).getByRole('button', {
        name: 'Sí, cancelar el flete de Mariana con José Pérez',
      }),
    );
    expect(await within(tarjeta).findByText('Escribe el motivo.')).toBeTruthy();
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
    await userEvent.type(screen.getByTestId('camiones-motivo-a1'), 'El cliente canceló la mudanza');
    await userEvent.click(
      within(acciones).getByRole('button', {
        name: 'Sí, cancelar el flete de Mariana con José Pérez',
      }),
    );
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')).toMatchObject({
        url: expect.stringContaining('/datos/admin/camiones/acuerdos/a1/cancelar'),
        cuerpo: { motivo: 'El cliente canceló la mudanza' },
      }),
    );
    // Un flete ya entregado o pagado no se cancela: su tarjeta no trae botones.
    for (const id of ['a2', 'a3'])
      expect(
        screen.getByTestId(`camiones-acuerdo-${id}`).querySelector('[data-caso-acciones]'),
      ).toBeNull();
    // Con más de una ciudad hay filtro por ciudad.
    expect(screen.getByTestId('filtro-ciudad')).toBeTruthy();
  });

  it('un flete que se cerró solo lo dice, y cuántos lleva ese conductor', async () => {
    const [uno, dos] = ACUERDOS;
    montar([
      { ...dos!, estado: 'cancelado', cerradoSolo: true, cerradosSolos: 3 },
      { ...uno!, estado: 'cancelado', cerradoSolo: false, cerradosSolos: 0 },
    ]);
    const nota = await screen.findByTestId('camiones-cierre-a1');
    expect(nota.textContent).toBe(
      'Nadie marcó la recogida en siete días. Pregúntale a Mariana si José Pérez hizo el flete. A José Pérez ya se le cerraron solos 3 fletes.',
    );
    expect(screen.getAllByText('Se cerró solo')).toHaveLength(1);
  });

  it('«No cobrar la comisión» sale solo si está sin cobrar y el flete se entregó o está en revisión', async () => {
    const [entregado, enViaje, pagado] = ACUERDOS;
    const llamadas = montar([
      { ...entregado!, comisionCobrada: 0, comisionEstado: 'apartada', enDisputa: true },
      { ...enViaje!, comisionEstado: 'apartada', problema: 'No llega' },
      { ...enViaje!, id: 'a4', comisionEstado: 'apartada' },
      { ...pagado!, problema: 'Faltó una caja' },
      {
        ...entregado!,
        id: 'a5',
        comisionCobrada: 0,
        comisionEstado: 'sin_cobro',
        comisionAnulada: true,
        enDisputa: true,
      },
    ]);
    const a3 = within(await screen.findByTestId('camiones-acuerdo-a3'));
    const de = (id: string) =>
      within(screen.getByTestId(`camiones-acuerdo-${id}`)).queryByRole('button', {
        name: /^No cobrar la comisión/,
      });
    // En revisión sin entregar, sí. Sigue su curso, ya cobrada o ya anulada, no.
    expect(de('a1')).toBeTruthy();
    for (const id of ['a4', 'a2', 'a5']) expect(de(id), id).toBeNull();
    const anulada = within(screen.getByTestId('camiones-acuerdo-a5'));
    expect(
      anulada.getByText('Comisión de Divoox: anulada por el equipo: no se cobra'),
    ).toBeTruthy();

    const boton = { name: 'No cobrar la comisión del flete de Rosa con Tomás Díaz' };
    await userEvent.click(a3.getByRole('button', boton));
    await userEvent.click(a3.getByRole('button', boton));
    expect(await a3.findByText('Escribe el motivo.')).toBeTruthy();
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
    await userEvent.type(screen.getByTestId('camiones-motivo-a3'), 'La entrega no ocurrió');
    await userEvent.click(a3.getByRole('button', boton));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')).toMatchObject({
        url: expect.stringContaining('/datos/admin/camiones/acuerdos/a3/sin-comision'),
        cuerpo: { motivo: 'La entrega no ocurrió' },
      }),
    );
  });

  it('un problema y una disputa se ven en la tarjeta y se resuelven con su motivo', async () => {
    const [entregado, enViaje] = ACUERDOS;
    const llamadas = montar([
      { ...entregado!, problema: 'Faltan dos cajas', enDisputa: false },
      { ...enViaje!, problema: null, enDisputa: true },
    ]);
    const conProblema = within(await screen.findByTestId('camiones-acuerdo-a3'));
    expect(conProblema.getByText('Problema: Faltan dos cajas')).toBeTruthy();
    const resolver = { name: 'Dar por resuelto el problema de Rosa con Tomás Díaz' };
    await userEvent.click(conProblema.getByRole('button', resolver));
    await userEvent.click(conProblema.getByRole('button', resolver));
    expect(await conProblema.findByText('Escribe el motivo.')).toBeTruthy();
    await userEvent.type(screen.getByTestId('camiones-motivo-a3'), 'Aparecieron las cajas');
    await userEvent.click(conProblema.getByRole('button', resolver));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')).toMatchObject({
        url: expect.stringContaining('/acuerdos/a3/problema-resuelto'),
        cuerpo: { nota: 'Aparecieron las cajas' },
      }),
    );
    const enDisputa = within(screen.getByTestId('camiones-acuerdo-a1'));
    expect(enDisputa.getByText('En disputa')).toBeTruthy();
    const quitar = { name: 'Quitar la disputa del flete de Mariana con José Pérez' };
    await userEvent.click(enDisputa.getByRole('button', quitar));
    await userEvent.type(screen.getByTestId('camiones-motivo-a1'), 'Se arreglaron');
    await userEvent.click(enDisputa.getByRole('button', quitar));
    await waitFor(() =>
      expect(llamadas.find((l) => l.url.endsWith('/acuerdos/a1/disputa'))?.cuerpo).toEqual({
        enDisputa: false,
        motivo: 'Se arreglaron',
      }),
    );
  });
});

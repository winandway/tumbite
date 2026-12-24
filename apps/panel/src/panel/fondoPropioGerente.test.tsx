import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RetirosPorPagar } from '../agente/Retiros';
import { CajaGerente, textoAlertaCaja } from './CajaGerente';
import { SuperAgentes } from './SuperAgentes';

/**
 * C-FONDO-PROPIO-GERENTE (23 dic 2026, orden de Richard) — Venezuela, hoy solo Valencia. En «Cargar
 * saldo», caja «Para pagar conductores», el equipo elige quién pone el dinero. Por omisión, Divoox (con
 * captura); si lo pone el Gerente, solo monto y nota. Donde la ciudad no lo tiene autorizado no sale.
 * Comprobado en ROJO: el formulario de antes no daba la elección y siempre pedía la captura.
 */
const AG = {
  id: 'ag-1',
  nombre: 'Gerente de Ejemplo',
  correo: '',
  telefono: '+584140000000',
  idioma: 'es',
  zonaId: 'VE-EJ-UNO',
  ciudad: 'Zona Uno',
  direccion: '',
  horario: '',
  estado: 'activo',
  conClave: true,
  pagosBloqueados: false,
  topePago: 10000,
  topeDia: 50000,
  topeVenta: 10000,
  topeDeuda: 50000,
  avisoFondo: 0,
  fondo: 0,
  fondoBajo: false,
  deuda: 0,
  fondoRecibido: 0,
  pagado: 0,
  pagos: 0,
  vendido: 0,
  ventas: 0,
};
type Llamada = { metodo: string; ruta: string; cuerpo: Record<string, unknown> };
function servidor(
  fondoPropio: { tope: number } | null,
  libro: () => Response = () => Response.json({ agente: AG, caja: 'pagar' }),
): Llamada[] {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).split('?')[0] ?? '';
    const metodo = init?.method ?? 'GET';
    const cuerpo = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
    llamadas.push({ metodo, ruta, cuerpo });
    if (metodo === 'GET' && ruta.endsWith('/datos/admin/agentes'))
      return Response.json({ agentes: [AG], ciudades: [], topes: { anotacionMaxima: 500000 } });
    if (metodo === 'GET' && ruta.endsWith('/datos/admin/agentes/ag-1'))
      return Response.json({
        agente: AG,
        historial: [],
        acciones: [],
        caja: null,
        liquidaciones: [],
        cierres: [],
        alertas: [],
        tasa: { tasa: 948.9664, fecha: '2026-12-23' },
        fondoPropio,
      });
    if (metodo === 'POST' && ruta.endsWith('/libro')) return libro();
    return new Response(JSON.stringify({ error: 'sin simular' }), { status: 404 });
  });
  return llamadas;
}
const abrir = async () => {
  await userEvent.click(await screen.findByTestId('cargar-saldo-ag-1'));
  return screen.findByTestId('agente-libro');
};
const libros = (l: Llamada[]) => l.filter((x) => x.metodo === 'POST' && x.ruta.endsWith('/libro'));

describe('C-FONDO-PROPIO-GERENTE en el panel', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('por omisión lo transfirió Divoox; «Lo pone el Gerente» deja solo monto y nota, sin captura', async () => {
    const llamadas = servidor({ tope: 47_448_320 });
    render(<SuperAgentes idioma="es" />);
    const form = await abrir();
    expect(within(form).getByRole('radio', { name: /Lo transfirió Divoox/ })).toBeChecked();
    expect(within(form).getByTestId('agente-libro-captura')).toBeTruthy();

    await userEvent.click(within(form).getByRole('radio', { name: /Lo pone el Gerente/ }));
    for (const id of ['agente-libro-captura', 'agente-libro-moneda'])
      expect(within(form).queryByTestId(id)).toBeNull();
    expect(within(form).queryByLabelText(/Comprobante|Referencia/)).toBeNull();
    // Nada en el formulario dice que Divoox le transfirió este dinero.
    expect(within(form).queryByText('Le transferí fondo')).toBeNull();

    // Tope por carga y nota obligatoria, antes de llamar al servidor.
    const monto = within(form).getByTestId('agente-libro-bolivares');
    const revisar = within(form).getByRole('button', { name: 'Revisar' });
    await userEvent.type(monto, '474483.21');
    await userEvent.click(revisar);
    expect((await within(form).findByRole('alert')).textContent).toContain('máximo por carga');
    await userEvent.clear(monto);
    await userEvent.type(monto, '100000');
    await userEvent.click(revisar);
    expect((await within(form).findByRole('alert')).textContent).toContain('Escribe la nota');
    await userEvent.type(within(form).getByLabelText(/Nota \(obligatoria\)/), 'Por contrato');
    await userEvent.click(revisar);
    expect((await within(form).findByTestId('agente-libro-confirmar')).textContent).toContain(
      'Fondo propio del Gerente, sin captura · Para pagar conductores',
    );
    await userEvent.click(within(form).getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(libros(llamadas)).toHaveLength(1));
    const { cuerpo } = libros(llamadas)[0] as Llamada;
    expect(cuerpo).toMatchObject({
      concepto: 'fondo',
      caja: 'pagar',
      origen: 'propio',
      bolivares: 10_000_000,
      motivo: 'Por contrato',
    });
    expect(cuerpo.comprobante).toMatch(/^PROPIO-[A-Z0-9]{8,}$/);
    expect(cuerpo).not.toHaveProperty('captura');
    expect(llamadas.some((l) => l.ruta.endsWith('/captura'))).toBe(false);
  });

  it('si se pierde la respuesta y se confirma otra vez, va la misma clave', async () => {
    const llamadas = servidor({ tope: 47_448_320 }, () => {
      throw new TypeError('sin conexión');
    });
    render(<SuperAgentes idioma="es" />);
    const form = await abrir();
    await userEvent.click(within(form).getByRole('radio', { name: /Lo pone el Gerente/ }));
    await userEvent.type(within(form).getByTestId('agente-libro-bolivares'), '100000');
    await userEvent.type(within(form).getByLabelText(/Nota \(obligatoria\)/), 'Por contrato');
    for (let i = 0; i < 2; i++) {
      await userEvent.click(within(form).getByRole('button', { name: 'Revisar' }));
      await userEvent.click(await within(form).findByRole('button', { name: 'Confirmar' }));
      await within(form).findByRole('alert');
    }
    const claves = libros(llamadas).map((l) => l.cuerpo.comprobante);
    expect(claves.length).toBeGreaterThanOrEqual(2);
    expect(new Set(claves).size).toBe(1);
  });

  it('donde la ciudad no lo tiene autorizado, la elección no sale y se pide la captura', async () => {
    servidor(null);
    render(<SuperAgentes idioma="es" />);
    const form = await abrir();
    expect(within(form).queryByTestId('agente-libro-origen')).toBeNull();
    expect(within(form).getByTestId('agente-libro-captura')).toBeTruthy();
  });

  it('la caja separa lo de Divoox de lo propio y dice quién lo cargó y por qué no hay captura', async () => {
    const caja = {
      totales: {
        enviado: 0,
        pagadoValido: 0,
        enRevision: 0,
        noCoincide: 0,
        enMano: 0,
        enviosSinCaptura: 0,
      },
      esperando: { retiros: 2, monto: 3_000 },
      alerta: true,
      fondoBs: {
        cargado: 10_000_000,
        cargadoPropio: 10_000_000,
        deDivoox: 0,
        pagado: 0,
        enRevision: 0,
        disponible: 10_000_000,
        bajo: false,
        movimientos: [
          {
            id: 'f-1',
            fecha: '2026-12-23 10:00:00',
            tipo: 'carga',
            bs: 10_000_000,
            usd: null,
            tasa: null,
            conductor: null,
            referencia: 'PROPIO-ABC12345',
            estado: 'coincide',
            propio: true,
            autor: 'Persona del Equipo',
            motivo: 'Nota de ejemplo',
          },
        ],
      },
      saldoVender: { disponible: 0, moneda: 'USD' },
      envios: [],
      pagos: [],
    };
    vi.stubGlobal('fetch', async () => Response.json(caja));
    render(<CajaGerente agenteId="ag-1" idioma="es" />);
    const historial = await screen.findByTestId('caja-gerente-historial-bs');
    expect(historial.textContent).toContain('Fondo propio del Gerente, sin captura');
    expect(historial.textContent).toContain('Divoox no pagó: lo pone él, por contrato.');
    expect(historial.textContent).toContain('Nota: Nota de ejemplo');
    expect(historial.textContent).toContain('Lo anotó Persona del Equipo');
    expect(historial.textContent).not.toContain('Carga de Divoox');
    expect(screen.getByTestId('caja-gerente-reparto-bs').textContent).toMatch(
      /Divoox .*0[.,]00.*Fondo propio del Gerente .*100/,
    );
    expect(screen.getByTestId('caja-gerente-alerta').textContent).toContain('fondo propio cargado');
    const alerta = { agenteId: 'a', gerente: 'G', zona: 'Z', enMano: 1, retiros: 1, monto: 1 };
    expect(textoAlertaCaja('es', { ...alerta, moneda: 'VES', propio: true })).not.toContain(
      'de Divoox en la mano',
    );
    expect(textoAlertaCaja('es', alerta)).toContain('de Divoox en la mano');
  });

  it('al Gerente no se le dice «no uses dinero personal» cuando el fondo es suyo', async () => {
    const lista = {
      horas: 72,
      tasa: { tasa: 948.9664, fecha: '2026-12-23' },
      retiros: [
        {
          id: 'r1',
          monto: 200,
          moneda: 'USD',
          pais: 'VE',
          banco: '0102',
          bancoNombre: 'Banco de Ejemplo',
          cedula: 'V-12345678',
          telefono: '0414-0000001',
          estado: 'pendiente',
          conCaptura: false,
          referencia: '',
          pagoMontoLocal: null,
          pagadoEn: null,
          creadoEn: '2026-12-22 10:00:00',
          horas: 3,
          atrasado: false,
          conductor: 'Carlos Ejemplo',
          gerente: null,
          montoLocal: 189_793,
        },
      ],
      caja: {
        enMano: 0,
        enRevision: 0,
        fondoBs: {
          disponible: 10_000_000,
          cargado: 10_000_000,
          enRevision: 0,
          bajo: true,
          propio: true,
          movimientos: [
            {
              id: 'f-1',
              fecha: '2026-12-23 10:00:00',
              tipo: 'carga',
              bs: 10_000_000,
              usd: null,
              tasa: null,
              conductor: null,
              estado: 'coincide',
              propio: true,
            },
          ],
        },
      },
    };
    vi.stubGlobal('fetch', async () => Response.json(lista));
    render(<RetirosPorPagar idioma="es" />);
    const texto = (await screen.findByTestId('agente-retiros')).textContent ?? '';
    expect(texto).toContain('Los bolívares que pones tú de tu cuenta');
    expect(texto).toContain('Fondo propio del Gerente, sin captura');
    expect(texto).toContain('Dile a Divoox cuánto agregas');
    expect(texto).not.toMatch(
      /No uses dinero personal|que Divoox te transfirió|te lo recargue|Carga de Divoox/,
    );
  });
});

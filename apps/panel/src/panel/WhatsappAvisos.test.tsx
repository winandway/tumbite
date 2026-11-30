import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LlamadoConectarse, WhatsappAvisos } from './WhatsappAvisos';
import { PermisosContexto } from './permisosPanel';

/**
 * C-WHATSAPP-PEDIDOS en el panel (30 nov 2026) — todos los países. Configuración muestra el tablero
 * de los avisos, el estado en Meta de cada plantilla y el interruptor por servicio y por ciudad; sin
 * el permiso de configurar, se ve pero no se cambia. Datos neutros.
 */
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });

const DATOS = {
  ajustes: {
    servicios: {
      viaje: true,
      envio: true,
      comida: true,
      logistica: true,
      saldo: true,
      conductor: true,
    },
    apagadosPorZona: {},
    topeDiario: 1500,
    presupuestoDiaUsd: 15,
    costoUsd: 0.01,
  },
  tablero: {
    total: { enviados: 12, entregados: 10, leidos: 7, fallidos: 1, hoy: 3 },
    porAviso: {},
  },
  plantillas: [
    {
      nombre: 'divoox_pedido_en_camino',
      idioma: 'es',
      servicio: 'comida',
      imagen: true,
      cuerpo: 'Hola {{1}}',
      estado: { estado: 'APPROVED', categoria: 'UTILITY', motivo: null },
    },
    {
      nombre: 'divoox_pedido_en_camino',
      idioma: 'en_US',
      servicio: 'comida',
      imagen: true,
      cuerpo: 'Hi {{1}}',
      estado: { estado: 'PENDING', categoria: 'UTILITY', motivo: null },
    },
  ],
  zonas: [{ id: 'ZZ-EJEMPLO', nombre: 'Ciudad de ejemplo', pais: 'VE' }],
};

afterEach(() => vi.unstubAllGlobals());

function montar(puede = true) {
  const llamadas: { metodo: string; cuerpo: unknown }[] = [];
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    llamadas.push({
      metodo: init?.method ?? 'GET',
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    return init?.method === 'PUT' ? json({ ajustes: DATOS.ajustes }) : json(DATOS);
  });
  render(
    <PermisosContexto.Provider
      value={{
        acceso: null,
        cargando: false,
        puedeVer: (p) => puede || p !== 'tickets.configurar',
        recargar: () => undefined,
      }}
    >
      <WhatsappAvisos idioma="es" />
    </PermisosContexto.Provider>,
  );
  return llamadas;
}

describe('C-WHATSAPP-PEDIDOS · la pantalla de los avisos', () => {
  it('muestra el tablero y el estado en Meta de cada plantilla en los dos idiomas', async () => {
    montar();
    const tablero = await screen.findByTestId('whatsapp-avisos-tablero');
    expect(within(tablero).getByText('12')).toBeTruthy();
    expect(within(tablero).getByText('Leídos')).toBeTruthy();
    const lista = screen.getByTestId('whatsapp-avisos-plantillas');
    expect(within(lista).getByText('ES · Aprobada')).toBeTruthy();
    expect(within(lista).getByText('EN · En revisión')).toBeTruthy();
    expect(within(lista).getByText(/con foto/)).toBeTruthy();
  });

  it('apaga un servicio en una ciudad y lo guarda', async () => {
    const llamadas = montar();
    await screen.findByTestId('whatsapp-avisos-tablero');
    await userEvent.selectOptions(screen.getByTestId('whatsapp-avisos-zona'), 'ZZ-EJEMPLO');
    await userEvent.click(screen.getByText('Comida y comercios · Apagado en esta ciudad'));
    await userEvent.click(screen.getByTestId('whatsapp-avisos-guardar'));
    const put = llamadas.find((l) => l.metodo === 'PUT');
    expect(put?.cuerpo).toMatchObject({ apagadosPorZona: { 'ZZ-EJEMPLO': ['comida'] } });
  });

  it('sin permiso de configurar, se ve pero no se cambia', async () => {
    montar(false);
    await screen.findByTestId('whatsapp-avisos-tablero');
    expect(
      screen.getByTestId('whatsapp-avisos-servicio-comida').closest('fieldset')?.disabled,
    ).toBe(true);
  });
});

describe('0.5b-2 · la tarjeta del llamado a conectarse', () => {
  it('muestra cuántos se llamaron y cuántos se conectaron por el aviso, y guarda los topes', async () => {
    const llamadas: { metodo: string; cuerpo: unknown }[] = [];
    vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
      llamadas.push({
        metodo: init?.method ?? 'GET',
        cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      return json({
        ajustes: {
          encendido: true,
          demandaMinima: 2,
          factor: 2,
          porPersonaDia: 1,
          horasEntre: 6,
          horaDesde: 6,
          horaHasta: 22,
          lotePorZona: 15,
          zonasApagadas: [],
        },
        resumen: { hoy: 4, hoyConectados: 1, semana: 10, semanaConectados: 3 },
      });
    });
    render(
      <PermisosContexto.Provider
        value={{ acceso: null, cargando: false, puedeVer: () => true, recargar: () => undefined }}
      >
        <LlamadoConectarse idioma="es" />
      </PermisosContexto.Provider>,
    );
    const resumen = await screen.findByTestId('llamado-resumen');
    expect(within(resumen).getByText('30 %')).toBeTruthy();
    await userEvent.click(screen.getByTestId('llamado-encendido'));
    await userEvent.click(screen.getByTestId('llamado-guardar'));
    expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toMatchObject({ encendido: false });
  });
});

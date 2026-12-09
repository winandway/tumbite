import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mensajeConductorTrabado } from '@tumbite/compartido';
import { TrabadasGerente, useTrabadasGerente } from './Trabadas';

/**
 * C-CUENTAS-TRABADAS-GERENTE (9 dic 2026) en el panel del Gerente de Zona: cada conductor con su
 * motivo y su consejo, el WhatsApp con el mensaje ya escrito para su motivo y «Volver a revisar», que
 * lo saca de la lista y baja el número de la pestaña.
 */
const fila = (id: string, nombre: string, motivo: string, zonaId = 'XX-EJEMPLO') => ({
  conductorId: id,
  nombre,
  codigo: `XX-EJE-${id}`,
  zonaId,
  zona: zonaId === 'XX-EJEMPLO' ? 'Zona Norte' : 'Zona Sur',
  conectado: false,
  motivos: [{ motivo, desde: '2026-12-09 08:00:00', referencia: null }],
  desde: '2026-12-09 08:00:00',
  telefono: '+584140000001',
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function servidor() {
  let cuentas = [
    fila('1', 'Soporte Conductor Uno', 'sin_avisos'),
    fila('2', 'Soporte Conductor Dos', 'viaje_trabado'),
  ];
  const pedidos: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    pedidos.push(`${init?.method ?? 'GET'} ${ruta}`);
    let datos: unknown = { cuentas };
    if (ruta.endsWith('/check')) {
      cuentas = cuentas.filter((c) => !ruta.includes(`/stuck/${c.conductorId}/`));
      datos = { ok: true, motivos: [] };
    }
    return new Response(JSON.stringify(datos), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  return pedidos;
}

function Pantalla() {
  const t = useTrabadasGerente(true);
  return (
    <>
      <span data-testid="numero">{t.porResolver}</span>
      <TrabadasGerente idioma="es" lista={t.lista} fallo={t.fallo} releer={t.releer} />
    </>
  );
}

describe('C-CUENTAS-TRABADAS-GERENTE en el panel del Gerente', () => {
  it('muestra el motivo, el WhatsApp con su mensaje, y al revisar baja el número', async () => {
    const pedidos = servidor();
    render(<Pantalla />);
    await waitFor(() => expect(screen.getByTestId('numero').textContent).toBe('2'));
    const filas = screen.getAllByTestId('gerente-trabada');
    expect(filas).toHaveLength(2);
    expect(filas[0]?.textContent).toContain('Soporte Conductor Uno');
    // El enlace de WhatsApp lleva su número y el mensaje de SU motivo.
    const wa = screen.getByRole('link', { name: 'Escribir por WhatsApp a Soporte Conductor Uno' });
    expect(wa.getAttribute('href')).toBe(
      `https://wa.me/584140000001?text=${encodeURIComponent(mensajeConductorTrabado('sin_avisos', 'Soporte Conductor Uno', 'es', 'gerente'))}`,
    );
    expect(decodeURIComponent(wa.getAttribute('href') ?? '')).toContain(
      'te escribe tu Gerente de Zona de Divoox',
    );
    // Una sola zona: no repite la zona en cada fila.
    expect(filas[0]?.textContent).not.toContain('Zona Norte');

    // El viaje trabado no lo cierra el Gerente: el consejo lo manda al equipo de Divoox.
    expect(filas[1]?.textContent).toContain('avísale al equipo de Divoox');
    expect(filas[1]?.textContent).not.toContain('ciérralo aquí');

    await userEvent.click(screen.getAllByRole('button', { name: 'Volver a revisar' })[0]!);
    await waitFor(() => expect(screen.getByTestId('numero').textContent).toBe('1'));
    expect(pedidos).toContain('POST /datos/agent/team/stuck/1/check');
    expect(screen.getByRole('status').textContent).toContain('ya puede trabajar');
  });

  it('con varias zonas, cada fila dice de cuál es', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(
          JSON.stringify({
            cuentas: [
              fila('1', 'Soporte Conductor Uno', 'sin_avisos'),
              fila('3', 'Soporte Conductor Tres', 'sin_conectarse', 'XX-SUR'),
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
    );
    render(<Pantalla />);
    await waitFor(() => expect(screen.getAllByTestId('gerente-trabada')).toHaveLength(2));
    expect(screen.getAllByTestId('gerente-trabada')[1]?.textContent).toContain('Zona Sur');
  });

  it('sin nada trabado lo dice en palabras', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(JSON.stringify({ cuentas: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    render(<Pantalla />);
    await screen.findByTestId('agente-trabadas-vacio');
  });
});

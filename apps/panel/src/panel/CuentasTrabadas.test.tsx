import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TEXTOS_PANEL } from './textos';
import { gruposAdmin } from './armazon/menus';
import { CuentasTrabadas } from './CuentasTrabadas';

/**
 * C-CUENTAS-TRABADAS (8 dic 2026, emergencia de Fabián en Guayana) — todos los países. Cada cuenta
 * trabada dice el motivo en palabras, lo que lo arregla y desde cuándo, con el botón que corresponde:
 * «Cerrar el viaje trabado» solo con un viaje a medias, «Desconectarlo» solo al conectado que no ve las
 * ofertas. Y está en el menú del día, junto a la flota de la ciudad.
 */
type Llamada = { url: string; metodo: string };
let llamadas: Llamada[] = [];
afterEach(() => {
  vi.unstubAllGlobals();
  llamadas = [];
});

const cuenta = (id: string, motivo: string, conectado = false) => ({
  conductorId: id,
  nombre: `Conductor ${id}`,
  codigo: `XX-AAA-00000${id}`,
  zonaId: 'XX-ZONA',
  zona: 'Ciudad Ejemplo',
  conectado,
  motivos: [{ motivo, desde: '2026-12-08 13:00:00', referencia: null }],
  desde: '2026-12-08 13:00:00',
});

function servidor(cuentas: unknown[]) {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    llamadas.push({ url, metodo: init?.method ?? 'GET' });
    return new Response(
      JSON.stringify(init?.method === 'POST' ? { ok: true, motivos: [] } : { cuentas }),
      {
        status: 200,
      },
    );
  });
}

describe('C-CUENTAS-TRABADAS: la pantalla del superadmin', () => {
  it('motivo en palabras, cómo se arregla y solo el botón que corresponde', async () => {
    servidor([
      cuenta('1', 'ofertas_sin_respuesta', true),
      cuenta('2', 'viaje_trabado'),
      cuenta('3', 'sin_avisos'),
    ]);
    render(<CuentasTrabadas base="/panel/super" idioma="es" />);
    expect(await screen.findByTestId('trabada-motivos-1')).toHaveTextContent(
      /Le llegan ofertas y no las ve: 3 o más vencieron seguidas sin respuesta/,
    );
    expect(screen.getByTestId('trabada-motivos-3')).toHaveTextContent(
      /Su celular no está registrado para recibir avisos.*toque «Permitir»/,
    );
    expect(screen.getAllByRole('button', { name: 'Desconectarlo' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Cerrar el viaje trabado' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Escribir por WhatsApp/ })).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Conductor 1' })).toHaveAttribute(
      'href',
      '/panel/super/drivers/1',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Desconectarlo' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Listo. La lista ya se actualizó.');
    expect(llamadas).toContainEqual({
      url: '/datos/admin/repartidores/1/trabada/desconectar',
      metodo: 'POST',
    });
  });

  it('sin nadie trabado lo dice; en inglés también', async () => {
    servidor([]);
    render(<CuentasTrabadas base="/panel/super" idioma="en" />);
    expect(
      await screen.findByText('No stuck accounts. Everyone who can work is getting trips.'),
    ).toBeInTheDocument();
  });

  it('está en Operación, justo debajo de «Operación de ciudad»', () => {
    const [operacion] = gruposAdmin(TEXTOS_PANEL.es, 'es', '/panel/x', '/panel/x', true);
    const claves = operacion?.items.map((i) => i.clave) ?? [];
    expect(claves[claves.indexOf('city-operations') + 1]).toBe('stuck-accounts');
    expect(operacion?.items.find((i) => i.clave === 'stuck-accounts')?.texto).toBe(
      'Cuentas trabadas',
    );
  });
});

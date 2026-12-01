import { describe, expect, it, vi } from 'vitest';
import { abrirComida, escenarioVe, restauranteVe } from '../pruebas/comidaVe';

// C-PAGO-DIVIDIDO: si el Saldo Divoox cambia entre la cuenta y el apartado (otro pedido o viaje lo
// gastó en ese instante), el pedido no sale con un saldo que ya no existe: queda cancelado, el pago
// de la comida se anula y la persona lee el porqué en palabras.
vi.mock('../pagoDividido', async (original) => ({
  ...(await original<typeof import('../pagoDividido')>()),
  guardarDividido: async () => false,
}));

describe('C-PAGO-DIVIDIDO: el saldo cambió mientras pedía', () => {
  it('409 en palabras, el pedido queda cancelado y el saldo intacto', async () => {
    const e = await escenarioVe();
    expect((await abrirComida(e)).estado).toBe(201);
    const r = await restauranteVe(e);
    const carga = await e.m.llamar(
      'POST',
      `/datos/admin/saldo-clientes/${e.cliente.id}/cargas`,
      { monto: 300, motivo: 'carrera_regalo', idempotencia: 'carga-carrera-dividido-1' },
      e.admin.token,
    );
    expect(carga.estado).toBe(201);
    const p = await e.m.llamar(
      'POST',
      '/datos/pedidos',
      {
        restauranteId: r.rid,
        lineas: [{ platoId: r.platoId, cantidad: 2 }],
        propinaCentavos: 0,
        direccion: 'Calle 5 con avenida 3, El Vigía',
        lat: 8.6235,
        lng: -71.649,
        metodoPago: 'efectivo',
        usarSaldoDivoox: true,
      },
      e.cliente.token,
    );
    expect(p.estado).toBe(409);
    expect(p.datos.error).toMatch(/Saldo Divoox cambió|Divoox Balance changed/);
    const f = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM pedidos WHERE cliente_id = ? AND estado = 'cancelado'",
    )
      .bind(e.cliente.id)
      .first<{ n: number }>();
    expect(f?.n).toBe(1);
    const { saldoDeCliente } = await import('../saldoCliente');
    expect(await saldoDeCliente(e.m.DB, e.cliente.id)).toBe(300);
  });
});

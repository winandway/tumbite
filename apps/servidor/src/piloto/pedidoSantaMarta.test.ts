import { afterEach, expect, it, vi } from 'vitest';
import {
  CONFIG_DINERO_INICIAL,
  type ConfigDinero,
  calcularPedido,
  distanciaKm,
} from '@tumbite/compartido';
import { mundo, RESTAURANTE_BASE } from '../pruebas/ayuda';
import { TOPES_PRUEBA } from '../pruebas/paisPrueba';
// Ensayo independiente del pasaporte. Solo SQLite en memoria, sin proveedor de pago.
afterEach(() => vi.unstubAllGlobals());
const TARIFAS_COP: ConfigDinero = {
  ...CONFIG_DINERO_INICIAL,
  envioBase: 5000,
  envioPorKm: 1000,
  envioMaximo: 12000,
  servicioMinimo: 1000,
  servicioMaximo: 5000,
  pedidoMinimo: 0,
  cargoPedidoPequeno: 0,
  pagoMinimoRepartidor: 4000,
};
const CLIENTE = { lat: 11.242, lng: -74.206 };

async function escenario() {
  vi.stubGlobal('fetch', async () => new Response('{}'));
  const m = mundo();
  const dueno = await m.cuenta('restaurante');
  const admin = await m.cuenta('admin');
  const cliente = await m.cuenta('cliente', 'Ana Cliente');
  const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
  const rid = r.datos.restaurante.id as string;
  await m.llamar('PATCH', `/datos/admin/restaurantes/${rid}`, { estado: 'aprobado' }, admin.token);
  const plato = await m.llamar(
    'POST',
    '/datos/mi-restaurante/platos',
    { nombreEs: 'Arepa', precioCentavos: 15000 },
    dueno.token,
  );
  await m.abrir(dueno.token);
  async function aColombia() {
    await m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES ('CO-MAG-SANTA-MARTA','Santa Marta','CO','COP','America/Bogota',11.24348,-74.20835,2,1)",
    ).run();
    await m.DB.prepare(
      "UPDATE restaurantes SET lat=11.24348,lng=-74.20835,zona_id = 'CO-MAG-SANTA-MARTA' WHERE id = ?",
    )
      .bind(rid)
      .run();
    await m.llamar(
      'PUT',
      '/datos/admin/paises/CO',
      {
        efectivoActivo: true,
        tarifas: TARIFAS_COP,
        topes: TOPES_PRUEBA,
        comisionPb: 1000,
        cargoFijo: 0,
      },
      admin.token,
    );
  }
  /** Lo que hace la app del cliente: pide las tarifas del restaurante y calcula el carrito. */
  async function carritoDeLaApp(propina: number, cantidad = 2) {
    const t = await m.llamar('GET', `/datos/config-dinero?restauranteId=${rid}`);
    const rest = (await m.llamar('GET', `/datos/restaurantes/${rid}`)).datos.restaurante;
    const km = distanciaKm(CLIENTE, { lat: rest.lat, lng: rest.lng });
    const d = calcularPedido({
      lineas: [{ precioCentavos: 15000, cantidad }],
      plan: rest.plan,
      propina,
      distanciaKm: km,
      config: t.datos.config,
    });
    return { tarifas: t, d, km };
  }
  const pedir = (extra: Record<string, unknown>, cantidad = 2) =>
    m.llamar(
      'POST',
      '/datos/pedidos',
      {
        restauranteId: rid,
        lineas: [{ platoId: plato.datos.plato.id, cantidad }],
        direccion: '300 Calle Prueba',
        ...CLIENTE,
        ...extra,
      },
      cliente.token,
    );
  return { m, rid, dueno, cliente, admin, aColombia, carritoDeLaApp, pedir };
}

it.each(['entrega', 'cancelación'])(
  'Santa Marta, cliente local, pedido de ensayo en COP con %s',
  async (fin) => {
    const e = await escenario();
    await e.aColombia();
    const { m } = e;
    const { tarifas, d } = await e.carritoDeLaApp(0);
    expect(tarifas.datos.moneda).toBe('COP');
    const p = await e.pedir({
      metodoPago: 'efectivo',
      totalEsperado: d.totalCliente,
      propinaCentavos: 0,
    });
    expect(p.estado, JSON.stringify(p.datos)).toBe(201);
    expect(p.datos.desglose.totalCliente).toBe(d.totalCliente);
    expect(p.datos.moneda).toBe('COP');
    const id = p.datos.pedidoId as string;
    const post = async (ruta: string, token: string, cuerpo: object = {}) => {
      const resp = await m.llamar('POST', '/datos/' + ruta, cuerpo, token);
      expect(resp.estado, ruta + ' ' + JSON.stringify(resp.datos)).toBe(
        ruta.endsWith('/pago-local') ? 201 : 200,
      );
    };
    const rest = 'restaurante/pedidos/' + id + '/';
    await post(rest + 'aceptar', e.dueno.token, { minutos: 5 });
    const rep = await m.cuenta('repartidor', 'Repartidor Ensayo');
    await m.DB.prepare("UPDATE usuarios SET zona_id='CO-MAG-SANTA-MARTA' WHERE id=?")
      .bind(rep.id)
      .run();
    await m.DB.prepare(
      "INSERT INTO libro(id,cuenta_id,bolsillo,pais,moneda,monto,concepto) VALUES('saldo-prueba',?,'prepago','CO','COP',50000,'carga')",
    )
      .bind(rep.id)
      .run();
    await post('repartidor/conectar', rep.token, {
      conectado: true,
      lat: 11.24348,
      lng: -74.20835,
    });
    const ofertas = await m.llamar('GET', '/datos/repartidor/ofertas', undefined, rep.token);
    expect(ofertas.datos.ofertas.map((o: { id: string }) => o.id)).toContain(id);
    await post('repartidor/ofertas/' + id + '/aceptar', rep.token);
    const balance = async () =>
      m.DB.prepare(
        "SELECT sum(monto) saldo FROM libro WHERE cuenta_id=? AND moneda='COP' AND bolsillo='prepago'",
      )
        .bind(rep.id)
        .first<number>('saldo');
    expect(await balance()).toBeLessThan(50000);
    if (fin === 'cancelación') {
      const cancelar = 'admin/pedidos/' + id + '/cancelar';
      await post(cancelar, e.admin.token, { motivo: 'Prueba de cancelación' });
      expect(await balance()).toBe(50000);
      await m.llamar(
        'POST',
        '/datos/' + cancelar,
        { motivo: 'Prueba de cancelación' },
        e.admin.token,
      );
      expect(await balance()).toBe(50000);
    } else {
      await post(rest + 'listo', e.dueno.token);
      const pago = 'repartidor/pedidos/' + id + '/pago-local';
      const l = await m.llamar('GET', '/datos/' + pago, undefined, rep.token);
      await post(pago, rep.token, {
        montoPagado: l.datos.montoEsperado,
        importeTicket: l.datos.subtotal,
        metodo: 'efectivo',
      });
      expect((await m.recoger(id, rep.token, e.dueno.token)).estado).toBe(200);
      expect((await m.entregar(id, rep.token)).estado).toBe(200);
      expect(
        await m.DB.prepare('SELECT estado FROM pedidos WHERE id=?').bind(id).first('estado'),
      ).toBe('entregado');
    }
    expect(await m.DB.prepare('SELECT count(*) n FROM pedidos').first('n')).toBe(1);
  },
);

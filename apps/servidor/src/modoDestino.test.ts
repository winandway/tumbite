import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { contarUsoDestino } from './modoDestino';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';

/**
 * C-MODO-DESTINO (BRE-6, 2 nov 2026), como «Driver Destinations» de Uber: el repartidor pone su
 * destino y, con un límite por país, solo recibe ofertas cuya entrega lo acerca. Se apaga al
 * llegar o a mano. Todos los países.
 */
afterEach(() => vi.unstubAllGlobals());

const CASA = { direccion: '900 Calle del Norte, Miami, FL', lat: 25.9, lng: -80.2 };
const AQUI = { lat: 25.771, lng: -80.191 };

async function escena() {
  vi.stubGlobal(
    'fetch',
    async () =>
      new Response(JSON.stringify({ id: 'pi_x', client_secret: 'pi_x_s' }), { status: 200 }),
  );
  const m = mundo({ STRIPE_SECRET_KEY: 'sk_test_x' });
  const dueno = await m.cuenta('restaurante');
  const admin = await m.cuenta('admin');
  const cliente = await m.cuenta('cliente', 'Ana Cliente');
  const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
  const rid = r.datos.restaurante.id as string;
  await m.llamar('PATCH', `/datos/admin/restaurantes/${rid}`, { estado: 'aprobado' }, admin.token);
  const plato = await m.llamar(
    'POST',
    '/datos/mi-restaurante/platos',
    { nombreEs: 'Cubano', precioCentavos: 1500 },
    dueno.token,
  );
  await m.abrir(dueno.token);
  const rep = await m.cuenta('repartidor', 'Dora Destino');
  await m.llamar('POST', '/datos/repartidor/conectar', { conectado: true, ...AQUI }, rep.token);
  /** Un pedido pagado y aceptado que se entrega en ese punto. */
  async function pedidoHacia(lat: number, lng: number) {
    const p = await m.llamar(
      'POST',
      '/datos/pedidos',
      {
        restauranteId: rid,
        lineas: [{ platoId: plato.datos.plato.id, cantidad: 1 }],
        propinaCentavos: 300,
        direccion: '300 Calle Prueba',
        lat,
        lng,
      },
      cliente.token,
    );
    const id = p.datos.pedidoId as string;
    await m.DB.prepare(
      "UPDATE pedidos SET estado = 'pagado', pagado_en = datetime('now'), stripe_pago = 'pi_1' WHERE id = ?",
    )
      .bind(id)
      .run();
    await m.llamar('POST', `/datos/restaurante/pedidos/${id}/aceptar`, { minutos: 5 }, dueno.token);
    return id;
  }
  const ofertas = async () =>
    (await m.llamar('GET', '/datos/repartidor/ofertas', undefined, rep.token)).datos.ofertas as {
      pedidoId?: string;
      id?: string;
    }[];
  const destino = (metodo: 'GET' | 'PUT' | 'DELETE', cuerpo?: unknown, token = rep.token) =>
    m.llamar(metodo, '/datos/repartidor/destino', cuerpo, token);
  return { m, rep, admin, cliente, pedidoHacia, ofertas, destino };
}

const idDe = (o: { pedidoId?: string; id?: string }) => o.pedidoId ?? o.id;

describe('modo destino del repartidor (C-MODO-DESTINO)', () => {
  it('apagado recibe todo; encendido solo lo que lo acerca a su destino', async () => {
    const e = await escena();
    expect((await e.destino('GET')).datos).toMatchObject({ activo: false, usosRestantes: 10 });
    const sur = await e.pedidoHacia(25.74, -80.2);
    // Con el modo encendido, el pedido que va al sur no le llega.
    const on = await e.destino('PUT', CASA);
    expect(on.estado).toBe(200);
    expect(on.datos).toMatchObject({ activo: true, usosRestantes: 10, direccion: CASA.direccion });
    expect((await e.ofertas()).map(idDe)).not.toContain(sur);
    // El que va hacia su casa, sí.
    const norte = await e.pedidoHacia(25.8, -80.2);
    expect((await e.ofertas()).map(idDe)).toContain(norte);
  });

  it('activar y apagar es gratis; solo la primera aceptación descuenta y el límite es por país', async () => {
    const e = await escena();
    const ajustar = (usosDestino: number, token = e.admin.token) =>
      e.m.llamar(
        'PUT',
        '/datos/admin/regreso/ajustes',
        {
          pais: 'US',
          kmMinimo: 25,
          anguloMaximo: 45,
          acercaMinimoKm: 5,
          extraRecogidaKm: 3,
          usosDestino,
        },
        token,
      );
    expect((await ajustar(1, e.rep.token)).estado).toBe(403);
    expect((await ajustar(1.5)).estado).toBe(400);
    expect((await ajustar(1)).estado).toBe(200);
    const lista = await e.m.llamar('GET', '/datos/admin/regreso/ajustes', undefined, e.admin.token);
    expect(lista.datos.paises).toContainEqual(
      expect.objectContaining({ pais: 'US', usosDestino: 1 }),
    );
    expect((await e.destino('PUT', CASA)).datos.usosRestantes).toBe(1);
    expect((await e.destino('DELETE')).datos.usosRestantes).toBe(1);
    expect((await e.destino('PUT', CASA)).datos.usosRestantes).toBe(1);
    const id = await e.pedidoHacia(25.8, -80.2);
    await e.ofertas();
    for (let i = 0; i < 2; i++) {
      expect(
        (await e.m.llamar('POST', '/datos/repartidor/ofertas/' + id + '/aceptar', {}, e.rep.token))
          .estado,
      ).toBe(200);
      expect((await e.destino('GET')).datos).toMatchObject({
        activo: true,
        usosHoy: 1,
        usosRestantes: 0,
      });
    }
    await e.destino('DELETE');
    expect((await e.destino('PUT', CASA)).estado).toBe(409);
    // Ayer no cuenta.
    await e.m.DB.prepare("UPDATE usos_modo_destino SET dia = '2020-01-01'").run();
    expect((await e.destino('PUT', CASA)).estado).toBe(200);
  });

  it('diez activaciones con aceptaciones concurrentes, una por activación y sin un undécimo uso', async () => {
    const e = await escena();
    for (let n = 1; n <= 10; n++) {
      expect((await e.destino('PUT', CASA)).estado).toBe(200);
      await Promise.all([contarUsoDestino(e.m.DB, e.rep.id), contarUsoDestino(e.m.DB, e.rep.id)]);
      await contarUsoDestino(e.m.DB, e.rep.id);
      expect((await e.destino('DELETE')).datos.usosRestantes).toBe(10 - n);
    }
    expect((await e.destino('PUT', CASA)).estado).toBe(409);
  });

  it('se apaga solo al llegar', async () => {
    const e = await escena();
    await e.destino('PUT', CASA);
    await e.m.envejecerGps('x');
    await e.m.ubicar(e.rep.token, { lat: 25.85, lng: -80.2 });
    expect((await e.destino('GET')).datos.activo).toBe(true);
    await e.m.DB.prepare(
      "UPDATE ubicaciones_recientes SET creado_en = datetime(creado_en, '-600 seconds')",
    ).run();
    // C-GPS-LIBRE-SIN-MUESTRAS: sin trabajo, el salto se compara con la ficha; el tiempo pasa también ahí.
    await e.m.DB.prepare(
      "UPDATE repartidores SET ubicacion_en = datetime(ubicacion_en, '-600 seconds')",
    ).run();
    await e.m.ubicar(e.rep.token, { lat: 25.9015, lng: -80.2 });
    expect((await e.destino('GET')).datos).toMatchObject({ activo: false, motivo: 'llegada' });
  });

  it('pide una dirección con coordenadas y solo lo usa un repartidor', async () => {
    const e = await escena();
    expect((await e.destino('PUT', { direccion: 'Casa', lat: 200, lng: 0 })).estado).toBe(400);
    expect((await e.destino('PUT', CASA, e.cliente.token)).estado).toBe(403);
  });

  it('la app de Driver usa la casilla de direcciones con sugerencias', () => {
    const raiz = join(__dirname, '..', '..', '..');
    const app = readFileSync(join(raiz, 'apps/repartidor/src/piezas/ModoDestino.tsx'), 'utf8');
    expect(app).toContain('CampoDireccion');
    expect(app).toContain('/datos/repartidor/destino');
    expect(readFileSync(join(raiz, 'apps/repartidor/src/Inicio.tsx'), 'utf8')).toContain(
      '<ModoDestino',
    );
  });
});

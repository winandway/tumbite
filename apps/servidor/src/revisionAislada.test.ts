import { afterEach, describe, expect, it, vi } from 'vitest';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import { MENSAJE_SOLO_REVISION } from './revisionAislada';

/**
 * C-REVISION-AISLADA (30 nov 2026, expediente de Apple): el restaurante de revisión de las tiendas
 * se ve sin cuenta y con la cuenta de revisión, pero no se vende a una cuenta normal: no sale en su
 * listado y su pedido se rechaza antes de llamar a Stripe. Todos los países.
 */
function stripeFalso() {
  const llamadas: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    llamadas.push(url);
    return new Response(JSON.stringify({ id: 'pi_test_1', client_secret: 'pi_test_1_secret_x' }), {
      status: 200,
    });
  });
  return llamadas;
}

async function escenario() {
  const m = mundo({ STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_PUBLISHABLE_KEY: 'pk_test_x' });
  const dueno = await m.cuenta('restaurante');
  const admin = await m.cuenta('admin');
  const normal = await m.cuenta('cliente');
  const revisor = await m.cuenta('cliente');
  await m.confirmarCorreo(revisor.id);
  await m.DB.prepare(
    "INSERT INTO revisores (correo, rol) SELECT correo, 'cliente' FROM usuarios WHERE id = ?",
  )
    .bind(revisor.id)
    .run();
  const r = await m.llamar(
    'PUT',
    '/datos/mi-restaurante',
    { ...RESTAURANTE_BASE, nombre: 'Divoox Review Kitchen' },
    dueno.token,
  );
  const rid = r.datos.restaurante.id as string;
  await m.llamar('PATCH', `/datos/admin/restaurantes/${rid}`, { estado: 'aprobado' }, admin.token);
  const p = await m.llamar(
    'POST',
    '/datos/mi-restaurante/platos',
    { nombreEs: 'Pizza', precioCentavos: 1400 },
    dueno.token,
  );
  await m.abrir(dueno.token);
  await m.DB.prepare('UPDATE restaurantes SET revision_sin_senal = 1 WHERE id = ?').bind(rid).run();
  const pedido = {
    restauranteId: rid,
    lineas: [{ platoId: p.datos.plato.id, cantidad: 1 }],
    propinaCentavos: 0,
    direccion: '200 Calle Prueba, Miami',
    lat: 25.78,
    lng: -80.2,
  };
  return { m, rid, normal, revisor, pedido };
}

const ids = (r: { datos: { restaurantes: { id: string }[] } }) =>
  r.datos.restaurantes.map((x) => x.id);
const LISTA = '/datos/restaurantes?lat=25.77&lng=-80.19';

describe('el restaurante de revisión no se vende a clientes reales', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sale sin cuenta y para la cuenta de revisión, no para una cuenta normal', async () => {
    const { m, rid, normal, revisor } = await escenario();
    expect(ids(await m.llamar('GET', LISTA))).toContain(rid);
    expect(ids(await m.llamar('GET', LISTA, undefined, revisor.token))).toContain(rid);
    expect(ids(await m.llamar('GET', LISTA, undefined, normal.token))).not.toContain(rid);
  });

  it('el pedido de una cuenta normal se rechaza antes de cobrar; el del revisor sigue', async () => {
    const llamadas = stripeFalso();
    const { m, normal, revisor, pedido } = await escenario();
    const malo = await m.llamar('POST', '/datos/pedidos', pedido, normal.token);
    expect(malo.estado).toBe(409);
    expect(MENSAJE_SOLO_REVISION).toContain('solo para la revisión');
    expect(malo.datos.error).toContain('only for app store review');
    expect(llamadas.some((u) => u.includes('stripe'))).toBe(false);
    const bueno = await m.llamar('POST', '/datos/pedidos', pedido, revisor.token);
    expect(bueno.estado).toBe(201);
  });

  it('un restaurante normal no cambia para nadie', async () => {
    const { m, rid, normal } = await escenario();
    await m.DB.prepare('UPDATE restaurantes SET revision_sin_senal = 0 WHERE id = ?')
      .bind(rid)
      .run();
    expect(ids(await m.llamar('GET', LISTA, undefined, normal.token))).toContain(rid);
  });
});

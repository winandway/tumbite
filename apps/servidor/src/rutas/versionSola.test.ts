import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import {
  TAREA_AVISO_VERSION,
  USUARIOS_PARA_VERSION_EN_TIENDA,
  subirVersionPorUso,
} from './versionesApp';
import { usarTransporteAvisos } from '../notificaciones';

/**
 * C-VERSION-SOLA (21 dic 2026): Driver 0.1.155 ya estaba en Google Play y el servidor seguía
 * diciendo «última 0.1.125», así que nadie veía el aviso ni la pantalla de actualizar. El reloj
 * sube solo la última (y en Driver la mínima) cuando la versión ya la usan varias personas.
 */
/**
 * Personas que ACTUALIZARON desde la tienda: su teléfono ya estaba registrado desde hace días.
 * Con `nuevas`, instalaciones de cero (como las de los revisores de Google). Devuelve las cuentas.
 */
async function conductores(
  m: ReturnType<typeof mundo>,
  cuantos: number,
  version: string,
  app = 'repartidor',
  { nuevas = false, nombre }: { nuevas?: boolean; nombre?: string } = {},
) {
  const cuentas: { id: string; token: string }[] = [];
  for (let i = 0; i < cuantos; i++) {
    const c = await m.cuenta(
      app === 'repartidor' ? 'repartidor' : app === 'restaurante' ? 'restaurante' : 'cliente',
      nombre,
    );
    const token = `ExponentPushToken[${version.replaceAll('.', 'x')}${app}${nuevas ? 'n' : ''}${i}${c.id.slice(0, 6)}]`;
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token, plataforma: 'android', idioma: 'es' },
      c.token,
      { 'x-tumbite-app': `${app}/${version} android` },
    );
    expect(r.estado).toBe(200);
    if (!nuevas)
      await m.DB.prepare(
        "UPDATE dispositivos SET creado_en = datetime('now', '-20 days') WHERE token = ?",
      )
        .bind(token)
        .run();
    cuentas.push({ id: c.id, token: c.token });
  }
  return cuentas;
}

const leer = async (m: ReturnType<typeof mundo>, app = 'repartidor') =>
  (await m.llamar('GET', `/datos/version-app/${app}?plataforma=android`)).datos as {
    ultima: string | null;
    minima: string | null;
  };

describe('C-VERSION-SOLA · la versión de la tienda se sube sola', () => {
  it('la versión que ya usan varias personas pasa a última y mínima de Driver', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: '0.1.125', minima: '0.1.115' },
      admin.token,
    );
    await conductores(m, 30, '0.1.128');
    await conductores(m, USUARIOS_PARA_VERSION_EN_TIENDA, '0.1.155');
    await subirVersionPorUso(m.DB);
    expect(await leer(m)).toMatchObject({ ultima: '0.1.155', minima: '0.1.155' });
  });

  it('con menos personas no cuenta (una prueba nuestra no obliga a nadie)', async () => {
    const m = mundo();
    await conductores(m, USUARIOS_PARA_VERSION_EN_TIENDA - 1, '0.1.160');
    await conductores(m, 8, '0.1.151');
    await subirVersionPorUso(m.DB);
    expect(await leer(m)).toMatchObject({ ultima: '0.1.151', minima: '0.1.151' });
  });

  it('nunca baja una versión puesta a mano', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: '0.1.160', minima: '0.1.150' },
      admin.token,
    );
    await conductores(m, 9, '0.1.155');
    expect(await subirVersionPorUso(m.DB)).toEqual([]);
    expect(await leer(m)).toMatchObject({ ultima: '0.1.160', minima: '0.1.150' });
  });

  // Richard (21 dic 2026): «tan pronto esté la aplicación disponible, ya la comiencen a descargar».
  it('con tres conductores ya la obliga; con dos (pueden ser nuestros celulares de prueba) no', async () => {
    expect(USUARIOS_PARA_VERSION_EN_TIENDA).toBe(3);
    const dos = mundo();
    await conductores(dos, 2, '0.1.160');
    await subirVersionPorUso(dos.DB);
    expect((await leer(dos))?.minima ?? null).not.toBe('0.1.160');
    const tres = mundo();
    await conductores(tres, 3, '0.1.160');
    await subirVersionPorUso(tres.DB);
    expect(await leer(tres)).toMatchObject({ ultima: '0.1.160', minima: '0.1.160' });
  });

  // 22 dic 2026: con Divoox 0.1.106 en revisión, la cuenta de revisión que le damos a Google y una
  // cuenta nueva ya la usaban en tres aparatos instalados de cero. Una tercera habría obligado a todos
  // a una versión que la tienda todavía no tenía.
  it('las instalaciones de cero (los revisores de Google) no cuentan', async () => {
    const m = mundo();
    await conductores(m, 8, '0.1.104', 'cliente');
    await conductores(m, 5, '0.1.106', 'cliente', { nuevas: true });
    await subirVersionPorUso(m.DB);
    expect(await leer(m, 'cliente')).toMatchObject({ ultima: '0.1.104', minima: '0.1.104' });
  });

  it('nuestras cuentas (la de revisión, soporte) no cuentan', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: '0.1.160', minima: '0.1.160' },
      admin.token,
    );
    const nuestras = await conductores(m, 4, '0.1.161');
    for (const [i, c] of nuestras.entries())
      await m.DB.prepare('UPDATE usuarios SET correo = ? WHERE id = ?')
        .bind(i % 2 ? `revision${i}@windoce.com` : `soporte${i}@DIVOOX.com`, c.id)
        .run();
    expect(await subirVersionPorUso(m.DB)).toEqual([]);
    expect(await leer(m)).toMatchObject({ ultima: '0.1.160', minima: '0.1.160' });
  });

  // Richard, 22 dic 2026: «eso es para las 3 aplicaciones… Después de 3 descargas debe de forzar a
  // todo el mundo».
  it('en Divoox y Merchant la mínima también sigue a la última', async () => {
    const m = mundo();
    await conductores(m, 6, '0.1.106', 'cliente');
    await conductores(m, 3, '0.1.38', 'restaurante');
    await subirVersionPorUso(m.DB);
    expect(await leer(m, 'cliente')).toMatchObject({ ultima: '0.1.106', minima: '0.1.106' });
    expect(await leer(m, 'restaurante')).toMatchObject({ ultima: '0.1.38', minima: '0.1.38' });
  });

  it('Divoox: con un pasajero atrasado en pleno viaje, la mínima espera a que termine', async () => {
    const m = mundo();
    await conductores(m, 4, '0.1.106', 'cliente');
    const [pasajero] = await conductores(m, 1, '0.1.101', 'cliente');
    const op = 'op-version-sola';
    await m.DB.prepare(
      "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES (?, 'carro', 'viaje_pasajero', ?, 'US-FL-MIAMI', 'buscando')",
    )
      .bind(op, pasajero!.id)
      .run();
    await subirVersionPorUso(m.DB);
    // La «última» sube (tarjeta y aviso), la mínima no: nadie queda cortado en pleno viaje.
    expect(await leer(m, 'cliente')).toMatchObject({ ultima: '0.1.106', minima: null });
    const r = await m.llamar('GET', '/datos/cliente/trabajo-en-curso', undefined, pasajero!.token);
    expect(r.datos).toEqual({ enCurso: true });
    await m.DB.prepare("UPDATE operaciones SET estado_general = 'terminada' WHERE id = ?")
      .bind(op)
      .run();
    await subirVersionPorUso(m.DB);
    expect(await leer(m, 'cliente')).toMatchObject({ ultima: '0.1.106', minima: '0.1.106' });
  });

  it('Divoox: un pasajero ya al día en pleno viaje no frena la mínima', async () => {
    const m = mundo();
    const [pasajero] = await conductores(m, 4, '0.1.106', 'cliente');
    await m.DB.prepare(
      "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES ('op-al-dia', 'carro', 'viaje_pasajero', ?, 'US-FL-MIAMI', 'buscando')",
    )
      .bind(pasajero!.id)
      .run();
    await subirVersionPorUso(m.DB);
    expect(await leer(m, 'cliente')).toMatchObject({ minima: '0.1.106' });
  });

  it('Merchant: con un pedido por atender en una app atrasada, la mínima espera', async () => {
    const m = mundo();
    await conductores(m, 3, '0.1.38', 'restaurante');
    const [dueno] = await conductores(m, 1, '0.1.37', 'restaurante');
    const cliente = await m.cuenta('cliente');
    await m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, estado) VALUES ('r-version', ?, 'Restaurante Versión', 'aprobado')",
    )
      .bind(dueno!.id)
      .run();
    await m.DB.prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, stripe_pago, pagado_en)
       VALUES ('p-version', ?, 'r-version', 'pagado', '[]', 1000, 0, 0, 0, 0, 1000, 0, 0, 0, 0, 0, 'basico', 'Dirección de prueba', 'pi_version', datetime('now'))`,
    )
      .bind(cliente.id)
      .run();
    await subirVersionPorUso(m.DB);
    expect(await leer(m, 'restaurante')).toMatchObject({ ultima: '0.1.38', minima: null });
    const r = await m.llamar('GET', '/datos/comercio/trabajo-en-curso', undefined, dueno!.token);
    expect(r.datos).toEqual({ enCurso: true });
    await m.DB.prepare("UPDATE pedidos SET estado = 'cancelado' WHERE id = 'p-version'").run();
    await subirVersionPorUso(m.DB);
    expect(await leer(m, 'restaurante')).toMatchObject({ minima: '0.1.38' });
  });

  it('la tarea del reloj la sube antes de avisar a los celulares', async () => {
    usarTransporteAvisos(async (_u, init) =>
      Response.json({
        data: (JSON.parse(String(init.body)) as unknown[]).map(() => ({ status: 'ok' })),
      }),
    );
    try {
      const m = mundo();
      await conductores(m, 6, '0.1.155');
      await conductores(m, 2, '0.1.128');
      expect(await TAREA_AVISO_VERSION.correr({} as never, m.DB)).toBe(2);
      expect(await leer(m)).toMatchObject({ ultima: '0.1.155', minima: '0.1.155' });
    } finally {
      usarTransporteAvisos(null);
    }
  });
});

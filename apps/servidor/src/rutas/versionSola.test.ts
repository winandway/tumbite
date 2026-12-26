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
    // Quien actualiza tenía antes otra versión en el MISMO teléfono.
    for (const v of nuevas ? [version] : ['0.1.1', version]) {
      const r = await m.llamar(
        'POST',
        '/datos/cuentas/dispositivo',
        { token, plataforma: 'android', idioma: 'es' },
        c.token,
        { 'x-tumbite-app': `${app}/${v} android` },
      );
      expect(r.estado).toBe(200);
    }
    cuentas.push({ id: c.id, token: c.token });
  }
  return cuentas;
}

/**
 * C-MINIMA-CON-AVISO (25 dic 2026): la mínima ya no sube en la misma pasada. Estas pruebas miran las
 * reglas de C-VERSION-SOLA, así que dejan pasar el plazo de aviso y a la gente actualizar (los teléfonos
 * atrasados dejan de contar como «usados en la última hora»). El plazo y la regla de la mitad tienen
 * sus propias pruebas en minimaConAviso.test.ts.
 */
async function subirTrasElPlazo(
  m: ReturnType<typeof mundo>,
  env?: Parameters<typeof subirVersionPorUso>[1],
) {
  await subirVersionPorUso(m.DB, env);
  await m.DB.batch([
    m.DB.prepare(
      "UPDATE versiones_app SET pendiente_desde = datetime('now', '-1 minute') WHERE pendiente IS NOT NULL",
    ),
    m.DB.prepare(
      `UPDATE dispositivos SET visto_en = datetime('now', '-90 minutes')
        WHERE EXISTS (SELECT 1 FROM versiones_app v WHERE v.app = dispositivos.app
                        AND v.pendiente IS NOT NULL AND v.pendiente <> dispositivos.version)`,
    ),
  ]);
  return subirVersionPorUso(m.DB, env);
}

const leer = async (m: ReturnType<typeof mundo>, app = 'repartidor') =>
  (await m.llamar('GET', `/datos/version-app/${app}?plataforma=android`)).datos as {
    ultima: string | null;
    minima: string | null;
    pendiente?: { version: string; desde: string } | null;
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
    await subirTrasElPlazo(m);
    expect(await leer(m)).toMatchObject({ ultima: '0.1.155', minima: '0.1.155' });
  });

  it('con menos personas no cuenta (una prueba nuestra no obliga a nadie)', async () => {
    const m = mundo();
    await conductores(m, USUARIOS_PARA_VERSION_EN_TIENDA - 1, '0.1.160');
    await conductores(m, 8, '0.1.151');
    await subirTrasElPlazo(m);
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
    expect(await subirTrasElPlazo(m)).toEqual([]);
    expect(await leer(m)).toMatchObject({ ultima: '0.1.160', minima: '0.1.150' });
  });

  // Richard (21 dic 2026): «tan pronto esté la aplicación disponible, ya la comiencen a descargar».
  it('con tres conductores ya la obliga; con dos (pueden ser nuestros celulares de prueba) no', async () => {
    expect(USUARIOS_PARA_VERSION_EN_TIENDA).toBe(3);
    const dos = mundo();
    await conductores(dos, 2, '0.1.160');
    await subirTrasElPlazo(dos);
    expect((await leer(dos))?.minima ?? null).not.toBe('0.1.160');
    const tres = mundo();
    await conductores(tres, 3, '0.1.160');
    await subirTrasElPlazo(tres);
    expect(await leer(tres)).toMatchObject({ ultima: '0.1.160', minima: '0.1.160' });
  });

  // 22 dic 2026: con Divoox 0.1.106 en revisión, la cuenta de revisión que le damos a Google y una
  // cuenta nueva ya la usaban en tres aparatos instalados de cero. Una tercera habría obligado a todos
  // a una versión que la tienda todavía no tenía.
  it('las instalaciones de cero (los revisores de Google) no cuentan', async () => {
    const m = mundo();
    await conductores(m, 8, '0.1.104', 'cliente');
    await conductores(m, 5, '0.1.106', 'cliente', { nuevas: true });
    await subirTrasElPlazo(m);
    expect(await leer(m, 'cliente')).toMatchObject({ ultima: '0.1.104', minima: '0.1.104' });
  });

  // Revisor de calidad, 22 dic 2026: «un día registrado» no basta, el revisor vuelve a abrir la app.
  it('una instalación de cero que se vuelve a abrir días después tampoco cuenta', async () => {
    const m = mundo();
    await conductores(m, 4, '0.1.107', 'cliente', { nuevas: true });
    await m.DB.prepare(
      "UPDATE dispositivos SET creado_en = datetime('now', '-3 days') WHERE version = '0.1.107'",
    ).run();
    expect(await subirTrasElPlazo(m)).toEqual([]);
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
    expect(await subirTrasElPlazo(m)).toEqual([]);
    expect(await leer(m)).toMatchObject({ ultima: '0.1.160', minima: '0.1.160' });
  });

  // Richard, 22 dic 2026: «eso es para las 3 aplicaciones… Después de 3 descargas debe de forzar a
  // todo el mundo».
  it('en Divoox y Merchant la mínima también sigue a la última', async () => {
    const m = mundo();
    await conductores(m, 6, '0.1.106', 'cliente');
    await conductores(m, 3, '0.1.38', 'restaurante');
    await subirTrasElPlazo(m);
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
    await subirTrasElPlazo(m);
    // La «última» sube (tarjeta y aviso), la mínima no: nadie queda cortado en pleno viaje.
    expect(await leer(m, 'cliente')).toMatchObject({ ultima: '0.1.106', minima: null });
    const r = await m.llamar('GET', '/datos/cliente/trabajo-en-curso', undefined, pasajero!.token);
    expect(r.datos).toEqual({ enCurso: true });
    await m.DB.prepare("UPDATE operaciones SET estado_general = 'terminada' WHERE id = ?")
      .bind(op)
      .run();
    await subirTrasElPlazo(m);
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
    await subirTrasElPlazo(m);
    expect(await leer(m, 'cliente')).toMatchObject({ minima: '0.1.106' });
  });

  // Revisor de calidad, 22 dic 2026: quien no dio permiso de avisos no tiene teléfono registrado.
  it('Divoox: un pasajero en pleno viaje del que no se sabe la versión frena la mínima', async () => {
    const m = mundo();
    await conductores(m, 4, '0.1.106', 'cliente');
    const pasajero = await m.cuenta('cliente');
    await m.DB.prepare(
      "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES ('op-sin-telefono', 'carro', 'viaje_pasajero', ?, 'US-FL-MIAMI', 'buscando')",
    )
      .bind(pasajero.id)
      .run();
    await subirTrasElPlazo(m);
    expect(await leer(m, 'cliente')).toMatchObject({ ultima: '0.1.106', minima: null });
    // Pidió con la versión al día (se anota al pedir, aunque no tenga avisos): ya no frena.
    await m.llamar('POST', '/datos/viajes', {}, pasajero.token, {
      'x-tumbite-app': 'cliente/0.1.106 android',
    });
    await subirTrasElPlazo(m);
    expect(await leer(m, 'cliente')).toMatchObject({ minima: '0.1.106' });
  });

  it('Divoox: quien pidió desde la web (sin cabecera de versión) no frena la mínima', async () => {
    const m = mundo();
    await conductores(m, 4, '0.1.106', 'cliente');
    const web = await m.cuenta('cliente');
    await m.DB.prepare(
      "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES ('op-web', 'carro', 'viaje_pasajero', ?, 'US-FL-MIAMI', 'buscando')",
    )
      .bind(web.id)
      .run();
    await m.llamar('POST', '/datos/pedidos', {}, web.token);
    await subirTrasElPlazo(m);
    expect(await leer(m, 'cliente')).toMatchObject({ minima: '0.1.106' });
  });

  it('Divoox: lo abandonado no frena (un pago de hace dos horas, un programado de enero)', async () => {
    const m = mundo();
    await conductores(m, 4, '0.1.106', 'cliente');
    const [pasajero] = await conductores(m, 1, '0.1.101', 'cliente');
    await m.DB.prepare(
      "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general, actualizado_en) VALUES ('op-abandonada', 'carro', 'viaje_pasajero', ?, 'US-FL-MIAMI', 'pago_pendiente', datetime('now', '-2 hours'))",
    )
      .bind(pasajero!.id)
      .run();
    await m.DB.exec('PRAGMA foreign_keys = OFF');
    await m.DB.prepare(
      "INSERT INTO viajes_programados (id, cliente_id, cotizacion_id, servicio_id, zona_id, programado_para, metodo_pago) VALUES ('vp-enero', ?, 'cot-vieja', 'carro', 'US-FL-MIAMI', '2026-01-10 12:00:00', 'efectivo')",
    )
      .bind(pasajero!.id)
      .run();
    await subirTrasElPlazo(m);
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
    await subirTrasElPlazo(m);
    expect(await leer(m, 'restaurante')).toMatchObject({ ultima: '0.1.38', minima: null });
    const r = await m.llamar('GET', '/datos/comercio/trabajo-en-curso', undefined, dueno!.token);
    expect(r.datos).toEqual({ enCurso: true });
    await m.DB.prepare("UPDATE pedidos SET estado = 'cancelado' WHERE id = 'p-version'").run();
    await subirTrasElPlazo(m);
    expect(await leer(m, 'restaurante')).toMatchObject({ minima: '0.1.38' });
  });

  it('las cuentas de prueba del equipo no cuentan', async () => {
    const m = mundo();
    const prueba = await conductores(m, 4, '0.1.107', 'cliente');
    for (const [i, c] of prueba.entries())
      await m.DB.prepare(
        i < 2
          ? 'UPDATE usuarios SET es_prueba = 1 WHERE id = ?'
          : `UPDATE usuarios SET correo = 'soporte.prueba${i}@prueba.invalid' WHERE id = ?`,
      )
        .bind(c.id)
        .run();
    expect(await subirTrasElPlazo(m)).toEqual([]);
  });

  // Gerencia, 22 dic 2026: Divoox estaba en última 0.1.104 y mínima vacía. Sin versión nueva, la
  // mínima tiene que subir igual hasta la última vigente (ya publicada).
  it('sin versión nueva, la mínima sube hasta la última vigente', async () => {
    const m = mundo();
    await m.DB.prepare(
      "INSERT INTO versiones_app (app, ultima, minima, actualizado_por) VALUES ('cliente', '0.1.104', NULL, NULL), ('restaurante', '0.1.37', NULL, NULL)",
    ).run();
    await subirTrasElPlazo(m);
    expect(await leer(m, 'cliente')).toMatchObject({ ultima: '0.1.104', minima: '0.1.104' });
    expect(await leer(m, 'restaurante')).toMatchObject({ ultima: '0.1.37', minima: '0.1.37' });
  });

  it('una mínima puesta a mano por el equipo se respeta si no hay versión más nueva', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'cliente', ultima: '0.1.104', minima: '0.1.100' },
      admin.token,
    );
    expect(await subirTrasElPlazo(m)).toEqual([]);
    expect(await leer(m, 'cliente')).toMatchObject({ minima: '0.1.100' });
  });

  // C-MINIMA-CON-AVISO (26 dic 2026): Driver quedó con la mínima puesta a mano por debajo de la última
  // y el reloj no anunciaba nada. «Volver al automático» le devuelve el mando: anuncia con plazo, y
  // la mínima NO sube en ese momento.
  it('«Volver al automático»: el reloj anuncia la última con plazo y no corta a nadie al instante', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: '0.1.197', minima: '0.1.188' },
      admin.token,
    );
    const fila = () =>
      m.DB.prepare(
        "SELECT minima, pendiente, pendiente_desde > datetime('now', '+7 hours') AS con_plazo FROM versiones_app WHERE app = 'repartidor'",
      ).first();
    // A mano: pase lo que pase, el reloj no anuncia ni sube.
    await subirVersionPorUso(m.DB, {} as never);
    expect(await fila()).toMatchObject({ minima: '0.1.188', pendiente: null });
    const ver = async () =>
      (await m.llamar('GET', '/datos/admin/versiones-app', undefined, admin.token)).datos.apps.find(
        (a: { app: string }) => a.app === 'repartidor',
      );
    expect(await ver()).toMatchObject({ aMano: true, pendiente: null });
    // Solo el equipo.
    const otro = await m.cuenta('cliente', 'Cliente Prueba');
    expect(
      (
        await m.llamar(
          'POST',
          '/datos/admin/versiones-app/automatico',
          { app: 'repartidor' },
          otro.token,
        )
      ).estado,
    ).toBe(403);
    const r = await m.llamar(
      'POST',
      '/datos/admin/versiones-app/automatico',
      { app: 'repartidor' },
      admin.token,
    );
    expect(r.estado).toBe(200);
    // El botón no cambia ninguna versión.
    expect(await fila()).toMatchObject({ minima: '0.1.188', pendiente: null });
    await subirVersionPorUso(m.DB, {} as never);
    // Anunciada con sus ocho horas; la mínima sigue donde estaba.
    expect(await fila()).toMatchObject({ minima: '0.1.188', pendiente: '0.1.197', con_plazo: 1 });
    expect(await ver()).toMatchObject({ aMano: false, pendiente: '0.1.197' });
  });

  // Gerencia, 22 dic 2026: con la app vieja abierta (solo pregunta la versión al abrirse o al volver,
  // y la ruta pública tiene cinco minutos de caché) alguien podía pedir justo después de la subida.
  it('una Divoox por debajo de la mínima no pide un viaje ni un pedido NUEVO', async () => {
    const m = mundo();
    await m.DB.prepare(
      "INSERT INTO versiones_app (app, ultima, minima, actualizado_por) VALUES ('cliente', '0.1.104', '0.1.104', NULL)",
    ).run();
    const cliente = await m.cuenta('cliente');
    for (const ruta of ['/datos/viajes', '/datos/pedidos']) {
      // La app vieja manda su idioma en `x-idioma` (api.ts de la 0.1.106, c951c6a).
      const vieja = await m.llamar('POST', ruta, {}, cliente.token, {
        'x-tumbite-app': 'cliente/0.1.101 android',
        'x-idioma': 'es',
      });
      expect(vieja.estado, ruta).toBe(426);
      expect(vieja.datos.codigo, ruta).toBe('actualizar_app');
      // La app vieja no conoce el código: muestra el texto del servidor tal cual (carrito, PedirMoto,
      // ConfirmarMismaRuta enseñan ErrorApi.message). Tiene que ser claro, nunca un código.
      expect(vieja.datos.error, ruta).toBe(
        'Actualiza Divoox en Google Play para pedir tu viaje o tu pedido. Tu cuenta y tu saldo se quedan igual.',
      );
      const ingles = await m.llamar('POST', ruta, {}, cliente.token, {
        'x-tumbite-app': 'cliente/0.1.101 android',
        'x-idioma': 'en',
      });
      expect(ingles.datos.error, ruta).toBe(
        'Update Divoox on Google Play to request your ride or place your order. Your account and balance stay the same.',
      );
      // Al día, en iPhone (la mínima de Google Play no rige) o en la web: pasa (aquí falla después
      // por el cuerpo vacío, nunca por la versión).
      for (const app of ['cliente/0.1.104 android', 'cliente/0.1.0 ios', 'cliente/0.1.0 web']) {
        const r = await m.llamar('POST', ruta, {}, cliente.token, { 'x-tumbite-app': app });
        expect(r.estado, `${ruta} ${app}`).not.toBe(426);
      }
    }
  });

  it('si en 24 horas no hubo un momento seguro, avisa al equipo sin forzar el corte', async () => {
    const m = mundo();
    await m.DB.prepare(
      "INSERT INTO versiones_app (app, ultima, minima, actualizado_por, actualizado_en) VALUES ('cliente', '0.1.104', NULL, NULL, datetime('now', '-25 hours'))",
    ).run();
    const [pasajero] = await conductores(m, 1, '0.1.101', 'cliente');
    // La mayoría ya actualizó (C-MINIMA-CON-AVISO): lo único que frena aquí es el viaje en curso.
    await conductores(m, 2, '0.1.104', 'cliente');
    await m.DB.prepare(
      "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES ('op-trabada', 'carro', 'viaje_pasajero', ?, 'US-FL-MIAMI', 'en_curso')",
    )
      .bind(pasajero!.id)
      .run()
      .catch(async () =>
        m.DB.prepare(
          "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES ('op-trabada', 'carro', 'viaje_pasajero', ?, 'US-FL-MIAMI', 'buscando')",
        )
          .bind(pasajero!.id)
          .run(),
      );
    const estado = async () =>
      (
        await m.DB.prepare(
          "SELECT estado FROM alertas_canario WHERE pieza = 'version_minima_cliente'",
        ).first<{ estado: string }>()
      )?.estado;
    await subirTrasElPlazo(m, {} as never);
    expect(await leer(m, 'cliente')).toMatchObject({ minima: null });
    // Recién cumplido el plazo todavía no es alarma: lo es a las 24 horas sin un momento seguro.
    expect(await estado()).not.toBe('error');
    await m.DB.prepare(
      "UPDATE versiones_app SET pendiente_desde = datetime('now', '-25 hours') WHERE app = 'cliente'",
    ).run();
    await subirVersionPorUso(m.DB, {} as never);
    expect(await leer(m, 'cliente')).toMatchObject({ minima: null });
    expect(await estado()).toBe('error');
    await m.DB.prepare(
      "UPDATE operaciones SET estado_general = 'cancelada' WHERE id = 'op-trabada'",
    ).run();
    await subirTrasElPlazo(m, {} as never);
    expect(await leer(m, 'cliente')).toMatchObject({ minima: '0.1.104' });
    expect(await estado()).toBe('ok');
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
      // C-MINIMA-CON-AVISO: la última al instante; la mínima queda pendiente con su plazo.
      expect(await leer(m)).toMatchObject({
        ultima: '0.1.155',
        minima: null,
        pendiente: { version: '0.1.155' },
      });
    } finally {
      usarTransporteAvisos(null);
    }
  });
});

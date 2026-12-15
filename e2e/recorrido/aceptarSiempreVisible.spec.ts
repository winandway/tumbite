import { mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { type Page, expect, test } from './fixtures';
import { esperarOferta } from './esperarOferta';
import { sqlLocal } from './sqlLocal';

/**
 * C-ACEPTAR-SIEMPRE-VISIBLE (14 dic 2026, Richard por Gerencia) — todos los países. Conductores con
 * celular de pantalla chica: cuando suena la carrera, «Aceptar» queda muy abajo, casi escondido, y
 * tienen que bajar para verlo. Sus palabras: «que mantengamos el mismo diseño, pero que cuando repique
 * la carrera, que salga… en el medio del teléfono, que sea especial para darle con el dedo».
 *
 * La oferta de carrera (la que más ocupa: carro, pago en efectivo, cobro en mano) en Divoox Driver web,
 * a 320×568, 360×640 y 375×667, y a 320×568 y 375×667 con letra grande (zoom de 130 %, como la letra
 * más grande de Android). En todos:
 *  - el orden es el que pidió Richard: «Ganas $X», JUSTO DEBAJO «Aceptar», y después la recogida y el
 *    destino; «Aceptar» nunca baja del 60 % de la tarjeta («no puede quedar tan escondido abajo»);
 *  - «Aceptar» está entero dentro de la pantalla, sin bajar, y es lo que recibe el toque en su centro;
 *  - no queda pegado al borde de abajo (al menos 16 px: la barra de gestos del iPhone);
 *  - está en el medio de la pantalla (entre el 20 % y el 68 % del alto);
 *  - es grande (al menos 52 px de alto y casi todo el ancho de la tarjeta).
 * Las fotos quedan en Documentos › Entregas › Divoox › aceptar-siempre-visible › <FASE> (antes/despues).
 * Prueba vista en ROJO antes del arreglo.
 */
const RAIZ = join(__dirname, '..', '..');
const STAGING = Boolean(process.env.RECORRIDO_URL);
test.skip(STAGING, 'solo en esta computadora');
const DATOS = STAGING
  ? null
  : (JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8')) as {
      url: string;
      clave: string;
    });
const FASE = process.env.FASE ?? 'despues';
const ENTREGA = join(homedir(), 'Documents', 'Entregas', 'Divoox', 'aceptar-siempre-visible', FASE);

const TAMANOS = [
  { nombre: '320x568', width: 320, height: 568, zoom: 1 },
  { nombre: '360x640', width: 360, height: 640, zoom: 1 },
  { nombre: '375x667', width: 375, height: 667, zoom: 1 },
  { nombre: '320x568-letra-grande', width: 320, height: 568, zoom: 1.3 },
  { nombre: '375x667-letra-grande', width: 375, height: 667, zoom: 1.3 },
] as const;

const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Plaza Central' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Avenida Principal 120' };
const sql = sqlLocal;
const REQUISITOS_CARRO = `INSERT OR IGNORE INTO servicio_requisitos (servicio_id, requisito, obligatorio) VALUES
  ('carro', 'identidad', 1), ('carro', 'antecedentes_pasajeros', 1), ('carro', 'historial_manejo', 1),
  ('carro', 'licencia', 1), ('carro', 'edad_minima_21', 1), ('carro', 'seguro_pasajeros', 1),
  ('carro', 'inspeccion_vehiculo', 1)`;

/**
 * Los viajes que pide esta prueba. Al terminar cada caso el pasajero los cancela (como en la app):
 * si quedaran buscando conductor, la prueba siguiente recibiría primero esa oferta vieja y la suya
 * chocaría (así falló la nube el 15 dic: «oferta-viaje» no llegaba y Carro respondía 409).
 */
const viajesDeEstaPrueba: { op: string; token: string }[] = [];

test.afterEach(async ({ request }) => {
  for (const v of viajesDeEstaPrueba.splice(0)) {
    // La misma clave que manda la app; si la cancelación falla, la prueba lo dice (nada en silencio).
    const r = await request.post(`${DATOS?.url ?? ''}/datos/viajes/${v.op}/cancelar`, {
      headers: { authorization: `Bearer ${v.token}`, 'idempotency-key': `limpieza-${v.op}` },
    });
    expect(r.ok(), await r.text()).toBe(true);
  }
});

test.afterAll(() => {
  if (STAGING) return;
  sql(REQUISITOS_CARRO);
  sql(`UPDATE servicios_zona SET estado = 'proximamente' WHERE servicio_id = 'carro'`);
  sql(`UPDATE servicios SET estado = 'proximamente' WHERE id = 'carro'`);
  sql(`DELETE FROM servicios_implementados WHERE servicio_id = 'carro'`);
});

/** Dónde queda «Aceptar» en la pantalla (en píxeles de la pantalla, con el zoom aplicado). */
async function cajaAceptar(p: Page) {
  return p.evaluate(() => {
    const b = document.querySelector('[data-testid="oferta-aceptar"]');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    const tarjeta = document.querySelector('[data-testid="oferta-viaje"]')?.getBoundingClientRect();
    const caja = (id: string) =>
      document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect() ?? null;
    const ganas = caja('oferta-viaje-ganancia');
    const ruta = caja('oferta-viaje-paradas-y-ruta');
    const tocado = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      top: r.top,
      bottom: r.bottom,
      height: r.height,
      width: r.width,
      anchoTarjeta: tarjeta?.width ?? 0,
      mitadTarjeta: tarjeta ? tarjeta.top + tarjeta.height * 0.6 : 0,
      finGanas: ganas?.bottom ?? null,
      inicioRuta: ruta?.top ?? null,
      alto: window.innerHeight,
      recibeElToque: Boolean(tocado && b.contains(tocado)),
    };
  });
}

for (const t of TAMANOS)
  test(`C-ACEPTAR-SIEMPRE-VISIBLE: «Aceptar» a la vista y a la altura del pulgar (${t.nombre})`, async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
    const id = `${Date.now().toString(36)}${t.nombre.replace(/\W/g, '')}`;
    let ip = 0;
    const cuenta = async (rol: string, nombre: string) => {
      const r = await request.post('/datos/cuentas/registro', {
        headers: { 'cf-connecting-ip': `10.97.${Math.floor(Math.random() * 250)}.${++ip}` },
        data: {
          nombre,
          correo: `aceptar.${rol}.${id}@recorrido.test`,
          clave: DATOS!.clave,
          rol: rol === 'admin' ? 'cliente' : rol,
        },
      });
      expect(r.ok(), await r.text()).toBe(true);
      return (await r.json()) as { token: string; usuario: { id: string } };
    };
    const h = (tk: string) => ({ authorization: `Bearer ${tk}` });
    const admin = await cuenta('admin', 'Soporte Aceptar');
    sql(`UPDATE usuarios SET rol = 'admin' WHERE id = '${admin.usuario.id}'`);
    sql(REQUISITOS_CARRO);
    sql(
      `INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES ('carro', 1)`,
    );
    sql(`UPDATE servicios SET estado = 'disponible' WHERE id = 'carro'`);
    sql(
      `UPDATE servicios_zona SET estado = 'disponible' WHERE servicio_id = 'carro' AND zona_id = 'US-FL-MIAMI'`,
    );
    const tarifa = await request.post('/datos/admin/viajes/tarifas', {
      headers: h(admin.token),
      data: {
        servicio: 'carro',
        zona: 'US-FL-MIAMI',
        tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
        dePrueba: true,
        motivo: 'Tarifa de prueba',
      },
    });
    expect(tarifa.ok(), await tarifa.text()).toBe(true);
    const cond = await cuenta('repartidor', 'Ana López');
    const c = cond.usuario.id;
    const v = `veh-aceptar-${id}`;
    sql(`UPDATE repartidores SET conectado = 0 WHERE conectado = 1 AND zona_id = 'US-FL-MIAMI'`);
    sql(`DELETE FROM servicio_requisitos WHERE servicio_id = 'carro'`);
    sql(`INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES ('${c}', 1, ${ORIGEN.lat}, ${ORIGEN.lng}, datetime('now'), 'US-FL-MIAMI')
       ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, lat = excluded.lat, lng = excluded.lng, ubicacion_en = excluded.ubicacion_en, zona_id = excluded.zona_id`);
    sql(`INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, anio, plazas, estado)
       VALUES ('${v}', '${c}', 'carro', 'Toyota', 'Corolla', 'Gris', 'A${Math.random().toString(36).slice(2, 8).toUpperCase()}', 'FL', 2022, 4, 'aprobado')`);
    for (const d of ['registro', 'seguro'])
      sql(
        `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, vence_en) VALUES ('doc-${d}-${id}', '${v}', '${d}', 'doc', 'aprobado', datetime('now', '+1 year'))`,
      );
    sql(`UPDATE repartidores SET vehiculo_activo_id = '${v}' WHERE usuario_id = '${c}'`);
    sql(
      `INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en) VALUES ('${c}', 'carro', 'aprobada', '${admin.usuario.id}', datetime('now'))`,
    );
    sql(
      `INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES ('${c}', 'carro', 1)`,
    );

    const ctx = await browser.newContext({
      viewport: { width: t.width, height: t.height },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      locale: 'es-US',
      baseURL: DATOS!.url,
      geolocation: { latitude: ORIGEN.lat, longitude: ORIGEN.lng },
      permissions: ['geolocation'],
    });
    await ctx.addInitScript(
      ([pase, uid]) => {
        localStorage.setItem('tumbite.idioma', 'es');
        localStorage.setItem('tumbite.sesion', pase as string);
        localStorage.setItem(`divoox.permisos.${uid as string}`, '1');
      },
      [cond.token, c] as const,
    );
    const p = await ctx.newPage();
    await p.goto('/driver');
    await expect(p.getByTestId('driver-estado-conectado')).toBeVisible({ timeout: 30_000 });
    // Letra grande del sistema: todo se ve más grande y cabe menos en la pantalla.
    if (t.zoom !== 1)
      await p.evaluate((z) => {
        document.documentElement.style.zoom = String(z);
      }, t.zoom);

    const cli = await cuenta('cliente', 'Pasajera Prueba');
    const cot = await request.post('/datos/viajes/cotizar', {
      headers: h(cli.token),
      data: { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
    });
    expect(cot.ok(), await cot.text()).toBe(true);
    const cotizacion = ((await cot.json()) as { cotizacion: { id: string } }).cotizacion;
    const pedido = await request.post('/datos/viajes', {
      headers: h(cli.token),
      data: { cotizacionId: cotizacion.id, metodoPago: 'efectivo' },
    });
    expect(pedido.ok(), await pedido.text()).toBe(true);
    const viajeId = ((await pedido.json()) as { viaje: { id: string } }).viaje.id;
    viajesDeEstaPrueba.push({ op: viajeId, token: cli.token });
    await esperarOferta(p, viajeId, c);
    await p.evaluate(() => document.fonts.ready.then(() => true));
    await p.waitForTimeout(1000);
    mkdirSync(ENTREGA, { recursive: true });
    await p.screenshot({ path: join(ENTREGA, `oferta-${t.nombre}.png`) });

    const b = await cajaAceptar(p);
    expect(b, '«Aceptar» no está en la hoja').not.toBeNull();
    // Entero dentro de la pantalla, sin bajar, y con aire sobre la barra de gestos.
    expect(b!.top, `«Aceptar» empieza fuera de la pantalla a ${t.nombre}`).toBeGreaterThanOrEqual(
      0,
    );
    expect(
      b!.bottom,
      `«Aceptar» queda fuera o pegado al borde de abajo a ${t.nombre}`,
    ).toBeLessThanOrEqual(b!.alto - 16);
    expect(b!.recibeElToque, `«Aceptar» está tapado a ${t.nombre}`).toBe(true);
    // En el medio de la pantalla (C-ACEPTAR-CENTRO-VERDE): ni pegado arriba ni escondido abajo.
    const centro = (b!.top + b!.bottom) / 2;
    expect(centro, `«Aceptar» pegado arriba a ${t.nombre}`).toBeGreaterThanOrEqual(b!.alto * 0.2);
    expect(centro, `«Aceptar» muy abajo a ${t.nombre}`).toBeLessThanOrEqual(b!.alto * 0.68);
    // El orden de Richard: «Ganas» → «Aceptar» justo debajo → la recogida y el destino.
    expect(b!.finGanas, '«Ganas» no está en la oferta').not.toBeNull();
    expect(b!.top, `«Aceptar» no va debajo de «Ganas» a ${t.nombre}`).toBeGreaterThanOrEqual(
      b!.finGanas!,
    );
    expect(
      b!.top - b!.finGanas!,
      `«Aceptar» no va JUSTO debajo de «Ganas» a ${t.nombre}`,
    ).toBeLessThanOrEqual(40);
    if (b!.inicioRuta != null)
      expect(b!.bottom, `la ruta va antes que «Aceptar» a ${t.nombre}`).toBeLessThanOrEqual(
        b!.inicioRuta,
      );
    // Nunca baja del 60 % de la tarjeta (con letra grande la tarjeta se llena y queda en el medio).
    expect(
      (b!.top + b!.bottom) / 2,
      `«Aceptar» muy abajo en la tarjeta a ${t.nombre}`,
    ).toBeLessThanOrEqual(b!.mitadTarjeta + 1);
    // Grande: alto de pulgar y casi todo el ancho de la tarjeta.
    expect(b!.height, `«Aceptar» muy chico a ${t.nombre}`).toBeGreaterThanOrEqual(52);
    expect(b!.width).toBeGreaterThanOrEqual(b!.anchoTarjeta * 0.75);
    await ctx.close();
  });

import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deslizar } from './deslizar';
import { devices, expect, test } from './fixtures';
import { sqlLocal } from './sqlLocal';

/**
 * C-LLEGUE-LEJOS-HONESTO (17 dic 2026): el conductor toca «Llegué» a unos 600 m del punto. En Driver se
 * le pregunta «Estás a … del punto. ¿Llegaste?»; al pasajero NO se le dice que llegó ni que se cobra la
 * espera: ve «Tu conductor dice que llegó · está a …» y «Ya lo veo»; al confirmar, corre la espera.
 * Con CAPTURAS=1 guarda las capturas de la guía de Docs (español e inglés).
 */
const RAIZ = join(__dirname, '..', '..');
const STAGING = Boolean(process.env.RECORRIDO_URL);
const DATOS = STAGING
  ? null
  : (JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8')) as {
      url: string;
      clave: string;
    });
test.skip(STAGING, 'solo en esta computadora');

const sql = sqlLocal;

// SIG-8: la prueba quita los requisitos de Carro para habilitar al conductor sin documentos reales;
// se devuelven los de fábrica (schema.sql) antes de encenderlo y al terminar. Sin esto, una segunda
// corrida contra la misma base no podía encenderlo (la base exige el piso de pasajeros).
const REQUISITOS_CARRO = `INSERT OR IGNORE INTO servicio_requisitos (servicio_id, requisito, obligatorio) VALUES
  ('carro', 'identidad', 1), ('carro', 'antecedentes_pasajeros', 1), ('carro', 'historial_manejo', 1),
  ('carro', 'licencia', 1), ('carro', 'edad_minima_21', 1), ('carro', 'seguro_pasajeros', 1),
  ('carro', 'inspeccion_vehiculo', 1)`;

// Al terminar, carro queda como estaba (apagado): los demás recorridos esperan verlo «en construcción».
test.afterAll(() => {
  if (STAGING) return;
  sql(REQUISITOS_CARRO);
  sql(`UPDATE servicios_zona SET estado = 'proximamente' WHERE servicio_id = 'carro'`);
  sql(`UPDATE servicios SET estado = 'proximamente' WHERE id = 'carro'`);
  sql(`DELETE FROM servicios_implementados WHERE servicio_id = 'carro'`);
});

const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: '100 SE 2nd St, Miami' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: '1000 Collins Ave, Miami Beach' };
/** Unos 600 m al norte de la recogida. */
const A_600_M = { lat: ORIGEN.lat + 0.0054, lng: ORIGEN.lng };

test('«Llegué» lejos: Driver pregunta y el pasajero no ve «llegó» ni la espera (es y en)', async ({
  browser,
  request,
}) => {
  test.setTimeout(180_000);
  const id = Date.now().toString(36);
  let ip = 0;
  const cuenta = async (rol: string, nombre: string) => {
    const r = await request.post('/datos/cuentas/registro', {
      headers: { 'cf-connecting-ip': `10.95.${Math.floor(Math.random() * 250)}.${++ip}` },
      data: {
        nombre,
        correo: `carro.${rol}.${id}@recorrido.test`,
        clave: DATOS!.clave,
        rol: rol === 'admin' ? 'cliente' : rol,
      },
    });
    expect(r.ok(), await r.text()).toBe(true);
    return (await r.json()) as { token: string; usuario: { id: string } };
  };
  const h = (t: string) => ({ authorization: `Bearer ${t}` });
  const admin = await cuenta('admin', 'Soporte Carro');
  sql(`UPDATE usuarios SET rol = 'admin' WHERE id = '${admin.usuario.id}'`);
  sql(REQUISITOS_CARRO);
  sql(`INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES ('carro', 1)`);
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
  const cond = await cuenta('repartidor', 'Conductor Carro');
  const c = cond.usuario.id;
  const v = `veh-carro-${id}`;
  // C-RECORRIDO-NO-PISA: solo Miami, donde corre; no desconecta a quien prueba en otra ciudad.
  sql(`UPDATE repartidores SET conectado = 0 WHERE conectado = 1 AND zona_id = 'US-FL-MIAMI'`);
  sql(`DELETE FROM servicio_requisitos WHERE servicio_id = 'carro'`);
  sql(`INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES ('${c}', 1, ${ORIGEN.lat}, ${ORIGEN.lng}, datetime('now'), 'US-FL-MIAMI')
       ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, lat = excluded.lat, lng = excluded.lng, ubicacion_en = excluded.ubicacion_en, zona_id = excluded.zona_id`);
  sql(`INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, anio, plazas, estado)
       VALUES ('${v}', '${c}', 'carro', 'Toyota', 'Corolla', 'Gris', 'C${id.slice(-6).toUpperCase()}', 'FL', 2022, 4, 'aprobado')`);
  for (const t of ['registro', 'seguro'])
    sql(
      `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, vence_en) VALUES ('doc-${t}-${id}', '${v}', '${t}', 'doc', 'aprobado', datetime('now', '+1 year'))`,
    );
  sql(`UPDATE repartidores SET vehiculo_activo_id = '${v}' WHERE usuario_id = '${c}'`);
  sql(
    `INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en) VALUES ('${c}', 'carro', 'aprobada', '${admin.usuario.id}', datetime('now'))`,
  );
  sql(
    `INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES ('${c}', 'carro', 1)`,
  );

  const cli = await cuenta('cliente', 'Paula Pasajera');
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
  const op = ((await pedido.json()) as { viaje: { id: string } }).viaje.id;
  const actual = await request.get('/datos/viajes/actual', { headers: h(cli.token) });
  // C-VIAJE-SIN-PIN: la cuenta nace sin código de viaje.
  expect(((await actual.json()) as { viaje: { pin: string | null } }).viaje.pin).toBeNull();
  const paso = (nombre: string) =>
    request.post(`/datos/conductor/operaciones/${op}/${nombre}`, {
      headers: { ...h(cond.token), 'idempotency-key': `carro-${nombre}-${id}` },
      data: {},
    });
  expect((await paso('aceptar')).status()).toBe(200);
  // El conductor viene en camino: está a unos 600 m de la recogida.
  sql(
    `UPDATE repartidores SET lat = ${A_600_M.lat}, lng = ${A_600_M.lng}, ubicacion_en = datetime('now') WHERE usuario_id = '${c}'`,
  );
  const CAPTURAS = join(RAIZ, 'docs', 'capturas', 'recorrido');
  mkdirSync(CAPTURAS, { recursive: true });

  // Driver: «Llegué» lejos pregunta antes de avisarle al pasajero.
  const ctxD = await browser.newContext({
    ...devices['Pixel 7'],
    baseURL: DATOS!.url,
    geolocation: { latitude: A_600_M.lat, longitude: A_600_M.lng },
    permissions: ['geolocation'],
  });
  await ctxD.addInitScript(
    ([pase, uid]) => {
      localStorage.setItem('tumbite.idioma', 'es');
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${uid}`, '1');
    },
    [cond.token, cond.usuario.id] as const,
  );
  const pd = await ctxD.newPage();
  await pd.goto('/driver');
  // La pregunta es la ventana del navegador (en el celular, la del sistema): se lee su texto y se acepta.
  const mensaje = new Promise<string>((resolver) =>
    pd.once('dialog', (d) => {
      resolver(d.message());
      void d.accept();
    }),
  );
  await deslizar(pd, 'viaje-llegue');
  // El viaje es en Miami: la distancia sale en la unidad del PAÍS (C-DISTANCIA-POR-PAIS), pies o millas.
  expect(await mensaje).toMatch(/Estás a (\d+ ft|\d+\.\d mi) del punto\. ¿Llegaste\?/);
  await expect
    .poll(() => sql(`SELECT estado FROM viajes WHERE operacion_id = '${op}'`)[0]?.estado, {
      timeout: 30_000,
    })
    .toBe('conductor_llego');
  await ctxD.close();

  // Pasajero: ni «llegó» ni «se está cobrando la espera».
  for (const idioma of ['en', 'es'] as const) {
    // Ventana alta: la pantalla del viaje hace scroll por dentro y la captura debe mostrar la tarjeta.
    const ctxP = await browser.newContext({
      ...devices['Pixel 7'],
      viewport: { width: 412, height: 1400 },
      baseURL: DATOS!.url,
    });
    await ctxP.addInitScript(
      ([pase, i]) => {
        localStorage.setItem('tumbite.idioma', i);
        localStorage.setItem('tumbite.sesion', pase);
      },
      [cli.token, idioma] as const,
    );
    const pp = await ctxP.newPage();
    await pp.goto('/app');
    const lejos = pp.getByTestId('viaje-llegada-lejos');
    await expect(lejos).toBeVisible({ timeout: 30_000 });
    await expect(pp.getByTestId('viaje-espera')).toHaveCount(0);
    await expect(pp.getByTestId('viaje-estado-conductor_llego')).toHaveText(
      idioma === 'es' ? 'Tu conductor dice que llegó' : 'Your driver says they arrived',
    );
    await expect(lejos).toContainText(/\d+ ft|\d+\.\d mi/);
    await pp.screenshot({ path: join(CAPTURAS, `llegue-lejos-pasajero-${idioma}.png`) });
    if (idioma === 'es') {
      await pp.getByTestId('viaje-ya-lo-veo').click();
      await expect(pp.getByTestId('viaje-espera')).toBeVisible({ timeout: 30_000 });
      await expect(pp.getByTestId('viaje-llegada-lejos')).toHaveCount(0);
      await pp.screenshot({ path: join(CAPTURAS, 'llegue-lejos-confirmada-es.png') });
    }
    await ctxP.close();
  }
});

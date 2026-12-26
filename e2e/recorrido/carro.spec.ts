import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deslizar } from './deslizar';
import { devices, expect, test } from './fixtures';
import { sqlLocal } from './sqlLocal';

/**
 * C-CARRO-PRUEBAS (30 oct 2026): un viaje en Carro de punta a punta en las apps web. En Carro el Driver
 * no pide el casco. Los pasos sin pantalla nueva van por la API.
 * C-VIAJE-SIN-PIN (21 dic 2026): la cuenta nace sin código de viaje; el Driver empieza con «Ya tengo
 * al pasajero», el pasajero puede avisar «No estoy en el vehículo» y enciende el código en su perfil.
 * Con CAPTURAS=1 deja las fotos de esas pantallas para Docs, en español y en inglés.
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

const CAPTURAS = process.env.CAPTURAS === '1';
const NOMBRES = {
  es: { admin: 'Soporte Carro', conductor: 'Conductor Carro', pasajero: 'Paula Pasajera' },
  en: { admin: 'Support Car', conductor: 'Alex Turner', pasajero: 'Emma Wilson' },
} as const;

for (const idioma of ['es', 'en'] as const)
  test(`un viaje en Carro de punta a punta: sin código y sin casco (${idioma})`, async ({
    browser,
    request,
  }) => {
    test.setTimeout(240_000);
    const en = idioma === 'en';
    const nombres = NOMBRES[idioma];
    /** Foto para Docs (docs/capturas/recorrido → apps/panel/public/docs). */
    const foto = async (p: import('@playwright/test').Page, nombre: string) => {
      if (!CAPTURAS) return;
      await p.evaluate(() => document.fonts.ready.then(() => true));
      await p.waitForTimeout(600);
      const dir = join(RAIZ, 'docs', 'capturas', 'recorrido');
      mkdirSync(dir, { recursive: true });
      await p.screenshot({ path: join(dir, `${nombre}-${idioma}.png`) });
    };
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
    const admin = await cuenta('admin', nombres.admin);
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
    const cond = await cuenta('repartidor', nombres.conductor);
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

    const cli = await cuenta('cliente', nombres.pasajero);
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
    // C-VIAJE-SIN-PIN (21 dic 2026): la cuenta nace sin código de viaje.
    expect(((await actual.json()) as { viaje: { pin: string | null } }).viaje.pin).toBeNull();
    const paso = (nombre: string) =>
      request.post(`/datos/conductor/operaciones/${op}/${nombre}`, {
        headers: { ...h(cond.token), 'idempotency-key': `carro-${nombre}-${id}` },
        data: {},
      });
    expect((await paso('aceptar')).status()).toBe(200);
    expect((await paso('llegue')).status()).toBe(200);

    // En el Driver: sin código, «Ya tengo al pasajero», sin el interruptor del casco.
    const telefono = async (pase: string, usuario: string) => {
      const ctx = await browser.newContext({ ...devices['Pixel 7'], baseURL: DATOS!.url });
      await ctx.addInitScript(
        ([idiomaApp, pase, id]) => {
          localStorage.setItem('tumbite.idioma', idiomaApp);
          localStorage.setItem('tumbite.sesion', pase);
          // C-PERMISOS-EXPLICADOS: esta cuenta ya vio la pantalla que explica los permisos.
          localStorage.setItem(`divoox.permisos.${id}`, '1');
        },
        [idioma, pase, usuario] as const,
      );
      return ctx;
    };
    const ctx = await telefono(cond.token, cond.usuario.id);
    const pr = await ctx.newPage();
    await pr.goto('/driver');
    // C-INICIO-IMPOSIBLE-DE-OLVIDAR: entre «Llegué» e «Iniciar» no hay mapa ni ruta, ni código.
    await expect(pr.getByTestId('viaje-sin-iniciar')).toBeVisible({ timeout: 30_000 });
    await expect(pr.getByTestId('viaje-mapa')).toHaveCount(0);
    await expect(pr.getByTestId('viaje-letrero')).toHaveCount(0);
    await pr.screenshot({
      path: join(RAIZ, 'docs', 'capturas', `carro-driver-espera-${idioma}.png`),
    });
    await expect(pr.getByTestId('viaje-escribir-codigo')).toHaveCount(0);
    const iniciar = pr.getByTestId('viaje-iniciar');
    await expect(iniciar).toBeVisible({ timeout: 30_000 });
    await expect(iniciar).toHaveAttribute(
      'aria-label',
      en ? /Rider on board/ : /Ya tengo al pasajero/,
    );
    await expect(pr.getByTestId('viaje-pin')).toHaveCount(0);
    await expect(pr.getByTestId('viaje-casco')).toHaveCount(0);
    await pr.screenshot({
      path: join(RAIZ, 'docs', 'capturas', `carro-driver-codigo-${idioma}.png`),
    });
    await foto(pr, 'driver-ya-tengo-al-pasajero');
    // C-PASOS-DESLIZANDO: iniciar el viaje se desliza, ya no es un botón de un toque.
    await deslizar(pr, 'viaje-iniciar');
    await expect
      .poll(() => sql(`SELECT estado FROM viajes WHERE operacion_id = '${op}'`)[0]?.estado, {
        timeout: 30_000,
      })
      .toBe('en_curso');
    // Iniciado: ahora sí el mapa, a dónde va y el paso de terminar.
    await expect(pr.getByTestId('viaje-mapa')).toBeVisible({ timeout: 30_000 });
    await expect(pr.getByTestId('viaje-sin-iniciar')).toHaveCount(0);
    await expect(pr.getByTestId('viaje-terminar')).toBeVisible({ timeout: 30_000 });
    await foto(pr, 'driver-viaje-iniciado');
    await ctx.close();

    // El pasajero, con el viaje en curso: «No estoy en el vehículo» (con confirmación).
    const ctxP = await telefono(cli.token, cli.usuario.id);
    const pp = await ctxP.newPage();
    pp.on('dialog', (d) => void d.accept());
    await pp.goto('/app/ride?servicio=carro');
    const noAbordo = pp.getByTestId('viaje-no-abordo');
    await expect(noAbordo).toBeVisible({ timeout: 45_000 });
    await expect(pp.getByTestId('viaje-codigo')).toHaveCount(0);
    await noAbordo.scrollIntoViewIfNeeded();
    await foto(pp, 'pasajero-no-estoy-en-el-vehiculo');
    await pp.getByTestId('viaje-no-abordo-boton').click();
    await expect(pp.getByTestId('viaje-no-abordo-listo')).toBeVisible({ timeout: 30_000 });
    await expect
      .poll(
        () =>
          sql(`SELECT COUNT(*) AS n FROM reportes_no_abordo WHERE operacion_id = '${op}'`)[0]?.n,
        {
          timeout: 30_000,
        },
      )
      .toBe(1);
    await foto(pp, 'pasajero-no-estoy-en-el-vehiculo-enviado');

    // C-MAPA-DEL-PASAJERO (26 dic 2026): con una línea por las calles ya guardada para el viaje, el
    // pasajero la recibe (sin llamar a Google) y abre el mapa a pantalla completa; lo cierra y sigue
    // en su viaje. La base local no tiene llave de Google: la línea se deja como la deja el servidor.
    const ahora = Date.now();
    sql(
      `INSERT OR REPLACE INTO llegadas_estimadas (clave, fase, duracion_s, distancia_m, fuente, ruta, desde_lat, desde_lng, calculada_en, ancla_lat, ancla_lng, ancla_en, destino_lat, destino_lng)
       VALUES ('viaje:${op}', 'en_viaje', 900, 7400, 'trafico', 'sqf|CvmmhN{r@gJo}@ozDo}@ozD', ${ORIGEN.lat}, ${ORIGEN.lng}, ${ahora}, ${ORIGEN.lat}, ${ORIGEN.lng}, ${ahora}, ${DESTINO.lat}, ${DESTINO.lng})`,
    );
    const linea = await request.get(`/datos/viajes/${op}/ruta-mapa`, { headers: h(cli.token) });
    expect(linea.ok(), await linea.text()).toBe(true);
    expect(await linea.json()).toMatchObject({
      etapa: 'destino',
      puntos: 'sqf|CvmmhN{r@gJo}@ozDo}@ozD',
      marca: ahora,
    });
    const verMapa = pp.getByTestId('viaje-ver-mapa');
    await verMapa.scrollIntoViewIfNeeded();
    await expect(verMapa).toBeVisible({ timeout: 30_000 });
    await verMapa.click();
    await expect(pp.getByTestId('viaje-mapa-grande')).toBeVisible({ timeout: 30_000 });
    await foto(pp, 'pasajero-mapa-pantalla-completa');
    await pp.getByTestId('viaje-cerrar-mapa').click();
    await expect(pp.getByTestId('viaje-mapa-grande')).toHaveCount(0);
    await expect(pp.getByTestId('viaje-estado-en_curso')).toBeVisible();

    // C-MAPA-EN-EL-ENLACE y C-MAPA-EN-MARCO (26 dic 2026): quien recibe el enlace compartido ve el
    // viaje sin cuenta. La dirección de esa página lleva un código secreto: nada de lo que la página
    // le pide a Google puede llevarlo (el mapa va en un marco de dirección fija).
    const comp = await request.post(`/datos/viajes/${op}/compartir`, {
      headers: h(cli.token),
      data: {},
    });
    expect(comp.ok(), await comp.text()).toBe(true);
    const enlace = new URL(String((await comp.json()).url));
    const codigoEnlace = enlace.pathname.split('/ride/')[1] ?? '';
    const ctxE = await browser.newContext({ ...devices['Pixel 7'], baseURL: DATOS!.url });
    const pe = await ctxE.newPage();
    const fugas: string[] = [];
    pe.on('request', (q) => {
      const afuera = new URL(q.url()).host !== new URL(DATOS!.url).host;
      const lleva = (t: string) => t.includes(codigoEnlace);
      if (
        afuera &&
        (lleva(decodeURIComponent(q.url())) ||
          lleva(q.postData() ?? '') ||
          lleva(q.headers()['referer'] ?? ''))
      )
        fugas.push(new URL(q.url()).host);
    });
    await pe.goto(`${en ? '' : '/es'}/ride/${codigoEnlace}`);
    await expect(pe.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 });
    // Con llave de mapas en la compilación, el mapa aparece dentro de su marco.
    if (await pe.getByTestId('compartido-mapa').count()) {
      const marco = pe.getByTestId('mapa-en-marco');
      await expect(marco).toBeVisible();
      await expect(marco).toHaveAttribute('src', '/map-frame');
      await pe.waitForTimeout(6_000);
    } else {
      // Sin llave de mapas en la compilación el mapa no aparece: esta vigilancia no vio a Google.
      test.info().annotations.push({
        type: 'aviso',
        description:
          'C-MAPA-EN-MARCO: sin llave de mapas, la vigilancia del código secreto no cubrió el mapa de Google.',
      });
    }
    await foto(pe, 'enlace-compartido-mapa');
    expect(fugas, 'el código secreto salió del sitio').toEqual([]);
    await ctxE.close();

    await pp.goto('/app/account');
    await expect(pp.getByTestId('codigo-de-viaje')).toHaveCount(0);
    await ctxP.close();
  });

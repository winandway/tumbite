// C-CARGA-REFRIGERADA (13 dic 2026): capturas REALES del camión refrigerado para Docs (guías «Pedir carga
// refrigerada» y «Registrar tu camión refrigerado») y para la entrega, a 375 px. Contra el servidor local
// del recorrido (.recorrido, armado con scripts/recorrido/preparar.mjs y encendido en su puerto), con las
// apps web reales del cliente y del Driver:
//   - español (Venezuela): la fila «Carga y mudanzas» con «Refrigerado», la pantalla de Carga con la
//     temperatura y la mercancía, los precios, y en Driver el tipo «Camión refrigerado» y sus papeles;
//   - inglés (Novi, Michigan): las mismas pantallas con datos de Estados Unidos (C-CAPTURAS-POR-IDIOMA).
// Carga se abre SOLO en este servidor local mientras se toman las fotos, con el factor del refrigerado
// del medio de las tres propuestas (+30 % sobre la cava); se vuelve a cerrar al terminar.
// Datos neutros. Guarda las originales en docs/capturas/recorrido/refrigerado-<nombre>-<idioma>.png;
// `npm run recorrido:docs` las pasa a Docs. Con ENTREGA=<carpeta> copia también ahí las de español.
// Uso: node scripts/recorrido/capturas-refrigerado.mjs
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';
import { abrirPerfil } from './altaDriver.mjs';
import { ciudadNeutra, mapaSinRotulos } from './neutro.mjs';
import { SQL_TASA_EJEMPLO } from './tasaEjemplo.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SECRETO = DATOS.relojSecreto;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'recorrido');
const ENTREGA = process.env.ENTREGA ?? '';

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.78.${Math.floor(++ip / 250) % 250}.${ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const secreto = { 'x-reloj-secreto': SECRETO };
const sql = (q) => pedir('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, secreto);
const interno = (ruta, cuerpo = {}) =>
  pedir('POST', `/datos/interno/diagnostico/${ruta}`, cuerpo, undefined, secreto);
const sesion = async (id) => {
  const token = randomBytes(24).toString('hex');
  await sql(
    `INSERT INTO sesiones (id, usuario_id, expira_en) VALUES ('${createHash('sha256').update(token).digest('hex')}', '${id}', datetime('now', '+90 minutes'))`,
  );
  return token;
};

const NOVI = {
  id: 'US-MI-NOVI',
  nombre: 'Novi',
  lat: 42.4806,
  lng: -83.4755,
  radioKm: 15,
  zonaHoraria: 'America/Detroit',
};
const LUGARES = {
  es: {
    zona: 'VE-MER-ELVIGIA',
    origen: { lat: 8.6219, lng: -71.6506, direccion: 'Plaza Central' },
    destino: { lat: 8.6105, lng: -71.6672, direccion: 'Avenida Principal 12' },
    lugar: ['VE', 'Mérida', 'El Vigía', 've-mer-el-vigia'],
  },
  en: {
    zona: NOVI.id,
    origen: { lat: 42.4915, lng: -83.4706, direccion: 'Central Plaza' },
    destino: { lat: 42.4712, lng: -83.4745, direccion: '12 Main Avenue' },
    lugar: ['US', 'MI', 'Novi', 'us-mi-novi'],
  },
};

/** La tarifa de Carga de la ciudad, sacada de la de Carro, con todos los vehículos y el refrigerado. */
async function abrirCarga(zona) {
  await sql(
    "INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES ('carga', 1)",
  );
  await sql("UPDATE servicios SET estado = 'disponible' WHERE id = 'carga'");
  await sql(
    `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('carga', '${zona}', 'disponible')
     ON CONFLICT DO UPDATE SET estado = 'disponible'`,
  );
  await sql(
    `UPDATE tarifas_viaje SET activa = 0 WHERE servicio_id = 'carga' AND zona_id = '${zona}'`,
  );
  await sql(
    `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo,
       espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento,
       tope_dinamico_pb, redondeo, de_prueba, motivo, valor_maximo, carga_van_pb, carga_350_pb,
       carga_cerrado_pb, carga_mudanza_pb, cargo_ayudante, carga_refrigerado_pb)
     SELECT 'zz-carga-frio-${Date.now().toString(36)}', 'carga', zona_id, moneda,
       base * 2, por_km * 2, por_minuto * 2, minimo * 2,
       espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento,
       tope_dinamico_pb, redondeo, 0, 'Capturas del refrigerado (servidor local)', 200000,
       12500, 19000, 23000, 31000, 500, 29900
       FROM tarifas_viaje WHERE servicio_id IN ('carro', 'moto') AND zona_id = '${zona}' AND activa = 1
      ORDER BY servicio_id = 'carro' DESC LIMIT 1`,
  );
  // Una ciudad sin Carro ni Moto (Novi en este servidor local) toma valores de Estados Unidos.
  await sql(
    `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo,
       espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento,
       tope_dinamico_pb, redondeo, de_prueba, motivo, valor_maximo, carga_van_pb, carga_350_pb,
       carga_cerrado_pb, carga_mudanza_pb, cargo_ayudante, carga_refrigerado_pb)
     SELECT 'zz-carga-frio-us-${Date.now().toString(36)}', 'carga', '${zona}', 'USD', 1500, 150, 30, 2500,
       300, 30, 120, 500, 500, 20000, 1, 0, 'Capturas del refrigerado (servidor local)', 200000,
       12500, 19000, 23000, 31000, 2500, 29900
      WHERE NOT EXISTS (SELECT 1 FROM tarifas_viaje WHERE servicio_id = 'carga' AND zona_id = '${zona}' AND activa = 1)`,
  );
  const f = await sql(
    `SELECT COUNT(*) AS n FROM tarifas_viaje WHERE servicio_id = 'carga' AND zona_id = '${zona}' AND activa = 1`,
  );
  if (!JSON.stringify(f).includes('"n":1')) throw new Error(`sin tarifa de Carga en ${zona}`);
}

/** Carga vuelve a cerrarse en este servidor local. */
const cerrarCarga = async () => {
  await sql("UPDATE servicios_zona SET estado = 'proximamente' WHERE servicio_id = 'carga'").catch(
    () => null,
  );
  await sql("UPDATE servicios SET estado = 'proximamente' WHERE id = 'carga'").catch(() => null);
};

/** Venezuela: las cuentas fijas del guion de Moto en El Vigía. */
async function cuentasVe() {
  await cerrarCarga();
  execFileSync('node', ['scripts/staging/probar-moto-venezuela.mjs'], {
    cwd: RAIZ,
    env: { ...process.env, URL_PRUEBAS: URL, RELOJ_SECRETO: SECRETO, CIUDAD_VE: 'el-vigia' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  await sql(SQL_TASA_EJEMPLO);
  const IDS = { cliente: 'zz-mtve-c', conductor: 'zz-mtve-k' };
  return {
    IDS,
    tokens: { cliente: await sesion(IDS.cliente), conductor: await sesion(IDS.conductor) },
    restaurar: async () => {},
  };
}

/** Estados Unidos (Novi): las cuentas de prueba del guion de Carro, con la ciudad y Moto abiertos. */
async function cuentasUs() {
  const a = await interno('carro/armar');
  await sql(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('${NOVI.id}', '${NOVI.nombre}', 'US', 'USD', '${NOVI.zonaHoraria}', ${NOVI.lat}, ${NOVI.lng}, ${NOVI.radioKm}, 1)`,
  );
  await interno('carro/conductor', { quien: 'us', zonaId: NOVI.id, lat: NOVI.lat, lng: NOVI.lng });
  await pedir(
    'POST',
    '/datos/repartidor/terminos',
    { version: a.versionTerminos },
    a.tokens.conductorUs,
  );
  const IDS = { cliente: a.ids.cliente, conductor: a.ids.conductorUs };
  return {
    IDS,
    tokens: { cliente: await sesion(IDS.cliente), conductor: a.tokens.conductorUs },
    restaurar: async () => {},
  };
}

const navegador = mapaSinRotulos(await chromium.launch());
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const guardadas = [];
const PARA_DOCS = new Set([
  'cliente-fila',
  'cliente-frio',
  'cliente-precio',
  'driver-tipo',
  'driver-papeles',
]);
const archivo = (nombre, idioma) => {
  const carpeta = PARA_DOCS.has(nombre) ? SALIDA : join(RAIZ, '.recorrido');
  const p = join(carpeta, `refrigerado-${nombre}-${idioma}.png`);
  guardadas.push([p, idioma, nombre]);
  return p;
};

async function cerrarAvisos(d, en) {
  for (let i = 0; i < 3; i++) {
    const ahoraNo = d.getByText(en ? 'Not now' : 'Ahora no', { exact: true }).first();
    if (!(await ahoraNo.isVisible().catch(() => false))) return;
    await ahoraNo.click().catch(() => {});
    await espera(500);
  }
}

async function contexto(L, token, id, idioma) {
  const en = idioma === 'en';
  const ctx = await navegador.newContext({
    // Gerencia pidió las capturas a 375 px (el ancho de celular más común en las guías).
    ...devices['Pixel 7'],
    viewport: { width: 375, height: 812 },
    screen: { width: 375, height: 812 },
    baseURL: URL,
    locale: en ? 'en-US' : 'es-VE',
    ...(en ? { timezoneId: 'America/Detroit' } : {}),
    geolocation: { latitude: L.origen.lat, longitude: L.origen.lng },
    permissions: ['geolocation'],
  });
  await ctx.addInitScript(
    ([pase, u, i]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
      // Los avisos internos (camiones y restaurantes) ya se vieron hoy (el mismo almacén que usa la app al cerrarlo).
      for (const id of ['flota-pesada-2027', 'restaurantes-2027'])
        localStorage.setItem(`divoox:anuncio-interno:${id}`, new Date().toISOString().slice(0, 10));
    },
    [token, id, idioma],
  );
  return ctx;
}

const borrador = (L, extra = {}) =>
  JSON.stringify({
    recogida: L.origen.direccion,
    recogidaLat: String(L.origen.lat),
    recogidaLng: String(L.origen.lng),
    destino: L.destino.direccion,
    destinoLat: String(L.destino.lat),
    destinoLng: String(L.destino.lng),
    metodo: 'efectivo',
    ...extra,
  });

/** Recorta la página entre dos elementos (coordenadas de página). */
async function recorte(p, desde, hasta, ruta) {
  const caja = (l) =>
    l.evaluate((x) => {
      const r = x.getBoundingClientRect();
      return { y: r.top + globalThis.scrollY, fin: r.bottom + globalThis.scrollY };
    });
  const a = await caja(desde);
  const b = await caja(hasta);
  await p.screenshot({
    path: ruta,
    fullPage: true,
    clip: { x: 0, y: a.y - 16, width: p.viewportSize().width, height: b.fin + 24 - (a.y - 16) },
  });
}

const conDigitos = (c, id) =>
  c.waitForFunction(
    (t) => /\d/.test(globalThis.document.querySelector(`[data-testid="${t}"]`)?.textContent ?? ''),
    id,
    { timeout: 60_000 },
  );

async function cerrarAnuncio(c) {
  // El anuncio de camiones (C-ANUNCIO-FLOTA-PESADA) se cierra como lo haría la persona.
  const cerrar = c.getByTestId('anuncio-interno-cerrar').first();
  await cerrar.waitFor({ timeout: 8_000 }).catch(() => null);
  if (await cerrar.isVisible().catch(() => false)) {
    await cerrar.evaluate((x) => x.click());
    await c
      .getByTestId('anuncio-interno')
      .waitFor({ state: 'hidden', timeout: 10_000 })
      .catch(() => null);
    await espera(800);
  }
}

/**
 * C-PAQUETE-DIETA: cada captura se recorta a lo que explica (lo público del sitio tiene tope de peso).
 * Recorta lo que se ve en pantalla entre dos elementos (coordenadas de la ventana: la pantalla de Carga
 * se desplaza dentro de su caja y la de Driver, en la página).
 */
async function recorteVisible(p, desde, hasta, ruta, tope = 120) {
  const caja = (l) =>
    l.evaluate((x) => {
      const r = x.getBoundingClientRect();
      return { y: r.top, fin: r.bottom };
    });
  const a = await caja(desde);
  const b = await caja(hasta);
  const alto = p.viewportSize().height;
  const y = Math.max(0, a.y - 16);
  const fin = Math.min(alto - tope, b.fin + 16);
  await p.screenshot({
    path: ruta,
    clip: { x: 0, y, width: p.viewportSize().width, height: fin - y },
  });
}

async function capturas(idioma) {
  const en = idioma === 'en';
  // eslint-disable-next-line security/detect-object-injection -- idioma es 'es' o 'en', fijo en este guion
  const L = LUGARES[idioma];
  const { IDS, tokens, restaurar } = en ? await cuentasUs() : await cuentasVe();
  const [pais, estado, ciudad, lugarId] = L.lugar;
  await sql(
    `UPDATE usuarios SET telefono_verificado_en = datetime('now'), zona_id = '${L.zona}',
       lugar_pais = '${pais}', lugar_estado = '${estado}', lugar_ciudad = '${ciudad}', lugar_id = '${lugarId}',
       lugar_lat = ${L.origen.lat}, lugar_lng = ${L.origen.lng}, lugar_en = datetime('now')
     WHERE id IN ('${IDS.cliente}', '${IDS.conductor}')`,
  );
  await sql(
    `UPDATE vehiculos SET estado = 'retirado' WHERE conductor_id = '${IDS.conductor}' AND estado IN ('registrado', 'rechazado')`,
  );
  await pedir(
    'POST',
    '/datos/conductor/aviso-ia',
    { acepto: true, plataforma: 'web', desde: 'aviso' },
    tokens.conductor,
  ).catch(() => null);
  await abrirCarga(L.zona);
  const restaurarCiudad = await ciudadNeutra(sql, L.zona, idioma);
  try {
    // ───────── Cliente: la fila «Carga y mudanzas» con «Refrigerado» a la vista.
    const ctxC = await contexto(L, tokens.cliente, IDS.cliente, idioma);
    await ctxC.addInitScript(
      ([u, b, bc]) => {
        localStorage.setItem(`tumbite.borrador.moto.${u}`, b);
        localStorage.setItem(`tumbite.borrador.carga.${u}`, bc);
      },
      [
        IDS.cliente,
        borrador(L),
        borrador(L, {
          pasoEnvio: 'paquete',
          vehiculoCarga: 'camion_refrigerado',
          paqueteDescripcion: en
            ? 'Twelve boxes of frozen chicken'
            : 'Doce cajas de pollo congelado',
          frioRango: 'congelado',
          frioMercancia: 'pollo_pescado',
        }),
      ],
    );
    const c = await ctxC.newPage();
    await c.goto('/app/ride');
    const fila = c.getByTestId('carga-y-mudanzas');
    await fila.waitFor({ timeout: 60_000 });
    await cerrarAnuncio(c);
    const tarjeta = c.getByTestId('carga-refrigerado');
    await tarjeta.waitFor({ timeout: 30_000 });
    await fila.scrollIntoViewIfNeeded();
    await tarjeta.evaluate((x) => x.scrollIntoView({ inline: 'center', block: 'nearest' }));
    await espera(1_200);
    await recorte(c, fila, fila, archivo('cliente-fila', idioma));

    // ───────── Cliente: la pantalla de Carga con el refrigerado, la temperatura y la mercancía.
    // Desde la fila llega con el vehículo ya elegido (la misma dirección que abre la tarjeta).
    await c.goto('/app/ride?servicio=carga&vehiculo=camion_refrigerado');
    await c.getByTestId('pasos-barra').first().waitFor({ timeout: 60_000 });
    await espera(1_500);
    if (
      await c
        .getByTestId('pasos-paso-ruta')
        .isVisible()
        .catch(() => false)
    ) {
      await c.getByTestId('envio-siguiente').click();
      await c.getByTestId('pasos-paso-paquete').waitFor({ timeout: 30_000 });
    }
    const frio = c.getByTestId('carga-frio');
    await frio.waitFor({ timeout: 60_000 }).catch(async (x) => {
      await c.screenshot({
        path: join(RAIZ, '.recorrido', `fallo-refrigerado-cliente-${idioma}.png`),
      });
      throw x;
    });
    const elegido = c.getByTestId('carga-vehiculo-camion_refrigerado');
    await conDigitos(c, 'carga-vehiculo-camion_refrigerado').catch(() => null);
    await espera(1_000);
    // La tarjeta del refrigerado elegido, con su precio para el trayecto.
    await elegido.evaluate((x) => x.scrollIntoView({ block: 'center' }));
    await espera(800);
    await recorteVisible(c, elegido, elegido, archivo('cliente-precio', idioma));
    // La pantalla se desplaza dentro de su caja: se baja hasta las opciones de frío y se fotografía
    // lo que se ve, con el camión elegido arriba.
    if ((await c.getByTestId('carga-frio-rango-congelado').getAttribute('aria-checked')) !== 'true')
      await c.getByTestId('carga-frio-rango-congelado').click();
    if (
      (await c.getByTestId('carga-frio-mercancia-pollo_pescado').getAttribute('aria-checked')) !==
      'true'
    )
      await c.getByTestId('carga-frio-mercancia-pollo_pescado').click();
    await espera(600);
    // Solo la temperatura y la mercancía (el camión elegido ya sale en la captura de los precios).
    await frio.evaluate((x) => x.scrollIntoView({ block: 'start' }));
    await espera(800);
    await recorteVisible(c, frio, frio, archivo('cliente-frio', idioma));
    await ctxC.close();

    // ───────── Driver: «Agrega tu vehículo» con «Camión refrigerado» y sus papeles.
    const ctxD = await contexto(L, tokens.conductor, IDS.conductor, idioma);
    const d = await ctxD.newPage();
    try {
      await d.goto('/driver/');
      await d.getByRole('tab', { name: en ? 'Account' : 'Cuenta' }).waitFor({ timeout: 60_000 });
      await espera(1_500);
      await cerrarAnuncio(d);
      await cerrarAvisos(d, en);
      await abrirPerfil(d, en);
      await cerrarAvisos(d, en);
      await d.getByTestId('seccion-vehiculo').first().click();
      await cerrarAvisos(d, en);
      await d.getByTestId('agregar-vehiculo-boton').click();
      await d.getByTestId('vehiculo-tipos').waitFor({ timeout: 30_000 });
      await d.getByTestId('vehiculo-tipo-carro').click();
      const carroceria = d.getByTestId('vehiculo-carroceria-camion_refrigerado');
      await carroceria.waitFor({ timeout: 30_000 });
      await carroceria.click();
      await espera(800);
      // Desde el título de las carrocerías, debajo de la cabecera fija.
      await d.getByTestId('vehiculo-carrocerias').evaluate((x) => {
        x.scrollIntoView({ block: 'start' });
        globalThis.scrollBy(0, -110);
      });
      await espera(600);
      await recorteVisible(
        d,
        d.getByTestId('vehiculo-carrocerias'),
        d.getByTestId('vehiculo-carroceria-camion_mudanza'),
        archivo('driver-tipo', idioma),
        75,
      );
      // Datos del camión (neutros) y al paso de fotos y papeles.
      await d.getByTestId('pasos-siguiente').last().click();
      await d.getByTestId('agregar-marca').waitFor({ timeout: 30_000 });
      const sufijo = Date.now().toString(36).slice(-3).toUpperCase();
      await d.getByTestId('agregar-marca').fill(en ? 'Isuzu' : 'Chevrolet');
      await d.getByTestId('agregar-modelo').fill(en ? 'NPR' : 'NHR');
      await d.getByTestId('agregar-anio').fill('2019');
      await d.getByTestId('agregar-color').fill(en ? 'White' : 'Blanco');
      await d.getByTestId('agregar-placa').fill(en ? `8FR${sufijo}1` : `A${sufijo}9K`);
      if (await d.getByTestId('agregar-placaEstado').count())
        await d.getByTestId('agregar-placaEstado').fill('MI');
      await d.getByTestId('pasos-siguiente').last().click();
      const papel = d.getByTestId('papel-foto_equipo_frio');
      await papel.waitFor({ timeout: 60_000 }).catch(async (x) => {
        await d.screenshot({
          path: join(RAIZ, '.recorrido', `fallo-refrigerado-datos-${idioma}.png`),
        });
        throw x;
      });
      await espera(800);
      await d.getByTestId('papel-permiso_sanitario').evaluate((x) => {
        x.scrollIntoView({ block: 'end' });
        globalThis.scrollBy(0, 60);
      });
      await espera(600);
      await recorteVisible(
        d,
        d.getByTestId('papel-foto_equipo_frio'),
        d.getByTestId('papel-permiso_sanitario'),
        archivo('driver-papeles', idioma),
        75,
      );
    } catch (x) {
      await d.screenshot({
        path: join(RAIZ, '.recorrido', `fallo-refrigerado-driver-${idioma}.png`),
      });
      throw x;
    } finally {
      await ctxD.close();
    }
  } finally {
    await restaurar().catch(() => null);
    await cerrarCarga();
    await restaurarCiudad();
  }
}

// Los servicios de pasajeros de Estados Unidos quedan apagados en
// este servidor local (el país no está abierto).
const apagarPasajerosUs = async () => {
  await sql(
    "UPDATE servicios_zona SET estado = 'proximamente' WHERE servicio_id IN ('moto', 'carro') AND zona_id IN (SELECT id FROM zonas WHERE pais = 'US')",
  ).catch(() => null);
  await sql(
    "UPDATE servicios SET estado = 'proximamente' WHERE id IN ('moto', 'carro') AND NOT EXISTS (SELECT 1 FROM servicios_zona z WHERE z.servicio_id = servicios.id AND z.estado = 'disponible')",
  ).catch(() => null);
};
try {
  await apagarPasajerosUs();
  if (process.env.SOLO_IDIOMA !== 'en') await capturas('es');
  if (process.env.SOLO_IDIOMA !== 'es') await capturas('en');
} finally {
  await apagarPasajerosUs();
  await cerrarCarga();
  await navegador.close();
}
if (ENTREGA) {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta de entregas elegida por quien corre el guion
  mkdirSync(ENTREGA, { recursive: true });
  for (const [p, idioma, nombre] of guardadas)
    if (idioma === 'es') copyFileSync(p, join(ENTREGA, `refrigerado-${nombre}.png`));
}
console.log('capturas del camión refrigerado listas en docs/capturas/recorrido/refrigerado-*.png');

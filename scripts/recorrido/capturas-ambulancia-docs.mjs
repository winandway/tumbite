// C-AMBULANCIA (17 dic 2026): capturas REALES de la ambulancia para Docs (guías «Llamar a una ambulancia»
// y «Registrar tu ambulancia») a 375 px. Contra el servidor local del recorrido (.recorrido, armado con
// scripts/recorrido/preparar.mjs y encendido en su puerto), con las apps web reales del cliente y del Driver:
//   - español (Venezuela, El Vigía): la pantalla «Ambulancia» con el aviso del 911/171 y la solicitud
//     enviada, y en Driver el tipo «Ambulancia» y sus datos con el celular;
//   - inglés (Novi, Michigan): las mismas pantallas con datos de Estados Unidos (C-CAPTURAS-POR-IDIOMA).
// Ambulancia se enciende SOLO en este servidor local mientras se toman las fotos (con una ambulancia
// aprobada de un dueño de ejemplo) y se vuelve a apagar al terminar. Datos neutros.
// Guarda las originales en docs/capturas/recorrido/ambulancia-<nombre>-<idioma>.png;
// `npm run recorrido:docs` las pasa a Docs.
// Uso: node scripts/recorrido/capturas-ambulancia-docs.mjs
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

/** Un dueño de ejemplo con su ambulancia aprobada y la zona encendida (solo en este servidor local). */
async function abrirAmbulancia(zona, tel, idioma) {
  const sufijo = Date.now().toString(36);
  const dueno = await pedir('POST', '/datos/cuentas/registro', {
    nombre: idioma === 'en' ? 'Michael Owner' : 'Ramón Dueño',
    correo: `ambulancia-${sufijo}@ejemplo.com`,
    clave: 'clave-segura-1',
    rol: 'repartidor',
  });
  const veh = await pedir(
    'POST',
    '/datos/conductor/vehiculos',
    {
      tipo: 'carro',
      marca: 'Mercedes',
      modelo: 'Sprinter',
      anio: 2018,
      color: idioma === 'en' ? 'White' : 'Blanco',
      placa: `AMB${sufijo.slice(-4).toUpperCase()}`.slice(0, 7),
      placaEstado: 'MI',
      plazas: 3,
      carroceria: 'ambulancia',
    },
    dueno.token,
  );
  await pedir(
    'PUT',
    `/datos/conductor/vehiculos/${veh.id}/ambulancia`,
    {
      telefono: tel,
      nota:
        idioma === 'en'
          ? 'Available all day. Oxygen on board.'
          : 'Disponible todo el día. Con oxígeno.',
      disponible: true,
      zonaId: zona,
    },
    dueno.token,
  );
  await sql(`UPDATE vehiculos SET estado = 'en_revision' WHERE id = '${veh.id}'`);
  for (const tipo of ['registro', 'seguro', 'permiso_sanitario'])
    await sql(
      `INSERT OR REPLACE INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES ('amb-${tipo}-${veh.id}', '${veh.id}', '${tipo}', 'doc', 'aprobado')`,
    );
  await sql(`UPDATE vehiculos SET estado = 'aprobado' WHERE id = '${veh.id}'`);
  await sql("UPDATE servicios SET estado = 'disponible' WHERE id = 'ambulancia'");
  await sql(
    `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('ambulancia', '${zona}', 'disponible')
     ON CONFLICT DO UPDATE SET estado = 'disponible'`,
  );
  return veh.id;
}

/** Ambulancia vuelve a apagarse en este servidor local y sin ambulancias de ejemplo. */
const cerrarAmbulancia = async () => {
  await sql('DELETE FROM ambulancia_solicitudes').catch(() => null);
  await sql(
    "UPDATE servicios_zona SET estado = 'proximamente' WHERE servicio_id = 'ambulancia'",
  ).catch(() => null);
  await sql("UPDATE servicios SET estado = 'proximamente' WHERE id = 'ambulancia'").catch(
    () => null,
  );
  await sql('UPDATE ambulancias SET disponible = 0').catch(() => null);
};

/** Venezuela: las cuentas fijas del guion de Moto en El Vigía. */
async function cuentasVe() {
  await cerrarAmbulancia();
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
const PARA_DOCS = new Set(['cliente-lista', 'cliente-enviada', 'driver-tipo', 'driver-datos']);
const archivo = (nombre, idioma) => {
  const carpeta = PARA_DOCS.has(nombre) ? SALIDA : join(RAIZ, '.recorrido');
  const p = join(carpeta, `ambulancia-${nombre}-${idioma}.png`);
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
      // El anuncio de camiones ya se vio hoy (el mismo almacén que usa la app al cerrarlo).
      localStorage.setItem(
        'divoox:anuncio-interno:flota-pesada-2027',
        new Date().toISOString().slice(0, 10),
      );
    },
    [token, id, idioma],
  );
  return ctx;
}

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
  await abrirAmbulancia(L.zona, en ? '248 555 0147' : '0414 555 0147', idioma);
  const restaurarCiudad = await ciudadNeutra(sql, L.zona, idioma);
  try {
    // ───────── Cliente: la pantalla «Ambulancia» con el aviso del 911/171 y la solicitud enviada.
    const ctxC = await contexto(L, tokens.cliente, IDS.cliente, idioma);
    const c = await ctxC.newPage();
    await c.goto('/app/ambulance');
    const aviso = c.getByTestId('ambulancia-911');
    await aviso.waitFor({ timeout: 60_000 });
    await cerrarAnuncio(c);
    const tel = c.getByTestId('ambulancia-telefono');
    await tel.waitFor({ timeout: 30_000 });
    await espera(1_000);
    await recorteVisible(
      c,
      aviso,
      c.locator('[data-testid^="ambulancia-solicitar-"]').first(),
      archivo('cliente-lista', idioma),
      60,
    );
    await tel.fill(en ? '248 555 0188' : '0412 555 0188');
    await c.locator('[data-testid^="ambulancia-solicitar-"]').first().click();
    await c
      .getByText(en ? 'Done. The owner' : 'Listo. El dueño', { exact: false })
      .first()
      .waitFor({ timeout: 30_000 });
    await espera(800);
    await recorteVisible(
      c,
      aviso,
      c.getByText(en ? 'Done. The owner' : 'Listo. El dueño', { exact: false }).first(),
      archivo('cliente-enviada', idioma),
      60,
    );
    await ctxC.close();

    // ───────── Driver: «Agrega tu vehículo» con «Ambulancia» y sus datos.
    const ctxD = await contexto(L, tokens.conductor, IDS.conductor, idioma);
    const d = await ctxD.newPage();
    try {
      await d.goto('/driver/');
      await espera(1_500);
      // `abrirPerfil` también responde el aviso «Cómo revisamos tus documentos» si aparece.
      await abrirPerfil(d, en);
      await cerrarAnuncio(d);
      await cerrarAvisos(d, en);
      await d.getByTestId('seccion-vehiculo').first().click();
      await cerrarAvisos(d, en);
      await d.getByTestId('agregar-vehiculo-boton').click();
      await d.getByTestId('vehiculo-tipos').waitFor({ timeout: 30_000 });
      await d.getByTestId('vehiculo-tipo-carro').click();
      const carroceria = d.getByTestId('vehiculo-carroceria-ambulancia');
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
        d.getByTestId('vehiculo-carroceria-ambulancia'),
        archivo('driver-tipo', idioma),
        75,
      );
      // Datos de la ambulancia (neutros) con el celular donde te llamarán.
      await d.getByTestId('pasos-siguiente').last().click();
      await d.getByTestId('agregar-marca').waitFor({ timeout: 30_000 });
      const sufijo = Date.now().toString(36).slice(-3).toUpperCase();
      await d.getByTestId('agregar-marca').fill('Mercedes');
      await d.getByTestId('agregar-modelo').fill('Sprinter');
      await d.getByTestId('agregar-anio').fill('2018');
      await d.getByTestId('agregar-color').fill(en ? 'White' : 'Blanco');
      await d.getByTestId('agregar-placa').fill(en ? `8FR${sufijo}1` : `A${sufijo}9K`);
      if (await d.getByTestId('agregar-placaEstado').count())
        await d.getByTestId('agregar-placaEstado').fill('MI');
      await d.getByTestId('agregar-telefono').fill(en ? '248 555 0147' : '0414 555 0147');
      await espera(800);
      await d.getByTestId('agregar-marca').evaluate((x) => {
        x.scrollIntoView({ block: 'start' });
        globalThis.scrollBy(0, -110);
      });
      await espera(600);
      await recorteVisible(
        d,
        d.getByTestId('agregar-marca'),
        d.getByTestId('agregar-telefono'),
        archivo('driver-datos', idioma),
        75,
      );
    } catch (x) {
      await d.screenshot({
        path: join(RAIZ, '.recorrido', `fallo-ambulancia-driver-${idioma}.png`),
      });
      throw x;
    } finally {
      await ctxD.close();
    }
  } finally {
    await restaurar().catch(() => null);
    await cerrarAmbulancia();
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
  await cerrarAmbulancia();
  await navegador.close();
}
if (ENTREGA) {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta de entregas elegida por quien corre el guion
  mkdirSync(ENTREGA, { recursive: true });
  for (const [p, idioma, nombre] of guardadas)
    if (idioma === 'es') copyFileSync(p, join(ENTREGA, `ambulancia-${nombre}.png`));
}
console.log('capturas de la ambulancia listas en docs/capturas/recorrido/ambulancia-*.png');

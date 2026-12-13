// C-MOTOCARGA (13 dic 2026): capturas REALES de la Motocarga para Docs (guías «Pedir una Motocarga» y
// «Registrar tu motocarga») y para la entrega a Richard. Contra el servidor local del recorrido
// (.recorrido, armado con scripts/recorrido/preparar.mjs y encendido en su puerto), con las apps web
// reales del cliente y del Driver:
//   - español (Venezuela, donde existe la Motocarga): el cliente ve la fila «Carga y mudanzas» con la
//     Motocarga primera, y la pantalla de Motocarga con su dibujo, para qué sirve y su precio; el
//     conductor elige «Motocarga» al agregar su vehículo;
//   - inglés (Novi, Michigan): las mismas pantallas de Estados Unidos, sin la opción
//     (C-CAPTURAS-POR-IDIOMA).
// Datos neutros. Guarda las originales en docs/capturas/recorrido/motocarga-<nombre>-<idioma>.png;
// `npm run recorrido:docs` las pasa a Docs. Con ENTREGA=<carpeta> copia también ahí las de español.
// Uso: node scripts/recorrido/capturas-motocarga.mjs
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

/** Venezuela: las cuentas fijas del guion de Moto en El Vigía, con la Motocarga abierta ahí. */
/** Motocarga vuelve a cerrarse en este servidor local (sin la apertura del país, el canario se pone en rojo). */
const cerrarMotocarga = async () => {
  await sql(
    "UPDATE servicios_zona SET estado = 'proximamente' WHERE servicio_id = 'motocarga'",
  ).catch(() => null);
  await sql("UPDATE servicios SET estado = 'proximamente' WHERE id = 'motocarga'").catch(
    () => null,
  );
};

async function cuentasVe() {
  await cerrarMotocarga();
  // Si una vuelta anterior se cortó, la moto del conductor de prueba vuelve a ser una moto.
  await sql(
    "UPDATE vehiculos SET carroceria = 'auto' WHERE conductor_id = 'zz-mtve-k' AND carroceria = 'motocarga'",
  ).catch(() => null);
  execFileSync('node', ['scripts/staging/probar-moto-venezuela.mjs'], {
    cwd: RAIZ,
    env: { ...process.env, URL_PRUEBAS: URL, RELOJ_SECRETO: SECRETO, CIUDAD_VE: 'el-vigia' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const IDS = { cliente: 'zz-mtve-c', conductor: 'zz-mtve-k' };
  await sql(SQL_TASA_EJEMPLO);
  const Z = LUGARES.es.zona;
  // Solo en este servidor local: Motocarga abierta en la ciudad, con su tarifa entre la de Moto y la
  // del carro (en producción la pone la semilla C-MOTOCARGA), y los papeles fuera de la foto.
  await sql(
    "INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES ('motocarga', 1)",
  );
  await sql("UPDATE servicios SET estado = 'disponible' WHERE id = 'motocarga'");
  await sql(
    `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('motocarga', '${Z}', 'disponible')
     ON CONFLICT DO UPDATE SET estado = 'disponible'`,
  );
  await sql(
    `UPDATE tarifas_viaje SET activa = 0 WHERE servicio_id = 'motocarga' AND zona_id = '${Z}'`,
  );
  await sql(
    `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo,
       espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento,
       tope_dinamico_pb, redondeo, de_prueba, motivo)
     SELECT 'zz-motocarga-${Date.now().toString(36)}', 'motocarga', zona_id, moneda,
       base * 3 / 2, por_km * 3 / 2, por_minuto * 3 / 2, minimo * 3 / 2,
       espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento,
       tope_dinamico_pb, redondeo, 0, 'Capturas de Motocarga (servidor local)'
       FROM tarifas_viaje WHERE servicio_id = 'moto' AND zona_id = '${Z}' AND activa = 1 LIMIT 1`,
  );
  await sql("DELETE FROM servicio_requisitos WHERE servicio_id = 'motocarga'");
  await sql("DELETE FROM servicio_vehiculo_requisitos WHERE servicio_id = 'motocarga'");
  // El conductor de prueba trabaja con una motocarga mientras se toman las fotos.
  await sql(
    `UPDATE vehiculos SET carroceria = 'motocarga' WHERE id = (SELECT vehiculo_activo_id FROM repartidores WHERE usuario_id = '${IDS.conductor}')`,
  );
  await sql(
    `INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en) VALUES ('${IDS.conductor}', 'motocarga', 'aprobada', 'zz-mtve-a', datetime('now'))
     ON CONFLICT(conductor_id, servicio_id) DO UPDATE SET estado = 'aprobada'`,
  );
  await sql(
    `INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES ('${IDS.conductor}', 'motocarga', 1)
     ON CONFLICT DO UPDATE SET activa = 1`,
  );
  await sql(
    `UPDATE repartidores SET conectado = 1, lat = ${LUGARES.es.origen.lat}, lng = ${LUGARES.es.origen.lng}, ubicacion_en = datetime('now') WHERE usuario_id = '${IDS.conductor}'`,
  );
  return {
    IDS,
    tokens: { cliente: await sesion(IDS.cliente), conductor: await sesion(IDS.conductor) },
    restaurar: async () => {
      await cerrarMotocarga();
      await sql(
        `UPDATE vehiculos SET carroceria = 'auto' WHERE id = (SELECT vehiculo_activo_id FROM repartidores WHERE usuario_id = '${IDS.conductor}') AND carroceria = 'motocarga'`,
      );
    },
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
// Las guías usan «cliente-pedir» y «driver-tipos»; la fila y la pantalla entera son solo para la
// entrega y no van a Docs (C-PAQUETE-DIETA), así que se guardan en `.recorrido`.
const PARA_DOCS = new Set(['cliente-pedir', 'driver-tipos']);
const archivo = (nombre, idioma) => {
  const carpeta = PARA_DOCS.has(nombre) ? SALIDA : join(RAIZ, '.recorrido');
  const p = join(carpeta, `motocarga-${nombre}-${idioma}.png`);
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
    ...devices['Pixel 7'],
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
  const restaurarCiudad = await ciudadNeutra(sql, L.zona, idioma);
  try {
    // ───────── Cliente: la fila «Carga y mudanzas» en Moto, con la Motocarga primera (Venezuela).
    const ctxC = await contexto(L, tokens.cliente, IDS.cliente, idioma);
    await ctxC.addInitScript(
      ([u, b, bm]) => {
        localStorage.setItem(`tumbite.borrador.moto.${u}`, b);
        localStorage.setItem(`tumbite.borrador.motocarga.${u}`, bm);
      },
      [
        IDS.cliente,
        borrador(L),
        borrador(L, {
          pasoEnvio: 'paquete',
          paqueteDescripcion: en ? 'Ten boxes and a chair' : 'Diez cajas y una silla',
        }),
      ],
    );
    const c = await ctxC.newPage();
    await c.goto('/app/ride');
    const fila = c.getByTestId('carga-y-mudanzas');
    await fila.waitFor({ timeout: 60_000 });
    // El anuncio de camiones (C-ANUNCIO-FLOTA-PESADA) se cierra como lo haría la persona.
    await espera(2_500);
    const cerrar = c.getByTestId('anuncio-interno-cerrar').first();
    if (await cerrar.isVisible().catch(() => false)) {
      await cerrar.evaluate((x) => x.click());
      await c
        .getByTestId('anuncio-interno')
        .waitFor({ state: 'hidden', timeout: 10_000 })
        .catch(() => null);
      await espera(800);
    }
    if (!en) await c.getByTestId('carga-motocarga').waitFor({ timeout: 30_000 });
    else if (await c.getByTestId('carga-motocarga').count())
      throw new Error('en Estados Unidos no debe aparecer la Motocarga');
    await fila.scrollIntoViewIfNeeded();
    await espera(1_200);
    await recorte(c, fila, fila, archivo('cliente-fila', idioma));

    if (!en) {
      // ───────── Cliente: la pantalla de Motocarga con su tarjeta y su precio.
      await c.getByTestId('carga-motocarga').evaluate((x) => x.click());
      const tarjeta = c.getByTestId('tipo-motocarga');
      await tarjeta.waitFor({ timeout: 60_000 }).catch(async (x) => {
        await c.screenshot({ path: join(RAIZ, '.recorrido', 'fallo-motocarga-cliente.png') });
        throw x;
      });
      // El precio llega con la cotización.
      await c.waitForFunction(
        () =>
          /\d/.test(
            globalThis.document.querySelector('[data-testid="tipo-motocarga"]')?.textContent ?? '',
          ),
        undefined,
        { timeout: 30_000 },
      );
      await espera(800);
      await c.getByTestId('pasos-barra').first().scrollIntoViewIfNeeded();
      await recorte(
        c,
        c.getByTestId('pasos-barra').first(),
        tarjeta,
        archivo('cliente-pedir', idioma),
      );
      await c.screenshot({ path: archivo('cliente-pantalla', idioma) });
    } else {
      // En inglés, la fila de Estados Unidos es la captura de la guía del cliente.
      await recorte(c, fila, fila, archivo('cliente-pedir', idioma));
    }
    await ctxC.close();

    // ───────── Driver: «Agrega tu vehículo» con «Motocarga» (Venezuela) o «Motorbike» (EE. UU.).
    await sql(
      `UPDATE vehiculos SET carroceria = 'auto' WHERE conductor_id = '${IDS.conductor}' AND carroceria = 'motocarga'`,
    );
    const ctxD = await contexto(L, tokens.conductor, IDS.conductor, idioma);
    const d = await ctxD.newPage();
    try {
      await d.goto('/driver/');
      await d.getByRole('tab', { name: en ? 'Account' : 'Cuenta' }).waitFor({ timeout: 60_000 });
      await espera(1_500);
      await cerrarAvisos(d, en);
      await abrirPerfil(d, en);
      await cerrarAvisos(d, en);
      await d.getByTestId('seccion-vehiculo').first().click();
      await cerrarAvisos(d, en);
      await d.getByTestId('agregar-vehiculo-boton').click();
      await d.getByTestId('vehiculo-tipos').waitFor({ timeout: 30_000 });
      if (en) {
        if (await d.getByTestId('vehiculo-tipo-motocarga').count())
          throw new Error('en Estados Unidos no debe aparecer «Motocarga»');
        await d.getByTestId('vehiculo-tipo-moto').click();
      } else {
        await d.getByTestId('vehiculo-tipo-motocarga').click({ timeout: 30_000 });
        await d.getByTestId('vehiculo-aviso-motocarga').waitFor();
      }
      await espera(800);
      await d
        .getByTestId('pasos-barra')
        .first()
        .evaluate((x) => {
          x.scrollIntoView({ block: 'start' });
          globalThis.scrollBy(0, -90);
        });
      await d.screenshot({ path: archivo('driver-tipos', idioma) });
    } catch (x) {
      await d.screenshot({
        path: join(RAIZ, '.recorrido', `fallo-motocarga-driver-${idioma}.png`),
      });
      throw x;
    } finally {
      await ctxD.close();
    }
  } finally {
    await restaurar().catch(() => null);
    await restaurarCiudad();
  }
}

// Como en capturas-motorraton.mjs: los servicios de pasajeros de Estados Unidos quedan apagados en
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
  await navegador.close();
}
if (ENTREGA) {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta de entregas elegida por quien corre el guion
  mkdirSync(ENTREGA, { recursive: true });
  for (const [p, idioma, nombre] of guardadas)
    if (idioma === 'es') copyFileSync(p, join(ENTREGA, `motocarga-${nombre}.png`));
}
console.log('capturas de la Motocarga listas en docs/capturas/recorrido/motocarga-*.png');

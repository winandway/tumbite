// C-MOTORRATON (9 dic 2026): capturas REALES de «Agrega tu vehículo» de Divoox Driver para la guía
// «Registrar tu motorratón». Contra el servidor local del recorrido (.recorrido, armado con
// scripts/recorrido/preparar.mjs y encendido en su puerto), con la app web real del Driver:
//   - español: el conductor de prueba de Venezuela (donde «Motorratón» aparece) elige «Motorratón» y
//     escribe la marca y el modelo a mano;
//   - inglés: el conductor de prueba de Novi, Michigan (Estados Unidos), con la pantalla de su país
//     (sin la opción) y «Motorbike» (C-CAPTURAS-POR-IDIOMA).
// Datos neutros («Motos Ejemplo», «M110»). Guarda las originales en
// docs/capturas/recorrido/motorraton-<nombre>-<idioma>.png; `npm run recorrido:docs` las pasa a Docs.
// Uso: node scripts/recorrido/capturas-motorraton.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';
import { abrirPerfil } from './altaDriver.mjs';
import { ciudadNeutra } from './neutro.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SECRETO = DATOS.relojSecreto;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'recorrido');

async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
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
    lat: 8.6219,
    lng: -71.6506,
    zona: 'VE-MER-ELVIGIA',
    vehiculo: { marca: 'Motos Ejemplo', modelo: 'M110', anio: '2018', color: 'Rojo' },
    placa: 'AB1C23D',
  },
  en: {
    lat: NOVI.lat,
    lng: NOVI.lng,
    zona: NOVI.id,
    vehiculo: { marca: 'Sample Motors', modelo: 'S110', anio: '2020', color: 'Red' },
    placa: 'ABC1234',
    placaEstado: 'MI',
  },
};

/** El conductor de prueba de Venezuela (aprobado en la ciudad de pruebas). */
async function conductorVe() {
  execFileSync('node', ['scripts/staging/probar-moto-venezuela.mjs'], {
    cwd: RAIZ,
    env: { ...process.env, URL_PRUEBAS: URL, RELOJ_SECRETO: SECRETO, CIUDAD_VE: 'el-vigia' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const a = await interno('moto-ve/armar');
  return { token: a.tokens.conductor, id: a.ids.conductor };
}

/** El conductor de prueba de Estados Unidos, en Novi. */
async function conductorUs() {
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
  return { token: a.tokens.conductorUs, id: a.ids.conductorUs };
}

const navegador = await chromium.launch();
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Cierra la ventana «Confirma tu celular» («Ahora no») si aparece, como lo haría el conductor. */
async function cerrarAvisos(d, en) {
  for (let i = 0; i < 3; i++) {
    const ahoraNo = d.getByText(en ? 'Not now' : 'Ahora no', { exact: true }).first();
    if (!(await ahoraNo.isVisible().catch(() => false))) return;
    await ahoraNo.click().catch(() => {});
    await espera(500);
  }
}

async function capturas(idioma) {
  const en = idioma === 'en';
  // eslint-disable-next-line security/detect-object-injection -- idioma es 'es' o 'en', fijo en este guion
  const L = LUGARES[idioma];
  const c = en ? await conductorUs() : await conductorVe();
  // Un borrador o un vehículo de antes de estas cuentas fijas no se cruza con las fotos.
  await sql(
    `UPDATE vehiculos SET estado = 'retirado' WHERE conductor_id = '${c.id}' AND estado IN ('registrado', 'rechazado')`,
  );
  // Un conductor real ya tiene su ciudad y su celular confirmado: sin eso, «¿Dónde vives?» y
  // «Confirma tu celular» taparían lo que se fotografía.
  await sql(
    `UPDATE usuarios SET telefono_verificado_en = datetime('now'), zona_id = '${L.zona}',
       lugar_pais = '${en ? 'US' : 'VE'}', lugar_estado = '${en ? 'MI' : 'Mérida'}',
       lugar_ciudad = '${en ? 'Novi' : 'El Vigía'}', lugar_id = '${en ? 'us-mi-novi' : 've-mer-el-vigia'}',
       lugar_lat = ${L.lat}, lugar_lng = ${L.lng}, lugar_en = datetime('now') WHERE id = '${c.id}'`,
  );
  await pedir(
    'POST',
    '/datos/conductor/aviso-ia',
    { acepto: true, plataforma: 'web', desde: 'aviso' },
    c.token,
  ).catch(() => null);
  const restaurar = await ciudadNeutra(sql, L.zona, idioma);
  const ctx = await navegador.newContext({
    ...devices['Pixel 7'],
    baseURL: URL,
    locale: en ? 'en-US' : 'es-VE',
    ...(en ? { timezoneId: 'America/Detroit' } : {}),
    geolocation: { latitude: L.lat, longitude: L.lng },
    permissions: ['geolocation'],
  });
  await ctx.addInitScript(
    ([pase, u, i]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
    },
    [c.token, c.id, idioma],
  );
  try {
    const d = await ctx.newPage();
    await d.goto('/driver/');
    await d.getByRole('tab', { name: en ? 'Account' : 'Cuenta' }).waitFor({ timeout: 60_000 });
    await espera(1_500);
    await cerrarAvisos(d, en);
    await abrirPerfil(d, en);
    await cerrarAvisos(d, en);
    await d.getByTestId('seccion-vehiculo').first().click();
    await cerrarAvisos(d, en);
    await d.getByTestId('agregar-vehiculo-boton').click();
    const tipos = d.getByTestId('vehiculo-tipos');
    await tipos.waitFor({ timeout: 30_000 });
    if (en) {
      // En Estados Unidos no aparece: la pantalla de su país, con «Motorbike».
      if (await d.getByTestId('vehiculo-tipo-motorraton').count())
        throw new Error('en Estados Unidos no debe aparecer «Motorratón»');
      await d.getByTestId('vehiculo-tipo-moto').click();
    } else {
      await d.getByTestId('vehiculo-tipo-motorraton').click({ timeout: 30_000 });
      await d.getByTestId('vehiculo-aviso-motorraton').waitFor();
    }
    await espera(800);
    // El título del paso («¿Con qué vas a trabajar?») arriba, con las tarjetas debajo.
    await d
      .getByTestId('pasos-barra')
      .first()
      .evaluate((x) => {
        x.scrollIntoView({ block: 'start' });
        globalThis.scrollBy(0, -90);
      });
    await d.screenshot({ path: join(SALIDA, `motorraton-tipos-${idioma}.png`) });

    await d.getByTestId('pasos-siguiente').click();
    for (const [campo, valor] of Object.entries(L.vehiculo))
      await d.getByTestId(`agregar-${campo}`).fill(valor);
    await d.getByTestId('agregar-placa').fill(L.placa);
    if (L.placaEstado) await d.getByTestId('agregar-placaEstado').fill(L.placaEstado);
    await espera(600);
    await d
      .getByTestId('pasos-barra')
      .first()
      .evaluate((x) => {
        x.scrollIntoView({ block: 'start' });
        globalThis.scrollBy(0, -90);
      });
    await d.screenshot({ path: join(SALIDA, `motorraton-datos-${idioma}.png`) });
  } catch (x) {
    const p = ctx.pages()[0];
    if (p) await p.screenshot({ path: join(RAIZ, '.recorrido', `fallo-motorraton-${idioma}.png`) });
    throw x;
  } finally {
    await ctx.close();
    await restaurar();
  }
}

// Los servicios de pasajeros de Estados Unidos vuelven a quedar apagados en este servidor local: el
// país no está abierto y, encendidos, el canario de servicios se pone en rojo y frena la pasada de
// Venezuela (igual que en capturas-carro.mjs).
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
  await capturas('es');
  await capturas('en');
} finally {
  await apagarPasajerosUs();
  await navegador.close();
}
console.log('capturas del motorratón listas en docs/capturas/recorrido/motorraton-*.png');

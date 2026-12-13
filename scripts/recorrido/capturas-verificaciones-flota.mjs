// C-VERIFICACIONES-FLOTA (12 dic 2026, Richard por Gerencia) — todos los países. Toma, contra un
// servidor LOCAL propio, las capturas de la pantalla Verificaciones del superadmin: la cabecera
// compacta y la franja de flota (motos, autos, camionetas y camiones, con cuántos hay y cuántos están
// conectados), en escritorio y en celular. NO toca el sitio de pruebas ni producción. Datos neutros.
// En español, una ciudad de habla hispana (Ciudad Guayana); en inglés, Estados Unidos (Miami).
// Antes: npm run build -w @tumbite/panel
// Uso: ENTREGAS=~/Documents/Entregas/Divoox/verificaciones-flota PREFIJO=despues \
//        PUERTO_CAMPANA=8831 node scripts/recorrido/capturas-verificaciones-flota.mjs
// PREFIJO=antes toma las mismas pantallas con el código de antes (sin la franja): la comparación.
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas del repositorio y de la entrega */
import { execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from '../docs/ayudaPrivada.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_CAMPANA ?? '8831';
const PREFIJO = process.env.PREFIJO ?? 'despues';
const ENTREGAS = (
  process.env.ENTREGAS ?? '~/Documents/Entregas/Divoox/verificaciones-flota'
).replace(/^~/, homedir());
const DIR = join(RAIZ, '.recorrido');
execSync('node scripts/recorrido/preparar.mjs', {
  cwd: RAIZ,
  stdio: 'inherit',
  env: { ...process.env, SOLO_SERVIDOR: '1', PUERTO_RECORRIDO: PUERTO },
});
cpSync(join(RAIZ, 'apps/panel/dist'), join(DIR, 'sitio'), { recursive: true });
const DATOS = JSON.parse(readFileSync(join(DIR, 'datos.json'), 'utf8'));
const URL = DATOS.url;
mkdirSync(ENTREGAS, { recursive: true });
mkdirSync(ORIGINALES_PRIVADAS, { recursive: true });
mkdirSync(CAPTURAS_PRIVADAS, { recursive: true });
// Las capturas de la guía «verifications-fleet» de la ayuda interna (privadas, fuera del repositorio):
//   verificaciones-flota-franja-<es|en> → la franja de flota de la ciudad filtrada
//   verificaciones-flota-motos-<es|en>  → la lista filtrada al tocar la ficha Motos
async function paraLaAyuda(pagina, nombre) {
  const png = join(ORIGINALES_PRIVADAS, `${nombre}.png`);
  await pagina.screenshot({ path: png });
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '82',
    png,
    '-o',
    join(CAPTURAS_PRIVADAS, `${nombre}.webp`),
  ]);
  console.log(`ayuda interna: ${nombre}`);
}

const servidor = spawn(
  'npx',
  [
    'wrangler',
    'dev',
    '-c',
    '.recorrido/wrangler.jsonc',
    '--port',
    PUERTO,
    '--persist-to',
    '.recorrido/estado',
  ],
  { cwd: RAIZ, stdio: 'ignore', detached: true },
);
const apagar = () => {
  try {
    process.kill(-servidor.pid);
  } catch {
    /* ya estaba apagado */
  }
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.88.0.${++ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const sql = (q) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, {
    'x-reloj-secreto': DATOS.relojSecreto,
  });

// Cada conductor: [nombre, vehículos [tipo, carrocería, marca, modelo], conectado, verificación].
const FLOTA = [
  ['moto', 'auto', 'Motos Divoox', 'M150'],
  ['moto', 'auto', 'Motos Divoox', 'M150'],
  ['moto', 'auto', 'Motos Divoox', 'M200'],
  ['moto', 'auto', 'Motos Divoox', 'M200'],
  ['moto', 'auto', 'Motos Divoox', 'M150'],
  ['moto', 'auto', 'Motos Divoox', 'M125'],
  ['moto', 'auto', 'Motos Divoox', 'M125'],
  ['carro', 'auto', 'Autos Divoox', 'Sedán'],
  ['carro', 'auto', 'Autos Divoox', 'Sedán'],
  ['carro', 'auto', 'Autos Divoox', 'Compacto'],
  ['carro', 'camioneta', 'Autos Divoox', 'Rústico'],
  ['carro', 'pickup_doble', 'Autos Divoox', 'Doble cabina'],
  ['carro', 'camion_350', 'Camiones Divoox', 'Estacas'],
  ['carro', 'camion_mudanza', 'Camiones Divoox', 'Mudanza'],
];
const CONECTADOS = new Set([0, 1, 4, 7, 10, 13]);
const POR_REVISAR = new Set([2, 5, 8, 11]);
const L = {
  es: {
    locale: 'es-US',
    zona: ['VE-BOL-GUAYANA', 'Ciudad Guayana', 'VE', 'America/Caracas', 8.2972, -62.7114],
    otra: ['VE-MER-ELVIGIA', 'El Vigía', 'VE', 'America/Caracas', 8.6136, -71.6566],
    nombres: [
      'Andrés Rojas',
      'Beatriz Molina',
      'Carlos Peña',
      'Daniela Suárez',
      'Ernesto Villa',
      'Fabiola Reyes',
      'Gustavo Lara',
      'Helena Duarte',
      'Iván Castillo',
      'Julia Navarro',
      'Kevin Ortega',
      'Laura Méndez',
      'Mario Quintero',
      'Nora Salazar',
    ],
    placa: 'VE',
  },
  en: {
    locale: 'en-US',
    zona: ['US-FL-MIAMI', 'Miami', 'US', 'America/New_York', 25.7617, -80.1918],
    otra: ['US-MI-NOVI', 'Novi', 'US', 'America/Detroit', 42.4806, -83.4755],
    nombres: [
      'Michael Brown',
      'Sarah Miller',
      'James Wilson',
      'Emily Davis',
      'Robert Moore',
      'Jessica Taylor',
      'David Clark',
      'Ashley Lewis',
      'Daniel Walker',
      'Megan Hall',
      'Brian Young',
      'Rachel King',
      'Steven Wright',
      'Laura Scott',
    ],
    placa: 'FL',
  },
};
const comilla = (t) => `'${String(t).replaceAll("'", "''")}'`;

async function sembrar(idioma) {
  const T = L[idioma];
  for (const [id, nombre, pais, tz, lat, lng] of [T.zona, T.otra])
    await sql(`INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
               VALUES ('${id}', ${comilla(nombre)}, '${pais}', 'USD', '${tz}', ${lat}, ${lng}, 20, 1)`);
  for (const [i, v] of FLOTA.entries()) {
    const id = `flota-${idioma}-${i}`;
    const veh = `veh-${idioma}-${i}`;
    const [tipo, carroceria, marca, modelo] = v;
    const zona = T.zona[0];
    const pendiente = POR_REVISAR.has(i);
    await sql(`INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash, zona_id, telefono)
               VALUES ('${id}', '${id}@ejemplo.com', ${comilla(T.nombres[i])}, 'repartidor', 'x', '${zona}', '+1305555${String(1000 + i)}')`);
    await sql(`INSERT OR IGNORE INTO vehiculos (id, conductor_id, tipo, carroceria, marca, modelo, anio, color, placa, placa_estado, estado, aprobado_en)
               VALUES ('${veh}', '${id}', '${tipo}', '${carroceria}', ${comilla(marca)}, ${comilla(modelo)}, 2022, 'Negro',
                       'EJ${idioma.toUpperCase()}${String(100 + i)}', '${T.placa}', 'aprobado', datetime('now'))`);
    await sql(`INSERT OR IGNORE INTO repartidores (usuario_id, zona_id, codigo, ciudad_elegida_en, ubicacion_en, lat, lng)
               VALUES ('${id}', '${zona}', 'EJ-${idioma.toUpperCase()}-${String(100 + i)}', datetime('now'), datetime('now'), ${T.zona[4]}, ${T.zona[5]})`);
    await sql(
      `UPDATE repartidores SET vehiculo_activo_id = '${veh}', conectado = ${CONECTADOS.has(i) ? 1 : 0} WHERE usuario_id = '${id}'`,
    ).catch((e) => console.error('conectar', id, e.message));
    await sql(`INSERT OR REPLACE INTO kyc (usuario_id, estado, doc_tipo, enviado_en, revisado_en)
               VALUES ('${id}', '${pendiente ? 'pendiente' : 'aprobado'}', 'identificacion',
                       datetime('now', '-${i + 1} hours'), ${pendiente ? 'NULL' : "datetime('now')"})`);
  }
  // Los aprobados quedan en «Pueden trabajar»: el servicio abierto en la ciudad, su habilitación, los
  // papeles del vehículo y la foto de la cara (la misma regla del reparto).
  await sql(
    `INSERT OR REPLACE INTO servicios_zona (zona_id, servicio_id, estado) VALUES ('${T.zona[0]}', 'comida', 'disponible')`,
  );
  // Un comercio aprobado en la ciudad: sin comercios, Comida no cuenta como servicio que se recibe.
  await sql(`INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash, zona_id)
             VALUES ('comercio-${idioma}', 'comercio-${idioma}@ejemplo.com', 'Comercio Ejemplo', 'restaurante', 'x', '${T.zona[0]}')`);
  await sql(`INSERT OR IGNORE INTO restaurantes (id, dueno_id, nombre, direccion, lat, lng, estado, abierto, zona_id, tipo_comercio, tiempo_prep_min)
             VALUES ('comercio-${idioma}', 'comercio-${idioma}', 'Comercio Ejemplo', 'Calle Ejemplo 1', ${T.zona[4]}, ${T.zona[5]}, 'aprobado', 1, '${T.zona[0]}', 'restaurante', 15)`);
  for (const i of FLOTA.keys()) {
    if (POR_REVISAR.has(i)) continue;
    const id = `flota-${idioma}-${i}`;
    await sql(
      `INSERT OR REPLACE INTO habilitaciones (conductor_id, servicio_id, estado) VALUES ('${id}', 'comida', 'aprobada')`,
    );
    for (const doc of ['registro', 'seguro'])
      await sql(`INSERT OR IGNORE INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado)
                 VALUES ('doc-${idioma}-${i}-${doc}', 'veh-${idioma}-${i}', '${doc}', 'vehiculos/ejemplo', 'aprobado')`);
    await sql(`UPDATE kyc SET selfie = 'kyc/ejemplo' WHERE usuario_id = '${id}'`);
    // Cada requisito obligatorio del servicio, cumplido (a nivel de persona o de su vehículo).
    await sql(`INSERT OR IGNORE INTO cumplimientos (conductor_id, vehiculo_id, requisito, estado, fuente)
               SELECT '${id}', CASE rd.nivel WHEN 'vehiculo' THEN 'veh-${idioma}-${i}' ELSE '' END, sr.requisito, 'aprobado', 'revision_manual'
                 FROM servicio_requisitos sr JOIN requisitos_def rd ON rd.requisito = sr.requisito
                WHERE sr.servicio_id = 'comida' AND sr.obligatorio = 1`);
  }
  // Quien tiene dos vehículos: sale en las dos fichas, y en el total cuenta una sola vez.
  await sql(`INSERT OR IGNORE INTO vehiculos (id, conductor_id, tipo, carroceria, marca, modelo, anio, color, placa, placa_estado, estado, aprobado_en)
             VALUES ('veh-${idioma}-doble', 'flota-${idioma}-7', 'moto', 'auto', 'Motos Divoox', 'M150', 2021, 'Rojo',
                     'EJ${idioma.toUpperCase()}900', '${T.placa}', 'aprobado', datetime('now'))`);
  // Otra ciudad, para que se vea que la franja sigue al filtro.
  const o = `flota-${idioma}-otra`;
  await sql(`INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash, zona_id)
             VALUES ('${o}', '${o}@ejemplo.com', ${comilla(idioma === 'es' ? 'Óscar Parra' : 'Oliver Parker')}, 'repartidor', 'x', '${T.otra[0]}')`);
  await sql(`INSERT OR IGNORE INTO vehiculos (id, conductor_id, tipo, carroceria, marca, modelo, anio, color, placa, placa_estado, estado, aprobado_en)
             VALUES ('veh-${idioma}-otra', '${o}', 'moto', 'auto', 'Motos Divoox', 'M150', 2022, 'Negro', 'EJ${idioma.toUpperCase()}901', '${T.placa}', 'aprobado', datetime('now'))`);
  await sql(`INSERT OR IGNORE INTO repartidores (usuario_id, zona_id, codigo, ciudad_elegida_en)
             VALUES ('${o}', '${T.otra[0]}', 'EJ-${idioma.toUpperCase()}-901', datetime('now'))`);
  await sql(`INSERT OR REPLACE INTO kyc (usuario_id, estado, doc_tipo, enviado_en, revisado_en)
             VALUES ('${o}', 'aprobado', 'identificacion', datetime('now', '-1 day'), datetime('now'))`);
}

let navegador;
try {
  for (let i = 0; ; i++) {
    const ok = await fetch(`${URL}/datos/salud`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) break;
    if (i > 90) throw new Error('el servidor local no encendió');
    await espera(2000);
  }
  const reg = await pedir('POST', '/datos/cuentas/registro', {
    nombre: 'Divoox Soporte',
    correo: DATOS.correoEquipo,
    clave: DATOS.clave,
    rol: 'cliente',
    idioma: 'es',
  }).catch(() => null);
  if (reg) await pedir('POST', '/datos/cuentas/hacer-admin', { semilla: DATOS.semilla }, reg.token);
  const token = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave })
  ).token;
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, token)).ruta;
  navegador = await chromium.launch();

  for (const idioma of ['es', 'en']) {
    const T = L[idioma];
    await sembrar(idioma);
    for (const [ancho, alto, nombre] of [
      [1440, 900, 'escritorio'],
      [375, 812, 'celular'],
    ]) {
      const ctx = await navegador.newContext({
        baseURL: URL,
        viewport: { width: ancho, height: alto },
        deviceScaleFactor: ancho < 600 ? 2 : 1,
        locale: T.locale,
      });
      await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
      await ctx.addCookies([
        { name: 'tumbite_sesion', value: token, domain: 'localhost', path: '/', httpOnly: true },
      ]);
      const s = await ctx.newPage();
      const foto = async (que, completa = false) => {
        await espera(900);
        const archivo = join(ENTREGAS, `${PREFIJO}-${nombre}-${que}-${idioma}.png`);
        await s.screenshot({ path: archivo, fullPage: completa });
        const sobra = await s.evaluate(
          () => globalThis.document.documentElement.scrollWidth - globalThis.innerWidth,
        );
        console.log(`captura: ${PREFIJO}-${nombre}-${que}-${idioma} (sobra a lo ancho: ${sobra})`);
      };
      // Cada pasada empieza sin filtros guardados (la anterior dejó los suyos en la cuenta).
      await sql("DELETE FROM preferencias_internas WHERE pantalla = 'verificaciones'").catch(
        () => {},
      );
      await s.goto(`/panel/${ruta}/verifications`);
      await s.getByTestId('kyc-lista').waitFor({ timeout: 60_000 });
      await s.getByText(T.nombres[2]).first().waitFor({ timeout: 30_000 });
      await foto('arriba');
      // La ciudad filtrada: la franja de flota (si ya existe) es la de esa ciudad. En el celular los
      // filtros están plegados: se abren con «Filtros».
      const plegar = s.getByTestId('kyc-filtros-boton');
      if (ancho < 600 && (await plegar.count()))
        for (let i = 0; i < 4 && (await plegar.getAttribute('aria-expanded')) !== 'true'; i++) {
          await plegar.click();
          await espera(500);
        }
      // El primer toque de la página puede gastarse en encender la alarma: se insiste hasta que abra.
      const boton = s.getByTestId('selector-ciudad-ciudad');
      const buscador = s.locator('.selector-ciudad-pop input[type="search"]').first();
      for (let i = 0; i < 4 && !(await buscador.isVisible()); i++) {
        await boton.click();
        await espera(700);
        console.log(
          `selector: intento ${i + 1}, abierto=${await boton.getAttribute('aria-expanded')}`,
        );
      }
      await buscador.waitFor({ timeout: 15_000 });
      await buscador.fill(T.zona[1]);
      await espera(300);
      await buscador.press('Enter');
      await espera(600);
      await s.getByText(T.nombres[2]).first().waitFor({ timeout: 30_000 });
      if (ancho < 600 && (await plegar.count())) {
        await foto('filtros-abiertos', true);
        await plegar.click();
      }
      await foto('ciudad');
      const flota = s.getByTestId('flota-verificaciones');
      if (await flota.count()) {
        await s.getByTestId('flota-moto').waitFor({ timeout: 30_000 });
        if (ancho >= 600 && PREFIJO === 'despues')
          await paraLaAyuda(s, `verificaciones-flota-franja-${idioma}`);
        await s.getByTestId('flota-moto').click();
        await s.getByTestId('flota-filtro').waitFor({ timeout: 30_000 });
        await espera(900);
        await foto('motos', ancho < 600);
        if (ancho >= 600 && PREFIJO === 'despues')
          await paraLaAyuda(s, `verificaciones-flota-motos-${idioma}`);
        await s.getByTestId('flota-moto').click();
        const tuerca = s.getByTestId('ajustes-verificaciones');
        if (await tuerca.count()) {
          await tuerca.click();
          await foto('tuerca');
        }
      }
      await ctx.close();
    }
  }
} finally {
  await navegador?.close();
  apagar();
}
console.log(`listo: ${ENTREGAS}`);

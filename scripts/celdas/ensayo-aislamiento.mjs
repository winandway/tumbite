#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: archivos fijos de la Mac y conteos por código de estado */
// C-BASE-POR-PAIS (V4, página 6, 17 dic 2026) — Venezuela. La prueba de aislamiento, SOLO en la vista
// previa de una rama: con Carabobo ya mudado a su base, se satura esa base con muchos conductores de
// Valencia abriendo Driver a la vez, y al mismo tiempo se mide Mérida (El Vigía, en la central): sus
// lecturas y, aparte, el guion de Moto de El Vigía (crear y aceptar viajes de verdad).
//
// Uso: node scripts/celdas/ensayo-aislamiento.mjs <rama> [--segundos 120] [--hilos 80] [--sin-carga]
//   Las cuentas son las de sembrar-ensayo.mjs (clave en ~/.config/tumbite/ensayo-celdas-clave).
//   Imprime un JSON con los números de las dos regiones.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { nombreVistaPrevia, urlVistaPrevia } from '../vista-previa/reglas.mjs';

const rama = process.argv[2];
if (!rama) {
  console.error(
    'Uso: node scripts/celdas/ensayo-aislamiento.mjs <rama> [--segundos 120] [--hilos 80]',
  );
  process.exit(2);
}
const arg = (n, d) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? Number(process.argv[i + 1]) : d;
};
const SEGUNDOS = arg('--segundos', 120);
const HILOS = arg('--hilos', 80);
const SIN_CARGA = process.argv.includes('--sin-carga');
const URL = urlVistaPrevia(nombreVistaPrevia(rama));
if (!/^https:\/\/divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev$/.test(URL))
  throw new Error(`PARADA: ${URL} no es una vista previa`);
const CLAVE = readFileSync(
  join(homedir(), '.config', 'tumbite', 'ensayo-celdas-clave'),
  'utf8',
).trim();

async function pedir(metodo, ruta, { token, cuerpo } = {}) {
  const t0 = performance.now();
  try {
    const r = await fetch(`${URL}${ruta}`, {
      method: metodo,
      headers: {
        'content-type': 'application/json',
        'x-idioma': 'es',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const texto = await r.text();
    return { estado: r.status, ms: performance.now() - t0, texto };
  } catch (e) {
    return { estado: 0, ms: performance.now() - t0, texto: String(e) };
  }
}

async function entrar(correo) {
  let ultimo = '';
  for (let i = 0; i < 8; i++) {
    const r = await pedir('POST', '/datos/cuentas/entrar', { cuerpo: { correo, clave: CLAVE } });
    if (r.estado === 200) return JSON.parse(r.texto).token;
    ultimo = `${r.estado} ${r.texto.slice(0, 160)}`;
    // El freno de intentos por dirección (429) pide esperar; los demás fallos, un respiro corto.
    await new Promise((x) => setTimeout(x, r.estado === 429 ? 15_000 : 1500 * (i + 1)));
  }
  throw new Error(`no pude entrar con ${correo}: ${ultimo}`);
}

const pct = (xs, p) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]);
};
function resumen(medidas) {
  const porEstado = {};
  for (const m of medidas) porEstado[m.estado] = (porEstado[m.estado] ?? 0) + 1;
  const malas = medidas.filter((m) => m.estado === 0 || m.estado >= 500);
  const saturada = medidas.filter((m) =>
    /overloaded|busy|no está disponible/i.test(m.texto),
  ).length;
  return {
    peticiones: medidas.length,
    porEstado,
    errores: malas.length,
    erroresPct: medidas.length ? +((100 * malas.length) / medidas.length).toFixed(2) : 0,
    respuestasDeBaseSaturada: saturada,
    p50: pct(
      medidas.map((m) => m.ms),
      50,
    ),
    p95: pct(
      medidas.map((m) => m.ms),
      95,
    ),
    p99: pct(
      medidas.map((m) => m.ms),
      99,
    ),
  };
}

// Lo que abre Driver (las rutas más caras del arranque medido el 18 dic).
const ARRANQUE = [
  '/datos/repartidor/saldo-prepago',
  '/datos/conductor/que-te-falta',
  '/datos/repartidor/avisos',
  '/datos/conductor/verificacion',
  '/datos/cuentas/yo/regalo',
  '/datos/repartidor/estado',
  '/datos/billetera',
];

console.error(`[ensayo] entrando con conductores de Valencia y El Vigía en ${URL}`);
const tokCar = [];
for (let i = 0; i < Math.min(40, HILOS); i++)
  tokCar.push(await entrar(`zz-ens-car-k-${i}@ejemplo.com`));
const tokMer = [];
for (let i = 0; i < 4; i++) tokMer.push(await entrar(`zz-ens-mer-k-${i}@ejemplo.com`));
console.error(`[ensayo] ${tokCar.length} sesiones de Valencia y ${tokMer.length} de El Vigía`);

const fin = Date.now() + SEGUNDOS * 1000;
const medCar = [];
const medMer = [];
async function hiloCarga(n) {
  const token = tokCar[n % tokCar.length];
  while (Date.now() < fin)
    for (const ruta of ARRANQUE) {
      if (Date.now() >= fin) return;
      medCar.push(await pedir('GET', ruta, { token }));
    }
}
async function hiloMerida(n) {
  const token = tokMer[n % tokMer.length];
  while (Date.now() < fin) {
    for (const ruta of ARRANQUE) medMer.push(await pedir('GET', ruta, { token }));
    await new Promise((x) => setTimeout(x, 500));
  }
}
const t0 = Date.now();
await Promise.all([
  ...(SIN_CARGA ? [] : Array.from({ length: HILOS }, (_, n) => hiloCarga(n))),
  ...Array.from({ length: 4 }, (_, n) => hiloMerida(n)),
]);
const salud = await pedir('GET', '/datos/salud');
let celdas = null;
try {
  celdas = JSON.parse(salud.texto).celdas;
} catch {
  /* sin salud legible */
}
console.log(
  JSON.stringify(
    {
      url: URL,
      segundos: Math.round((Date.now() - t0) / 1000),
      hilosCarabobo: SIN_CARGA ? 0 : HILOS,
      carabobo: resumen(medCar),
      meridaLecturas: resumen(medMer),
      salud: { estado: salud.estado, celdas },
    },
    null,
    2,
  ),
);

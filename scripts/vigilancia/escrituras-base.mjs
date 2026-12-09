/* eslint-disable security/detect-non-literal-fs-filename -- rutas fijas de la Mac (~/.config y ~/Gerencia) */
// C-ALARMA-ESCRITURAS (3 dic 2026, Gerencia; regla de costos: «la nube tiene presupuesto de
// escrituras»). Cada mañana mira cuántas filas escribió AYER la base de producción de Divoox y, si
// pasó del 80 % del tope diario, deja el aviso a Gerencia (~/Gerencia/ALERTAS-MAC.md) con las tablas
// culpables. Solo LEE las estadísticas de Cloudflare: no toca la base.
// Lo corre la Mac a diario (com.windoce.divoox.escrituras-base, 06:30). A mano:
//   node scripts/vigilancia/escrituras-base.mjs [AAAA-MM-DD]
// La sesión de Cloudflare es la del proyecto (HOME=~/.tumbite-cloudflare); el guion la refresca.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Tope diario de filas escritas de la base de producción (regla de costos). */
export const TOPE_DIARIO = 10_000;
/** Desde aquí se avisa. */
export const UMBRAL_AVISO = 0.8;
const CUENTA = '4d9e131f2c18bc10ac4700d689d5556c';
const BASE_PRODUCCION = '6f8a4025-29cb-4624-a382-6c742f41fb52';

/** Tabla y tipo de una consulta («INSERT», «UPDATE», «DELETE»), o null si no escribe. */
export function tablaDe(consulta) {
  const palabras = String(consulta).trim().split(/\s+/);
  const verbo = (palabras[0] ?? '').toUpperCase();
  if (!['INSERT', 'REPLACE', 'UPDATE', 'DELETE'].includes(verbo)) return null;
  // Salta «OR IGNORE», «INTO», «FROM»: la tabla es la primera palabra que no es de SQL.
  const resto = palabras.slice(1);
  if ((resto.at(0) ?? '').toUpperCase() === 'OR') resto.splice(0, 2);
  if (['INTO', 'FROM'].includes((resto.at(0) ?? '').toUpperCase())) resto.shift();
  const tabla = (resto.at(0) ?? '').replace(/["`]/g, '').replace(/\(.*$/, '');
  if (!tabla) return null;
  return { tabla, tipo: verbo === 'REPLACE' ? 'INSERT' : verbo };
}

/** Suma las filas escritas por tabla y tipo; de mayor a menor. */
export function repartoPorTabla(grupos) {
  const suma = new Map();
  let total = 0;
  for (const g of grupos) {
    const filas = Number(g?.sum?.rowsWritten ?? 0);
    if (!filas) continue;
    total += filas;
    const t = tablaDe(g?.dimensions?.query ?? '') ?? { tabla: '(otra)', tipo: '?' };
    const clave = `${t.tipo} ${t.tabla}`;
    suma.set(clave, (suma.get(clave) ?? 0) + filas);
  }
  const tablas = [...suma.entries()]
    .map(([clave, filas]) => ({ clave, filas }))
    .sort((a, b) => b.filas - a.filas);
  return { total, tablas };
}

/** El aviso para Gerencia, o null si el día quedó por debajo del umbral. */
export function avisoDelDia(dia, reparto, tope = TOPE_DIARIO) {
  const parte = reparto.total / tope;
  if (parte < UMBRAL_AVISO) return null;
  const culpables = reparto.tablas
    .slice(0, 3)
    .map((t) => `${t.clave} ${t.filas.toLocaleString('es')}`)
    .join(', ');
  const icono = parte >= 1 ? '🔴' : '🟡';
  return `${icono} Divoox: la base de producción escribió ${reparto.total.toLocaleString('es')} filas el ${dia} (${Math.round(parte * 100)} % del tope de ${tope.toLocaleString('es')}). Culpables: ${culpables}. Detalle: ~/.config/tumbite/escrituras-base/${dia}.txt`;
}

/** Ayer en UTC (las estadísticas de Cloudflare van por día UTC). */
export function ayerUtc(ahora = new Date()) {
  return new Date(ahora.getTime() - 86_400_000).toISOString().slice(0, 10);
}

function tokenCloudflare() {
  const casa = join(homedir(), '.tumbite-cloudflare');
  // Refresca la sesión (el token de la sesión dura poco); solo lee la cuenta.
  execFileSync('npx', ['-y', 'wrangler', 'whoami'], {
    env: { ...process.env, HOME: casa },
    stdio: 'ignore',
  });
  const config = join(casa, 'Library', 'Preferences', '.wrangler', 'config', 'default.toml');
  const t = /oauth_token\s*=\s*"([^"]+)"/.exec(readFileSync(config, 'utf8'))?.[1];
  if (!t) throw new Error('No hay sesión de Cloudflare del proyecto (~/.tumbite-cloudflare).');
  return t;
}

async function gruposDelDia(dia, token) {
  const query = `query($a:String!,$d:String!,$b:String!){viewer{accounts(filter:{accountTag:$a}){
    d1QueriesAdaptiveGroups(limit:1000,filter:{date:$d,databaseId:$b},orderBy:[sum_rowsWritten_DESC]){
      sum{rowsWritten} count dimensions{query}}}}}`;
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { a: CUENTA, d: dia, b: BASE_PRODUCCION } }),
  });
  const d = await r.json();
  if (d.errors?.length) throw new Error(`Cloudflare: ${JSON.stringify(d.errors).slice(0, 300)}`);
  return d.data.viewer.accounts[0].d1QueriesAdaptiveGroups;
}

async function principal() {
  const dia = process.argv[2] || ayerUtc();
  const carpeta = join(homedir(), '.config', 'tumbite', 'escrituras-base');
  mkdirSync(carpeta, { recursive: true, mode: 0o700 });
  const alertas = join(homedir(), 'Gerencia', 'ALERTAS-MAC.md');
  const hora = new Date().toISOString().slice(0, 16).replace('T', ' ');
  let reparto;
  try {
    reparto = repartoPorTabla(await gruposDelDia(dia, tokenCloudflare()));
  } catch (e) {
    // Si no se pudo medir, también se avisa: una alarma callada no sirve.
    const linea = `- ${hora} 🟡 Divoox: no se pudo medir las escrituras de la base del ${dia}: ${String(e?.message ?? e).slice(0, 200)}\n`;
    if (existsSync(join(homedir(), 'Gerencia'))) appendFileSync(alertas, linea);
    console.error(linea.trim());
    process.exit(1);
  }
  const detalle = [
    `Escrituras de la base de producción, ${dia} (UTC): ${reparto.total} filas (tope ${TOPE_DIARIO}).`,
    ...reparto.tablas.slice(0, 40).map((t) => `${String(t.filas).padStart(6)}  ${t.clave}`),
  ].join('\n');
  writeFileSync(join(carpeta, `${dia}.txt`), `${detalle}\n`);
  console.log(detalle);
  const aviso = avisoDelDia(dia, reparto);
  if (aviso && existsSync(join(homedir(), 'Gerencia')))
    appendFileSync(alertas, `- ${hora} ${aviso}\n`);
  if (aviso) console.log(aviso);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await principal();

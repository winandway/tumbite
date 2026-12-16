// C-MANIFIESTO-ESTABLE (15 dic 2026, contrapropuesta aceptada por Gerencia): la etiqueta
// divoox-estable-1.0 registra el sistema entero —commit, servidor publicado, versiones de las tres
// apps en cada tienda, Workers externos, esquema y migraciones, celdas y palancas encendidas— y
// nunca un secreto. Un tag no restaura datos: esto dice QUÉ estaba en la calle para volver a armarlo.
//
// Uso (en la Mac, el día de la etiqueta):
//   node scripts/estable/manifiesto.mjs --etiqueta divoox-estable-1.0 \
//     [--palancas] [--externos archivo.json] [--final] [--salida docs/versiones/divoox-estable-1.0.json]
// --palancas: lee la tabla config de producción, SOLO con SELECT (llave del llavero de la Mac).
// --externos: JSON con { tiendas: { cliente|driver|merchant: { android, ios } }, workers: { nombre: version } },
//   lo arma el puesto tiendas-lanzamientos (Play Console, App Store Connect) y guardia-produccion
//   (versiones de los Workers). --final: falla si falta algo.
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- archivos fijos del repositorio y la ruta de salida que da quien corre el guion */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

const INTERRUPTOR =
  /^(si|sí|no|true|false|0|1|on|off|encendido|apagado|piloto|bloqueo|auditoria)$/i;
const CLAVE_SECRETA =
  /(secret|token|key|password|contrase|webhook|credencial)|(^|_)(api|clave|llave|firma|sk|pk|vapid)(_|$)/i;
const VALOR_LLAVE = /^(sk|pk|rk|whsec|ghp|xox[bap])_|^[A-Za-z0-9_-]{32,}$/;
const APPS = ['cliente', 'driver', 'merchant'];
const TIENDAS = ['android', 'ios'];

/** Las palancas que se pueden escribir: interruptores con su valor; lo demás, sin valor; lo secreto, fuera. */
export function filtrarPalancas(filas) {
  const visibles = [];
  const omitidas = [];
  for (const { clave, valor } of filas ?? []) {
    if (!clave || CLAVE_SECRETA.test(clave)) continue;
    const v = String(valor ?? '').trim();
    if (INTERRUPTOR.test(v) && !VALOR_LLAVE.test(v)) visibles.push({ clave, valor: v });
    else omitidas.push({ clave, valor: '(omitido)' });
  }
  const orden = (a, b) => a.clave.localeCompare(b.clave);
  return [...visibles.sort(orden), ...omitidas.sort(orden)];
}

/** Lo que le falta a un manifiesto para ser el de la versión final (vacío = completo). */
export function validarManifiesto(m) {
  const faltan = [];
  if (!/^[0-9a-f]{40}$/.test(m?.commit ?? '')) faltan.push('commit completo');
  const sc = m?.servidor?.commit ?? '';
  if (!sc || !(m?.commit ?? '').startsWith(sc))
    faltan.push(`servidor publicado = commit de la etiqueta (publicado: ${sc || 'desconocido'})`);
  if (!m?.esquema?.schemaSha256 || !m?.esquema?.columnasSha256) faltan.push('esquema (huellas)');
  if (!m?.celdas) faltan.push('celdas');
  if (!m?.palancas?.length) faltan.push('palancas encendidas');
  for (const app of APPS)
    for (const t of TIENDAS)
      if (!m?.externos?.tiendas?.[app]?.[t]) faltan.push(`tiendas: ${app} ${t}`);
  if (!Object.keys(m?.externos?.workers ?? {}).length) faltan.push('workers externos');
  return faltan;
}

// ——— Lectura (solo en la línea de comandos) ———

const sha256 = (archivo) => createHash('sha256').update(readFileSync(archivo)).digest('hex');
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();

function esquema() {
  const sql = readFileSync('schema.sql', 'utf8');
  const columnas = 'apps/servidor/src/esquemaColumnas.ts';
  return {
    schemaSha256: sha256('schema.sql'),
    columnasSha256: existsSync(columnas) ? sha256(columnas) : null,
    tablas: (sql.match(/CREATE TABLE IF NOT EXISTS/g) ?? []).length,
    // esquemaColumnas.ts lo genera scripts/generar-columnas.mjs: una línea de 4 espacios por columna.
    columnas: existsSync(columnas)
      ? (readFileSync(columnas, 'utf8').match(/^ {4}"[a-z0-9_]+"/gm) ?? []).length
      : 0,
  };
}

function celdas() {
  try {
    const hay = git('grep', '-l', 'CELDAS_ENCENDIDAS', '--', 'apps/servidor/src');
    return hay
      ? `código de celdas presente (${hay.split('\n').length} archivos); ver CELDAS_ENCENDIDAS`
      : '';
  } catch {
    return 'una sola base (sin celdas)';
  }
}

async function servidorPublicado() {
  const r = await fetch('https://divoox.com/datos/version', { cache: 'no-store' });
  const j = await r.json();
  return j.servidor ?? {};
}

async function palancasDeProduccion() {
  const llave = execFileSync(
    'security',
    ['find-generic-password', '-a', 'tumbite', '-s', 'yadominios-llave-ia-tumbite', '-w'],
    { encoding: 'utf8' },
  ).trim();
  const r = await fetch('https://yapanel.yadominios.com/api/sitio/v1/consultar_base', {
    method: 'POST',
    headers: { authorization: `Bearer ${llave}`, 'content-type': 'application/json' },
    body: JSON.stringify({ sql: 'SELECT clave, valor FROM config' }),
  });
  if (!r.ok) throw new Error(`consulta de palancas: ${r.status}`);
  const j = await r.json();
  const filas = j?.resultado?.results ?? j?.results;
  if (!Array.isArray(filas)) throw new Error('consulta de palancas: respuesta sin filas');
  return filtrarPalancas(filas);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const valor = (n) => {
    const i = args.indexOf(n);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const m = {
    etiqueta: valor('--etiqueta') ?? 'borrador',
    fecha: new Date().toISOString(),
    commit: git('rev-parse', 'HEAD'),
    servidor: await servidorPublicado(),
    apps: Object.fromEntries(
      [
        ['cliente', 'apps/cliente/app.json'],
        ['driver', 'apps/repartidor/app.json'],
        ['merchant', 'apps/restaurante/app.json'],
      ].map(([n, f]) => {
        const e = JSON.parse(readFileSync(f, 'utf8')).expo;
        return [
          n,
          { version: e.version, android: e.android?.package, ios: e.ios?.bundleIdentifier },
        ];
      }),
    ),
    esquema: esquema(),
    celdas: celdas(),
    palancas: args.includes('--palancas') ? await palancasDeProduccion() : [],
    externos: valor('--externos') ? JSON.parse(readFileSync(valor('--externos'), 'utf8')) : {},
  };
  const faltan = validarManifiesto(m);
  const texto = `${JSON.stringify({ ...m, faltan }, null, 2)}\n`;
  const salida = valor('--salida');
  if (salida) {
    mkdirSync(dirname(salida), { recursive: true });
    writeFileSync(salida, texto);
  } else process.stdout.write(texto);
  if (args.includes('--final') && faltan.length) {
    console.error(`C-MANIFIESTO-ESTABLE: falta ${faltan.join('; ')}`);
    process.exit(1);
  }
}

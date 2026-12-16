// C-ENSAYO-RECUPERACION (16 dic 2026, orden de Gerencia en el plan de la versión estable 1.1) — todos los
// países. Ensaya la recuperación de la base de punta a punta, SOLO en una vista previa por rama
// (C-VISTA-PREVIA-RAMA): su propia base D1 «divoox-preview-<rama>», que se crea y se borra sola.
// Nunca producción ni la base del sitio de pruebas compartido: el guion se niega con esas bases.
//
// Qué hace, midiendo cada paso:
//   1. Huella ANTES: filas de cada tabla (menos sesiones, que no se respaldan a propósito), el libro de
//      dinero sumado por cuenta, bolsillo y moneda, y los viajes y pedidos por estado.
//   2. Respaldo con el mismo código de producción: POST /datos/respaldo.
//   3. Daño a propósito: se borra el libro de dinero y los viajes (como una pérdida de datos real).
//   4. Restauración con el mismo código: POST /datos/respaldo/restaurar?dia=<hoy>&desdeCero=1, y otra
//      vez mientras responda «enCurso» (C-VUELTA-POR-PARTES: la vuelta va por pasos).
//   5. Huella DESPUÉS y conciliación: cada número tiene que ser idéntico al de antes.
//   6. Salud del servidor (/datos/salud) y llaves foráneas sin romper.
//
// Uso (después de `node scripts/vista-previa/vista-previa.mjs abrir <rama>`, que imprime url y reloj):
//   RELOJ_SECRETO=<reloj> node scripts/estable/ensayo-recuperacion.mjs <rama> [--salida archivo.json]
//     [--relleno <filas>]
// C-COPIA-A-SU-HORA (16 dic 2026): con --relleno, antes de la huella llena tres tablas aparte
// (zz_relleno_*) con esa cantidad de filas INVENTADAS, para medir la copia y la restauración con
// volumen; el daño también las vacía. Solo en la base de la vista previa (nunca datos reales).
// Sin token de Cloudflare usa la sesión aparte HOME=~/.tumbite-cloudflare (la cuenta de Divoox).
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: el archivo de salida lo elige quien lo corre y las claves son nombres de tablas y saldos leídos de la propia base de la vista previa */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { request } from 'node:https';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  CUENTA,
  nombreVistaPrevia,
  urlVistaPrevia,
  validarBaseVistaPrevia,
} from '../vista-previa/reglas.mjs';

const NO_SE_RESPALDAN = new Set(['sesiones']);

/** Compara dos huellas y devuelve las diferencias, una línea por cada número que no cuadra. */
export function diferencias(antes, despues, { enVivo = new Set() } = {}) {
  const fuera = [];
  for (const [grupo, filas] of Object.entries(antes)) {
    const otro = despues[grupo] ?? {};
    const claves = new Set([...Object.keys(filas), ...Object.keys(otro)]);
    for (const k of claves) {
      // Una tabla con tráfico en vivo puede tener MÁS filas después (llegaron durante el ensayo);
      // menos filas sigue siendo una diferencia.
      if (grupo === 'filas' && enVivo.has(k) && Number(otro[k]) >= Number(filas[k])) continue;
      if (JSON.stringify(filas[k]) !== JSON.stringify(otro[k]))
        fuera.push(
          `${grupo} · ${k}: antes ${JSON.stringify(filas[k])}, después ${JSON.stringify(otro[k])}`,
        );
    }
  }
  return fuera;
}

/**
 * Tablas que reciben tráfico en vivo mientras corre el ensayo: las vistas previas comparten la cuenta
 * de Stripe de prueba y su aviso recibe los eventos de todas (C-VUELTA-POR-PARTES, 16 dic 2026: ocho
 * avisos llegaron durante una medición). Que sobren filas ahí no es un fallo de la vuelta.
 */
export const TABLAS_EN_VIVO = new Set(['avisos_stripe']);

/**
 * C-COPIA-A-SU-HORA (16 dic 2026): filas que la copia escribe de sí misma mientras corre (su turno y
 * su avance, `respaldo_copia`) y la marca de la vuelta (`respaldo_vuelta`). Nacen o cambian DURANTE
 * el ensayo (en una base nueva, «antes» no las tiene y «después» sí): no son datos que la vuelta
 * tenga que devolver, así que la huella no las cuenta.
 */
const FILAS_DE_LA_COPIA = {
  config: "clave NOT IN ('respaldo_copia', 'respaldo_vuelta')",
};

/** La consulta que cuenta las filas de una tabla para la huella («t» y «n»). */
export function contarFilas(tabla) {
  if (!/^[a-z_0-9]+$/.test(tabla)) throw new Error(`Tabla no válida: ${tabla}`);
  const filtro = FILAS_DE_LA_COPIA[tabla];
  return `SELECT '${tabla}' AS t, COUNT(*) AS n FROM "${tabla}"${filtro ? ` WHERE ${filtro}` : ''}`;
}

/** Las tablas de relleno y su parte del total (--relleno). Nombres sin dígitos, como los de la base. */
export const TABLAS_RELLENO = [
  ['zz_relleno_uno', 0.5],
  ['zz_relleno_dos', 0.35],
  ['zz_relleno_tres', 0.15],
];

/** El SQL que crea una tabla de relleno con `filas` filas inventadas (texto al azar, sin datos reales). */
export function sqlRelleno(tabla, filas) {
  if (!/^zz_relleno_[a-z]+$/.test(tabla)) throw new Error(`Tabla de relleno no válida: ${tabla}`);
  const n = Math.max(0, Math.floor(Number(filas)));
  return [
    `CREATE TABLE IF NOT EXISTS "${tabla}" (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, detalle TEXT NOT NULL, monto INTEGER NOT NULL, creado TEXT NOT NULL)`,
    `DELETE FROM "${tabla}"`,
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${n}) INSERT INTO "${tabla}" (id, nombre, detalle, monto, creado) SELECT i, 'Ejemplo ' || i, hex(randomblob(60)), abs(random() % 100000), datetime('now', '-' || (i % 720) || ' hours') FROM n`,
  ].join('; ');
}

/** Las filas de wrangler («[{ results }]») a un objeto clave → valor. */
export function aMapa(filas, clave, valor) {
  return Object.fromEntries(filas.map((f) => [clave(f), valor(f)]));
}

function wrangler(args) {
  const env = { ...process.env };
  if (!env.CLOUDFLARE_API_TOKEN) env.HOME = join(homedir(), '.tumbite-cloudflare');
  env.CLOUDFLARE_ACCOUNT_ID = CUENTA;
  try {
    return execFileSync('npx', ['--yes', 'wrangler', ...args], {
      encoding: 'utf8',
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (e) {
    // El motivo real (lo que dijo la base), no la orden entera.
    const motivo = `${e.stdout ?? ''}\n${e.stderr ?? ''}`.trim().split('\n').slice(-14).join('\n');
    throw new Error(`wrangler ${args.slice(0, 3).join(' ')} falló: ${motivo}`, { cause: e });
  }
}

function sql(base, comando) {
  validarBaseVistaPrevia({ nombre: base });
  const salida = wrangler([
    'd1',
    'execute',
    base,
    '--remote',
    '--yes',
    '--json',
    '--command',
    comando,
  ]);
  const j = JSON.parse(salida.slice(salida.indexOf('[')));
  return j.flatMap((r) => r.results ?? []);
}

function huella(base) {
  const tablas = sql(
    base,
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name",
  )
    .map((f) => f.name)
    .filter((t) => /^[a-z_0-9]+$/.test(t) && !NO_SE_RESPALDAN.has(t));
  const filas = {};
  // Cincuenta consultas por llamada (D1 no admite muchas uniones en un SELECT): filas de cada tabla.
  for (let i = 0; i < tablas.length; i += 50) {
    const tanda = tablas.slice(i, i + 50);
    const r = sql(base, tanda.map(contarFilas).join('; '));
    for (const f of r) filas[f.t] = f.n;
  }
  const dinero = aMapa(
    sql(
      base,
      'SELECT cuenta_id, bolsillo, moneda, SUM(monto) AS suma, COUNT(*) AS n FROM libro GROUP BY 1, 2, 3',
    ),
    (f) => `${f.cuenta_id}|${f.bolsillo}|${f.moneda}`,
    (f) => [f.suma, f.n],
  );
  const viajes = aMapa(
    sql(base, 'SELECT estado, COUNT(*) AS n FROM viajes GROUP BY 1'),
    (f) => f.estado,
    (f) => f.n,
  );
  const pedidos = aMapa(
    sql(base, 'SELECT estado, COUNT(*) AS n FROM pedidos GROUP BY 1'),
    (f) => f.estado,
    (f) => f.n,
  );
  // Los candados de la base (disparadores) también tienen que volver todos, con su mismo SQL.
  const disparadores = aMapa(
    sql(base, "SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND sql IS NOT NULL"),
    (f) => f.name,
    (f) => f.sql.length,
  );
  return { filas, dinero, viajes, pedidos, disparadores };
}

/**
 * POST sin tiempo máximo de espera: con volumen, la copia o la vuelta pueden tardar más de los cinco
 * minutos que fetch espera la respuesta, y cortarla dejaría la medición sin número.
 */
function postSinTope(direccion, secreto) {
  return new Promise((listo, fallo) => {
    const r = request(
      direccion,
      { method: 'POST', headers: { 'x-reloj-secreto': secreto, 'content-length': '0' } },
      (res) => {
        let cuerpo = '';
        res.setEncoding('utf8');
        res.on('data', (d) => (cuerpo += d));
        res.on('end', () => listo({ status: res.statusCode ?? 0, cuerpo }));
        res.on('error', fallo);
      },
    );
    r.on('error', fallo);
    r.end();
  });
}

async function llamar(url, ruta, secreto) {
  const t = Date.now();
  const { status, cuerpo } = await postSinTope(`${url}${ruta}`, secreto);
  if (status < 200 || status > 299)
    throw new Error(`${ruta} respondió ${status}: ${cuerpo.slice(0, 300)}`);
  return { ms: Date.now() - t, respuesta: JSON.parse(cuerpo) };
}

async function principal() {
  const rama = process.argv[2];
  const secreto = process.env.RELOJ_SECRETO;
  if (!rama || !secreto)
    throw new Error(
      'Uso: RELOJ_SECRETO=<reloj> node scripts/estable/ensayo-recuperacion.mjs <rama>',
    );
  const base = nombreVistaPrevia(rama);
  validarBaseVistaPrevia({ nombre: base });
  const url = urlVistaPrevia(base);
  const iSalida = process.argv.indexOf('--salida');
  const salida = iSalida > 0 ? process.argv[iSalida + 1] : null;
  const pasos = {};
  const medir = async (nombre, fn) => {
    const t = Date.now();
    const r = await fn();
    pasos[nombre] = Date.now() - t;
    console.log(`${nombre}: ${(pasos[nombre] / 1000).toFixed(1)} s`);
    return r;
  };

  const iRelleno = process.argv.indexOf('--relleno');
  const relleno = iRelleno > 0 ? Number(process.argv[iRelleno + 1]) : 0;
  if (relleno > 0)
    await medir('relleno inventado', () => {
      for (const [tabla, parte] of TABLAS_RELLENO)
        sql(base, sqlRelleno(tabla, Math.round(relleno * parte)));
    });
  const antes = await medir('huella antes', () => huella(base));
  const totalFilas = Object.values(antes.filas).reduce((s, n) => s + n, 0);
  console.log(
    `antes: ${Object.keys(antes.filas).length} tablas, ${totalFilas} filas, ${Object.keys(antes.dinero).length} saldos del libro, ${Object.values(antes.viajes).reduce((s, n) => s + n, 0)} viajes`,
  );
  const respaldo = await medir('respaldo', () => llamar(url, '/datos/respaldo', secreto));
  // La carpeta de ESTA copia: si hoy ya había una (otro ensayo), la nueva va a su carpeta con la hora
  // y la del día no se toca (C-COPIA-A-SU-HORA). Restaurar la del día sería restaurar otra copia.
  const dia = respaldo.respuesta.dia ?? new Date().toISOString().slice(0, 10);

  const inicioCaida = Date.now();
  await medir('daño a propósito', () => {
    // El libro es inmutable (sus candados no dejan borrar movimientos): una pérdida real no pasa por
    // ellos. Se quitan solo para el daño y se vuelven a crear con su mismo SQL en la misma llamada.
    const candados = sql(
      base,
      "SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name IN ('libro', 'viajes') AND sql IS NOT NULL",
    );
    return sql(
      base,
      [
        'PRAGMA defer_foreign_keys = ON',
        ...candados.map((d) => `DROP TRIGGER IF EXISTS "${d.name}"`),
        'DELETE FROM libro',
        'DELETE FROM viajes',
        ...(relleno > 0 ? TABLAS_RELLENO.map(([t]) => `DELETE FROM "${t}"`) : []),
        ...candados.map((d) => d.sql),
      ].join('; '),
    );
  });
  const danada = huella(base);
  const perdidas = diferencias(antes, danada).length;
  console.log(`daño: ${perdidas} números distintos de los de antes (tiene que ser más de cero)`);
  if (!perdidas) throw new Error('El daño no cambió nada: el ensayo no probaría la restauración.');

  // C-VUELTA-POR-PARTES: la vuelta va por pasos; se pide desde cero y se repite mientras diga
  // «enCurso». Se cuentan las llamadas.
  let llamadasVuelta = 0;
  const restaurada = await medir('restauración', async () => {
    let r = await llamar(url, `/datos/respaldo/restaurar?dia=${dia}&desdeCero=1`, secreto);
    llamadasVuelta++;
    while (r.respuesta.enCurso) {
      if (llamadasVuelta >= 500) throw new Error('La vuelta no terminó en 500 llamadas.');
      r = await llamar(url, `/datos/respaldo/restaurar?dia=${dia}`, secreto);
      llamadasVuelta++;
    }
    return r;
  });
  console.log(
    `vuelta: ${llamadasVuelta} llamadas, ${restaurada.respuesta.filas} filas, llaves rotas: ${restaurada.respuesta.llavesRotas}`,
  );
  const despues = await medir('huella después', () => huella(base));
  const llaves = sql(base, 'PRAGMA foreign_key_check');
  const salud = await fetch(`${url}/datos/salud`).then((r) => r.json().catch(() => null));
  const recuperacionMs = Date.now() - inicioCaida;
  const malas = diferencias(antes, despues, { enVivo: TABLAS_EN_VIVO });
  const llegadas = [...TABLAS_EN_VIVO]
    .map((t) => [t, Number(despues.filas[t] ?? 0) - Number(antes.filas[t] ?? 0)])
    .filter(([, n]) => n > 0);
  for (const [t, n] of llegadas)
    console.log(
      `en vivo durante el ensayo: ${n} filas nuevas en ${t} (no cuentan como diferencia)`,
    );

  const informe = {
    rama,
    base,
    dia,
    respaldo: respaldo.respuesta,
    restauracion: restaurada.respuesta,
    llamadasVuelta,
    tablas: Object.keys(antes.filas).length,
    filas: totalFilas,
    saldosLibro: Object.keys(antes.dinero).length,
    viajes: antes.viajes,
    pedidos: antes.pedidos,
    pasosMs: pasos,
    recuperacionMs,
    llavesRotas: llaves.length,
    salud: salud?.estado ?? salud?.ok ?? null,
    diferencias: malas,
    enVivo: Object.fromEntries(llegadas),
    ok: malas.length === 0 && llaves.length === 0,
  };
  if (salida) writeFileSync(salida, JSON.stringify(informe, null, 2));
  console.log(
    `recuperación: ${(recuperacionMs / 1000).toFixed(1)} s desde el daño hasta la conciliación; diferencias: ${malas.length}; llaves rotas: ${llaves.length}`,
  );
  for (const m of malas.slice(0, 20)) console.log(`  ✗ ${m}`);
  if (!informe.ok) process.exit(1);
  console.log('ensayo de recuperación en VERDE: todo cuadra como antes del daño.');
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  principal().catch((e) => {
    console.error(String(e?.message ?? e));
    process.exit(1);
  });
}

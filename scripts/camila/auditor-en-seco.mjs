// C-CAMILA-AUDITOR (26 dic 2026), todos los países. Mide en seco los asuntos de los últimos 30 días con las
// MISMAS funciones del servidor (apps/servidor/src/auditor/), solo leyendo: no escribe en ninguna base.
//
// Uso: node scripts/camila/auditor-en-seco.mjs --leer "<comando>" --salida <archivo fuera del repo>
//        [--muestra 20 | --muestra no_resuelto=22,no_se_sabe=10] [--semilla 1] [--por-minuto 50]
//        [--ahora 2027-02-10T12:00:00Z]
//
// --leer    el comando que lee. Recibe UNA consulta como último argumento y contesta un JSON de filas.
// --salida  el detalle, con identificadores. Tiene que estar fuera de un repositorio.
// --muestra cuántos asuntos, al azar y con los datos tapados, van a <archivo>.muestra.md. Un número los
//           reparte entre los tres grupos; también se puede decir cuántos de cada uno.
// --por-minuto cuántas consultas como mucho en un minuto, una detrás de otra.
// En la pantalla salen solo totales.
import { build } from 'esbuild';
import { execFile } from 'node:child_process';
import { chmodSync, existsSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs, promisify } from 'node:util';

const fallar = (motivo) => {
  console.error(`auditor-en-seco: ${motivo}`);
  process.exit(2);
};

// Sin la traza: repetiría el programa entero. Los motivos nunca llevan un valor.
process.on('uncaughtException', (e) => fallar(String(e?.message ?? e)));

const { values: op } = parseArgs({
  options: {
    leer: { type: 'string' },
    salida: { type: 'string' },
    muestra: { type: 'string' },
    semilla: { type: 'string', default: '1' },
    'por-minuto': { type: 'string', default: '50' },
    ahora: { type: 'string' },
  },
});
const comando = (op.leer ?? '').split(/\s+/).filter(Boolean);
if (!comando.length) fallar('falta --leer "<comando que lee>"');
if (!op.salida) fallar('falta --salida <archivo fuera del repositorio>');
/** «20», o «no_resuelto=22,no_se_sabe=10». */
const leerCuantos = (texto) => {
  if (!texto.includes('=')) return Number(texto);
  const pedidos = new Map();
  for (const parte of texto.split(',')) {
    const [grupo, n, sobra] = parte.split('=');
    const cuantosDe = n ? Number(n) : NaN;
    if (
      !['con_prueba', 'no_resuelto', 'no_se_sabe'].includes(grupo) ||
      pedidos.has(grupo) ||
      sobra !== undefined ||
      !Number.isInteger(cuantosDe) ||
      cuantosDe < 0
    )
      fallar('--muestra es un número, o con_prueba=N,no_resuelto=N,no_se_sabe=N');
    pedidos.set(grupo, cuantosDe);
  }
  return pedidos;
};
const cuantos = op.muestra === undefined ? 0 : leerCuantos(op.muestra);
const porMinuto = Number(op['por-minuto']);
const semilla = Number(op.semilla);
const ahora = op.ahora ? Date.parse(op.ahora) : Date.now();
if (typeof cuantos === 'number' && (!Number.isInteger(cuantos) || cuantos < 0))
  fallar('--muestra es un número entero');
if (!Number.isInteger(porMinuto) || porMinuto < 1) fallar('--por-minuto es un número entero');
if (!Number.isInteger(semilla)) fallar('--semilla es un número entero');
if (!Number.isFinite(ahora)) fallar('--ahora no es una fecha');

// El detalle lleva identificadores: nunca dentro de un repositorio, tampoco por un enlace.
const pedida = resolve(op.salida);
if (!existsSync(dirname(pedida))) fallar('la carpeta de --salida no existe');
const salida = existsSync(pedida)
  ? realpathSync(pedida)
  : join(realpathSync(dirname(pedida)), basename(pedida));
for (let carpeta = dirname(salida); ; carpeta = dirname(carpeta)) {
  if (existsSync(join(carpeta, '.git'))) fallar('--salida cae dentro de un repositorio');
  if (carpeta === dirname(carpeta)) break;
}

const raiz = join(import.meta.dirname, '..', '..');
const armado = await build({
  stdin: {
    contents: [
      "export { medirEnSeco, totalesEnSeco } from './auditor/enSeco';",
      "export { elegirMuestra, escribirMuestra } from './auditor/muestra';",
      "export { baseQueSoloLee } from './auditor/soloLeer';",
      "export { TERRITORIOS_VE } from './territorios';",
    ].join('\n'),
    resolveDir: join(raiz, 'apps', 'servidor', 'src'),
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  logLevel: 'silent',
});
const servidor = await import(
  `data:text/javascript;base64,${Buffer.from(armado.outputFiles[0].text).toString('base64')}`
);

const ejecutar = promisify(execFile);
const [programa, ...antes] = comando.map((x) =>
  x.startsWith('~/') ? join(homedir(), x.slice(2)) : x,
);
let consultas = 0;
/** Una detrás de otra y sin pasar del ritmo: el servicio corta a quien lee demasiado seguido. */
const cada = Math.ceil(60_000 / porMinuto);
let turno = Promise.resolve();
let ultima = 0;
const esperarTurno = () => {
  turno = turno.then(async () => {
    const falta = ultima + cada - Date.now();
    if (falta > 0) await new Promise((listo) => setTimeout(listo, falta));
    ultima = Date.now();
  });
  return turno;
};
const leer = async (sql) => {
  await esperarTurno();
  consultas += 1;
  // Lo que escribe el lector al fallar puede repetir la consulta, con sus identificadores: no se enseña.
  const { stdout } = await ejecutar(programa, [...antes, sql], {
    maxBuffer: 256 * 1024 * 1024,
  }).catch((e) =>
    fallar(`no se pudo leer (consulta ${consultas}, código ${e?.code ?? 'desconocido'})`),
  );
  let filas;
  try {
    filas = JSON.parse(stdout);
  } catch {
    // El motivo del sistema repite un pedazo de lo leído.
    fallar(`el lector no contestó un JSON (consulta ${consultas})`);
  }
  if (!Array.isArray(filas)) throw new Error('el lector no contestó una lista de filas');
  return filas;
};
const db = servidor.baseQueSoloLee(leer);

const seco = await servidor.medirEnSeco(db, {
  ahora,
  alAvanzar: (van, total) => console.error(`personas ${van} de ${total}`),
});
const guardar = (ruta, texto) => {
  writeFileSync(ruta, texto, { mode: 0o600 });
  chmodSync(ruta, 0o600);
};
const { leidas, ...detalle } = seco;
const muestra = cuantos ? servidor.elegirMuestra(seco.asuntos, cuantos, semilla) : null;
if (muestra)
  guardar(`${salida}.muestra.md`, await servidor.escribirMuestra(db, muestra, { semilla, leidas }));
guardar(
  salida,
  `${JSON.stringify({ ...detalle, muestra: muestra?.elegidos.map((a, i) => ({ asunto: i + 1, id: a.id })) }, null, 2)}\n`,
);

const t = servidor.totalesEnSeco(seco);
const tres = (numeros) => numeros.map((n) => `${n.clave} ${n.cuantos}`).join(' · ');
const de = (clave) => t.numeros.find((n) => n.clave === clave)?.cuantos ?? 0;
const lineas = [
  `Auditor en seco, reglas ${seco.reglas}, hasta ${seco.ahora} UTC. Nada se escribió en ninguna base.`,
  `Mensajes ${seco.mensajes} · personas ${seco.personas} · asuntos ${t.total} · consultas ${consultas}`,
  `Personas aparte, no se pudo leer: ${seco.noLeidas} · asuntos con error al medir: ${t.porques.find((x) => x.clave === 'error')?.cuantos ?? 0}`,
  `Sin asunto: ${seco.sinAsunto} (solo saludos, gracias o emojis; fuera del total)`,
  '',
  'LOS TRES NÚMEROS (suman el total)',
  `  ${tres(t.numeros)}`,
  `  ${de('con_prueba')} comprobados de ${t.total}; ${de('no_resuelto')} no resueltos; ${de('no_se_sabe')} sin forma de saberlo`,
  '',
  `NO RESUELTOS: ${de('no_resuelto')}`,
  `  dónde consta: ${tres(t.constancia)}`,
  `  de quién depende: ${tres(t.dependen)}`,
  '',
  `SIN FORMA DE SABERLO: ${de('no_se_sabe')}`,
  `  por qué: ${tres(t.porques)}`,
  '',
  'DESDE CUÁNDO HAY HISTORIA DE CADA FUENTE (UTC)',
  ...seco.historia.map((h) => `  ${h.tema} ${h.desde ?? 'desde la primera vuelta del auditor'}`),
  '',
  'LOS SIETE ESTADOS',
  ...t.estados.map((e) => `  ${e.clave} ${e.cuantos}`),
  '',
  'POR TEMA PRINCIPAL',
  ...t.porTema.map((x) => `  ${x.tema} ${x.total}: ${tres(x.numeros)}`),
  '',
  'NO CONFIRMADOS, POR LA PRIMERA CONDICIÓN QUE NO CUMPLIERON',
  ...t.cayeron.map(
    (c) => `  ${c.condicion ?? 'cumplía las seis y volvió, o no se pudo medir'} ${c.cuantos}`,
  ),
  '',
  `NO CUBRE: esto leyó una sola base, la del lector. Si es la central, faltan US y ${servidor.TERRITORIOS_VE.map((x) => x.celda).join(', ')}, las que ya estén encendidas.`,
  ...(muestra
    ? [
        '',
        `MUESTRA de ${muestra.elegidos.length}, semilla ${semilla}: ${muestra.reparto
          .map(
            (r) =>
              `${r.grupo} ${r.salieron}${r.salieron === r.tocaban ? '' : ` (tocaban ${r.tocaban}${typeof cuantos === 'number' ? '; se completó con los otros' : '; no hay más'})`}`,
          )
          .join(' · ')}`,
      ]
    : []),
];
console.log(lineas.join('\n'));

// C-CAMILA-AUDITOR (26 dic 2026), todos los países. Mide en seco los asuntos de los últimos 30 días con las
// MISMAS funciones del servidor (apps/servidor/src/auditor/), solo leyendo: no escribe en ninguna base.
//
// Uso: node scripts/camila/auditor-en-seco.mjs --leer "<comando>" --salida <archivo fuera del repo>
//        [--muestra 20] [--semilla 1] [--ahora 2027-02-10T12:00:00Z]
//
// --leer    el comando que lee. Recibe UNA consulta como último argumento y contesta un JSON de filas.
// --salida  el detalle, con identificadores. Tiene que estar fuera de un repositorio.
// --muestra cuántos asuntos, al azar y con los datos tapados, van a <archivo>.muestra.md.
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

const { values: op } = parseArgs({
  options: {
    leer: { type: 'string' },
    salida: { type: 'string' },
    muestra: { type: 'string' },
    semilla: { type: 'string', default: '1' },
    ahora: { type: 'string' },
  },
});
const comando = (op.leer ?? '').split(/\s+/).filter(Boolean);
if (!comando.length) fallar('falta --leer "<comando que lee>"');
if (!op.salida) fallar('falta --salida <archivo fuera del repositorio>');
const cuantos = op.muestra === undefined ? 0 : Number(op.muestra);
const semilla = Number(op.semilla);
const ahora = op.ahora ? Date.parse(op.ahora) : Date.now();
if (!Number.isInteger(cuantos) || cuantos < 0) fallar('--muestra es un número entero');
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
const leer = async (sql) => {
  consultas += 1;
  // El error del sistema repite la consulta entera, con sus identificadores: aquí se dice solo el motivo.
  const { stdout } = await ejecutar(programa, [...antes, sql], {
    maxBuffer: 256 * 1024 * 1024,
  }).catch((e) =>
    fallar(
      `no se pudo leer (consulta ${consultas}): ${String(e?.stderr || e?.code).slice(0, 300)}`,
    ),
  );
  const filas = JSON.parse(stdout);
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
const muestra = cuantos ? servidor.elegirMuestra(seco.asuntos, cuantos, semilla) : null;
if (muestra) guardar(`${salida}.muestra.md`, await servidor.escribirMuestra(db, muestra, semilla));
guardar(
  salida,
  `${JSON.stringify({ ...seco, muestra: muestra?.elegidos.map((a, i) => ({ asunto: i + 1, id: a.id })) }, null, 2)}\n`,
);

const t = servidor.totalesEnSeco(seco);
const tres = (numeros) => numeros.map((n) => `${n.clave} ${n.cuantos}`).join(' · ');
const lineas = [
  `Auditor en seco, reglas ${seco.reglas}, hasta ${seco.ahora} UTC. Nada se escribió en ninguna base.`,
  `Mensajes ${seco.mensajes} · personas ${seco.personas} · asuntos ${t.total} · consultas ${consultas}`,
  '',
  'LOS TRES NÚMEROS (suman el total)',
  `  ${tres(t.numeros)}`,
  '',
  'LOS SIETE ESTADOS',
  ...t.estados.map((e) => `  ${e.clave} ${e.cuantos}`),
  '',
  'POR TEMA PRINCIPAL',
  ...t.porTema.map((x) => `  ${x.tema} ${x.total}: ${tres(x.numeros)}`),
  '',
  'NO CONFIRMADOS, POR LA PRIMERA CONDICIÓN QUE NO CUMPLIERON',
  ...t.cayeron.map((c) => `  ${c.condicion ?? 'cumplía las seis y volvió'} ${c.cuantos}`),
  '',
  `NO CUBRE: esto leyó una sola base, la del lector. Si es la central, faltan US y ${servidor.TERRITORIOS_VE.map((x) => x.celda).join(', ')}, las que ya estén encendidas.`,
  ...(muestra
    ? [
        '',
        `MUESTRA de ${muestra.elegidos.length}, semilla ${semilla}: ${muestra.reparto
          .map(
            (r) =>
              `${r.grupo} ${r.salieron}${r.salieron === r.tocaban ? '' : ` (tocaban ${r.tocaban}; se completó con los otros)`}`,
          )
          .join(' · ')}`,
      ]
    : []),
];
console.log(lineas.join('\n'));

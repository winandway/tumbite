#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- el informe va donde lo pide quien corre el guion, y el JSON temporal en la carpeta temporal */
// C-PRUEBA-AGUANTA-CARGA (6 dic 2026, Gerencia) — todos los países. Corre una prueba (o la batería) con
// la Mac cargada a propósito, para destapar las pruebas que solo fallan cuando la máquina va lenta.
//
// Uso:
//   node scripts/verify/con-carga.mjs [--veces 20] [--procesos 14] [--memoria 0] [--informe archivo.json] -- <archivos o filtros de vitest>
//   node scripts/verify/con-carga.mjs --veces 20 -- apps/panel/src/panel/AdminDinero.test.tsx
//
// - Carga: `--procesos` bucles de CPU con `nice` (prioridad baja, para no tumbar a las otras sesiones).
//   Por defecto, tantos como núcleos menos cuatro.
// - Memoria: `--memoria` MB ocupados de verdad. Se niega si después quedarían menos de
//   MEMORIA_LIBRE_MINIMA_MB libres (la Mac ya colapsó una vez por memoria).
// - Cuenta como ROJA una corrida que falla o que deja «Unhandled» (errores sueltos que vitest no
//   atribuye a una prueba, como el del panel de dinero).
// - Con `--informe`, guarda qué pruebas fallaron en cada corrida (reporte JSON de vitest).
// - Nunca sube esperas: si algo falla solo con carga, se busca la causa (forma de la respuesta,
//   carreras, reloj, simuladores que contestan a cualquier ruta). Ver CANDADOS.md.
import { spawn, spawnSync } from 'node:child_process';
import { cpus } from 'node:os';
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const MEMORIA_LIBRE_MINIMA_MB = 4096;

/**
 * El bucle que ocupa un núcleo. Cada tanto mira si su padre (este guion) sigue vivo: si alguien corta el
 * guion a mitad de una corrida, la carga se apaga sola y no queda la Mac ocupada.
 */
export const BUCLE_CPU =
  'const p=process.ppid;const vive=()=>{try{process.kill(p,0);return true}catch{return false}};for(let i=0;;i++){if((i&0xfffff)===0&&!vive())process.exit(0)}';
const BUCLE_MEMORIA = (mb) =>
  `const p=process.ppid;const vive=()=>{try{process.kill(p,0);return true}catch{return false}};const b=Buffer.alloc(${mb}*1048576);for(let i=0;i<b.length;i+=4096)b[i]=1;setInterval(()=>{if(!vive())process.exit(0);for(let i=0;i<b.length;i+=65536)b[i]^=1},1000)`;

/** Lee las opciones. Lo que va después de «--» se le pasa a vitest tal cual. */
export function leerOpciones(argv, nucleos = cpus().length) {
  const corte = argv.indexOf('--');
  const propias = corte >= 0 ? argv.slice(0, corte) : argv;
  const vitest = corte >= 0 ? argv.slice(corte + 1) : [];
  const op = {
    veces: 20,
    procesos: Math.max(1, nucleos - 4),
    memoria: 0,
    informe: null,
    vitest,
  };
  const pares = propias.flatMap((x, i) => (i % 2 === 0 ? [[x, propias.at(i + 1)]] : []));
  for (const [clave, valor] of pares) {
    if (clave === '--veces') op.veces = Number(valor);
    else if (clave === '--procesos') op.procesos = Number(valor);
    else if (clave === '--memoria') op.memoria = Number(valor);
    else if (clave === '--informe') op.informe = valor;
    else throw new Error(`opción desconocida: ${clave}`);
  }
  for (const [k, v] of [
    ['veces', op.veces],
    ['procesos', op.procesos],
    ['memoria', op.memoria],
  ])
    if (!Number.isInteger(v) || v < 0) throw new Error(`--${k} tiene que ser un entero ≥ 0`);
  if (op.veces < 1) throw new Error('--veces tiene que ser al menos 1');
  return op;
}

/** MB libres de verdad en macOS: páginas libres + inactivas (lo que el sistema suelta sin esfuerzo). */
export function memoriaLibreMb(vmStat) {
  const pagina = Number(/page size of (\d+) bytes/.exec(vmStat)?.[1] ?? 4096);
  const libres = Number(/Pages free:\s+(\d+)/.exec(vmStat)?.[1] ?? 0);
  const inactivas = Number(/Pages inactive:\s+(\d+)/.exec(vmStat)?.[1] ?? 0);
  return Math.floor(((libres + inactivas) * pagina) / 1048576);
}

/** Sí o no a ocupar `pedidos` MB con `libres` MB disponibles. */
export function memoriaPermitida(pedidos, libres) {
  return pedidos === 0 || libres - pedidos >= MEMORIA_LIBRE_MINIMA_MB;
}

/** Roja si salió con error o dejó errores sueltos. */
export function corridaVerde(codigo, salida) {
  return codigo === 0 && !/Unhandled (Rejection|Error|errors?)/i.test(salida);
}

function cargar(op) {
  const hijos = [];
  for (let i = 0; i < op.procesos; i++)
    hijos.push(spawn('nice', ['-n', '10', process.execPath, '-e', BUCLE_CPU], { stdio: 'ignore' }));
  if (op.memoria > 0)
    hijos.push(
      spawn(
        process.execPath,
        [`--max-old-space-size=${op.memoria + 256}`, '-e', BUCLE_MEMORIA(op.memoria)],
        { stdio: 'ignore' },
      ),
    );
  return () => {
    for (const h of hijos) h.kill('SIGTERM');
  };
}

function main() {
  const op = leerOpciones(process.argv.slice(2));
  if (op.memoria > 0) {
    const libres = memoriaLibreMb(spawnSync('vm_stat', { encoding: 'utf8' }).stdout ?? '');
    if (!memoriaPermitida(op.memoria, libres)) {
      console.error(
        `con-carga: no ocupo ${op.memoria} MB: hay ${libres} MB libres y tienen que quedar ${MEMORIA_LIBRE_MINIMA_MB}.`,
      );
      process.exit(2);
    }
  }
  const soltar = cargar(op);
  const salir = (c) => {
    soltar();
    process.exit(c);
  };
  process.on('SIGINT', () => salir(130));
  process.on('SIGTERM', () => salir(143));
  const informe = [];
  let verdes = 0;
  for (let i = 1; i <= op.veces; i++) {
    const json = join(tmpdir(), `con-carga-${process.pid}-${i}.json`);
    const r = spawnSync(
      'npx',
      [
        'vitest',
        'run',
        ...op.vitest,
        ...(op.informe
          ? ['--reporter=default', '--reporter=json', `--outputFile.json=${json}`]
          : []),
      ],
      { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
    );
    const salida = `${r.stdout ?? ''}${r.stderr ?? ''}`;
    const ok = corridaVerde(r.status, salida);
    if (ok) verdes++;
    const carga = spawnSync('sysctl', ['-n', 'vm.loadavg'], { encoding: 'utf8' }).stdout?.trim();
    const como = r.signal ? `señal ${r.signal}` : `código ${r.status}`;
    console.log(`corrida ${i}: ${ok ? 'verde' : 'ROJA'} (${como}, carga ${carga})`);
    // La salida entera de cada corrida roja queda en un archivo, para leer la causa sin repetirla.
    const completa = join(
      op.informe ? dirname(op.informe) : tmpdir(),
      `con-carga-corrida-${i}.log`,
    );
    if (!ok) {
      writeFileSync(completa, salida);
      console.log(
        [
          ...salida
            .split('\n')
            .filter((l) => /^\s*(FAIL|×)|Unhandled|Test Files|Tests\s/.test(l))
            .slice(0, 20),
          `salida completa: ${completa}`,
        ].join('\n'),
      );
    }
    if (op.informe) {
      const d = existsSync(json) ? JSON.parse(readFileSync(json, 'utf8')) : null;
      const rojas = d
        ? (d.testResults ?? []).flatMap((f) =>
            (f.assertionResults ?? [])
              .filter((a) => a.status === 'failed')
              .map((a) => `${f.name.replace(process.cwd() + '/', '')} › ${a.fullName}`),
          )
        : salida
            .split('\n')
            .filter((l) => /^\s*FAIL\s/.test(l))
            .map((l) => l.trim());
      informe.push({ corrida: i, verde: ok, como, rojas, ...(ok ? {} : { salida: completa }) });
      rmSync(json, { force: true });
    }
  }
  if (op.informe) writeFileSync(op.informe, JSON.stringify(informe, null, 2));
  console.log(`con-carga: ${verdes} de ${op.veces} en verde`);
  salir(verdes === op.veces ? 0 : 1);
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) main();

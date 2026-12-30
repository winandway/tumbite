// C-TOPE-SESIONES (16 dic 2026, sesión DevEx por orden de Gerencia: «tope de sesiones según la memoria»).
// La Mac de 24 GB llegó a 38 sesiones de Claude, 131 servidores MCP y 11,1 de 12,3 GB de intercambio:
// todo se volvía lento a la vez (commits de más de 10 minutos). Este guion MIDE y AVISA; nunca mata ni
// cierra procesos ajenos. Lo llama el arranque de cada sesión (scripts/devex/arranque.mjs).
//
// Semáforo:
//   rojo      presión del sistema crítica, o menos del 10 % de memoria libre → no abrir sesiones nuevas
//   amarillo  presión en aviso, menos del 25 % libre o el intercambio por encima del 85 % → como mucho una más
//   verde     lo demás → caben hasta el tope (6 sesiones activas; se sube 2 → 5 → 10 solo con dos
//             jornadas seguidas en verde, como pide el plan)
//
// Uso:
//   node scripts/devex/estado-mac.mjs [--json]
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const TOPE_SESIONES = Number(process.env.DIVOOX_TOPE_SESIONES) || 6;

const leer = (cmd, args) => {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
};

/** «total = 10240.00M  used = 8719.56M  free = 1520.44M» → megas. */
export function leerSwap(texto) {
  const t = String(texto);
  return {
    totalMb: Number(t.match(/total = ([0-9.]+)M/)?.[1] ?? NaN),
    usadoMb: Number(t.match(/used = ([0-9.]+)M/)?.[1] ?? NaN),
  };
}

/** Cuenta sesiones de Claude Code (el binario «claude») y servidores MCP en la lista de procesos. */
export function contarProcesos(ps) {
  let sesiones = 0;
  let sesionesMb = 0;
  // C-TOPE-SESIONES (16 dic 2026): la app abre cada sesión con DOS procesos del mismo binario (un
  // lanzador casi vacío y el real), con el mismo «--session-id» o «--resume». Se cuenta una vez por
  // identificador; antes salían 16 «sesiones» cuando eran 8 y el tope se juzgaba con el doble.
  const vistas = new Set();
  let mcp = 0;
  let mcpMb = 0;
  for (const linea of String(ps).split('\n')) {
    const t = linea.trim();
    const corte = t.indexOf(' ');
    const rss = t.slice(0, corte);
    if (corte < 1 || !/^\d+$/.test(rss)) continue;
    const cmd = t.slice(corte + 1).trim();
    // El binario de Claude Code vive en una ruta con espacios («Application Support»): se mira el
    // comando entero, no la primera palabra.
    if (
      /\/MacOS\/claude(\s|$)/.test(cmd) ||
      (cmd.split(' ')[0] ?? '').split('/').pop() === 'claude'
    ) {
      sesionesMb += Number(rss) / 1024;
      // 30 dic 2026: la app ya no escribe el identificador en el comando («--args-from-env»). El
      // lanzador se reconoce por su propio nombre («Helpers/disclaimer») y no es otra sesión.
      if (/\/Helpers\/disclaimer\s/.test(cmd)) continue;
      const id = cmd.match(/--(?:session-id|resume)[= ]([\w-]+)/)?.[1];
      if (id && vistas.has(id)) continue;
      if (id) vistas.add(id);
      sesiones++;
    } else if (/mcp/i.test(cmd)) {
      mcp++;
      mcpMb += Number(rss) / 1024;
    }
  }
  return { sesiones, sesionesMb: Math.round(sesionesMb), mcp, mcpMb: Math.round(mcpMb) };
}

/** El semáforo y cuántas sesiones más caben, a partir de lo medido. Pura: la prueba la recorre. */
export function semaforo({ presion, librePct, swapUsadoPct, sesiones }, tope = TOPE_SESIONES) {
  let color = 'verde';
  const motivos = [];
  if (presion >= 4 || librePct < 10) {
    color = 'rojo';
    motivos.push(presion >= 4 ? 'presión crítica' : `solo ${librePct} % libre`);
  } else if (presion >= 2 || librePct < 25 || swapUsadoPct > 85) {
    color = 'amarillo';
    if (presion >= 2) motivos.push('presión en aviso');
    if (librePct < 25) motivos.push(`${librePct} % libre`);
    if (swapUsadoPct > 85) motivos.push(`intercambio al ${swapUsadoPct} %`);
  }
  if (color === 'verde' && sesiones > tope) {
    color = 'amarillo';
    motivos.push(`${sesiones} sesiones abiertas, tope ${tope}`);
  }
  const libres = Math.max(0, tope - sesiones);
  const caben = color === 'rojo' ? 0 : libres;
  return { color, motivos, caben, tope };
}

export function medir() {
  const swap = leerSwap(leer('sysctl', ['vm.swapusage']));
  const presion = Number(leer('sysctl', ['-n', 'kern.memorystatus_vm_pressure_level']).trim()) || 1;
  const librePct = Number(
    leer('memory_pressure', ['-Q']).match(/free percentage:\s*(\d+)%/)?.[1] ?? 100,
  );
  const memoriaGb = Math.round(Number(leer('sysctl', ['-n', 'hw.memsize']).trim()) / 2 ** 30);
  const procesos = contarProcesos(leer('ps', ['-axo', 'rss=,command=']));
  const swapUsadoPct = swap.totalMb ? Math.round((100 * swap.usadoMb) / swap.totalMb) : 0;
  const datos = {
    t: new Date().toISOString(),
    memoriaGb,
    librePct,
    presion,
    swapUsadoMb: Math.round(swap.usadoMb || 0),
    swapTotalMb: Math.round(swap.totalMb || 0),
    swapUsadoPct,
    ...procesos,
  };
  return { ...datos, ...semaforo(datos) };
}

export const linea = (e) =>
  `Mac ${e.color.toUpperCase()}${e.motivos.length ? ` (${e.motivos.join(', ')})` : ''}: ` +
  `${e.librePct} % de memoria libre, intercambio ${(e.swapUsadoMb / 1024).toFixed(1)} de ` +
  `${(e.swapTotalMb / 1024).toFixed(1)} GB, ${e.sesiones} sesiones de Claude (${(e.sesionesMb / 1024).toFixed(1)} GB) ` +
  `y ${e.mcp} procesos MCP (${(e.mcpMb / 1024).toFixed(1)} GB). ` +
  (e.caben === 0
    ? 'No abras sesiones nuevas ni compuertas pesadas: termina o archiva antes una sesión quieta (eso lo decide Gerencia; este guion no cierra nada).'
    : `Caben ${e.caben} sesión(es) más (tope ${e.tope}).`);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const e = medir();
  console.log(process.argv.includes('--json') ? JSON.stringify(e, null, 2) : linea(e));
}

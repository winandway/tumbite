// C-SEMAFORO-COMPARA-ANTES (16 dic 2026, Gerencia): el semáforo de producción compara la salud de ANTES
// de publicar con la de DESPUÉS. Antes exigía 200 en /datos/salud y marcaba «failure» en CADA
// publicación por piezas que ya estaban rojas (viajes, panicoZonas, revisiones olvidadas del saldo),
// aunque la versión quedaba en vivo: una marca roja que sale siempre no la mira nadie.
//
// Falla solo si: una pieza pasó a rojo («error») después de publicar, la base, el esquema o el entorno
// no están bien, la versión servida no es la publicada, o la salud no responde. Los rojos que ya
// estaban salen como aviso con su nombre y su detalle. La salud NO se toca: sigue dando 503.
//
//   node scripts/verify/saludComparada.mjs leer <url> <archivo>               → guarda la salud de antes
//   node scripts/verify/saludComparada.mjs comparar <archivo> <url> <versión> → espera la versión y compara
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const CRITICAS = ['base', 'esquema', 'entorno'];

const mapa = (o) => new Map(Object.entries(o && typeof o === 'object' ? o : {}));

/** Pura. `antes` puede ser null (no se pudo leer): entonces ningún rojo se puede probar viejo. */
export function compararSalud(antes, despues, version) {
  const motivos = [];
  if (!despues?.piezas || typeof despues.piezas !== 'object')
    return { ok: false, motivos: ['la salud no responde'], nuevas: [], viejas: [], avisos: [] };
  const piezas = mapa(despues.piezas);
  const previas = mapa(antes?.piezas);
  const commit = String(despues.version?.commit ?? '');
  if (!version || !commit.startsWith(String(version).slice(0, 7)))
    motivos.push(`la versión servida es «${commit || '?'}», no ${String(version).slice(0, 7)}`);
  for (const k of CRITICAS)
    if (piezas.get(k) !== 'ok') motivos.push(`${k}: ${piezas.get(k) ?? 'no responde'}`);
  const rojas = [...piezas].filter(([, v]) => v === 'error').map(([k]) => k);
  const nuevas = rojas.filter((k) => previas.get(k) !== 'error');
  const viejas = rojas.filter((k) => previas.get(k) === 'error');
  if (nuevas.length) motivos.push(`pasaron a rojo: ${nuevas.join(', ')}`);
  const avisos = [...piezas]
    .filter(([, v]) => !['ok', 'pendiente', 'error'].includes(v))
    .map(([k, v]) => `${k}: ${v}`);
  return { ok: motivos.length === 0, motivos, nuevas, viejas, avisos };
}

/** El detalle que da la salud para esa pieza, en una línea (o vacío). */
const detalle = (s, k) => {
  const d = mapa(s?.detalles).get(k);
  return d === undefined ? '' : ` → ${JSON.stringify(d)}`;
};

async function salud(url) {
  try {
    const r = await fetch(`${url.replace(/\/$/, '')}/datos/salud?v=${Date.now()}`, {
      signal: AbortSignal.timeout(30_000),
    });
    return JSON.parse(await r.text());
  } catch {
    return null;
  }
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function comparar(archivo, url, version) {
  let antes = null;
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- archivo que deja el paso anterior
    antes = JSON.parse(readFileSync(archivo, 'utf8'));
  } catch {
    console.log('::warning::No hay salud de ANTES de publicar: todo rojo cuenta como nuevo.');
  }
  // Como antes: la versión, tres veces seguidas, hasta cinco minutos (la página y el servidor no
  // cambian a la vez). Ahora se lee aunque la salud dé 503.
  let ultima = null;
  let seguidas = 0;
  for (let i = 0; i < 60 && seguidas < 3; i++) {
    ultima = await salud(url);
    seguidas = String(ultima?.version?.commit ?? '').startsWith(version.slice(0, 7))
      ? seguidas + 1
      : 0;
    if (seguidas < 3) await espera(5_000);
  }
  const r = compararSalud(antes, ultima, version);
  for (const k of r.viejas)
    console.log(`::warning::${k} ya estaba en rojo antes de publicar${detalle(ultima, k)}`);
  for (const a of r.avisos) console.log(`  aviso: ${a}`);
  if (seguidas < 3) {
    console.log(
      `::error::El servidor no confirmó ${version} tres veces seguidas en cinco minutos.`,
    );
    return 1;
  }
  if (!r.ok) {
    for (const m of r.motivos) console.log(`::error::${m}`);
    for (const k of r.nuevas)
      if (detalle(ultima, k)) console.log(`::error::${k}${detalle(ultima, k)}`);
    return 1;
  }
  console.log(
    `El servidor confirma ${version}. Ninguna pieza pasó a rojo${r.viejas.length ? ` (siguen en rojo desde antes: ${r.viejas.join(', ')})` : ''}.`,
  );
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [accion, a, b, c] = process.argv.slice(2);
  if (accion === 'leer') {
    const s = await salud(a);
    if (s?.piezas) {
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- archivo temporal del flujo
      writeFileSync(b, JSON.stringify(s));
      const rojas = [...mapa(s.piezas)].filter(([, v]) => v === 'error').map(([k]) => k);
      console.log(
        `Salud de ANTES guardada (${rojas.length ? `en rojo: ${rojas.join(', ')}` : 'sin rojos'}).`,
      );
    } else console.log('::warning::No se pudo leer la salud de ANTES de publicar.');
    process.exit(0);
  } else if (accion === 'comparar') process.exit(await comparar(a, b, c));
  else {
    console.error('Acciones: leer <url> <archivo>, comparar <archivo> <url> <versión>.');
    process.exit(1);
  }
}

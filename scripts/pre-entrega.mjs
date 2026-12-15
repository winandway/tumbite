#!/usr/bin/env node
// C-PRE-ENTREGA (15 dic 2026, Richard por Gerencia): la lista de entrega hecha código. Se corre antes de
// avisar «lista» a Trenes y la salida va en el aviso. Uso (desde la raíz):
//   npm run pre-entrega -- --area=apps/servidor/src,apps/panel/src/panel
// `--area` declara dónde está tu tarea (prefijos separados por coma). Sin él, solo se agrupa lo tocado.
// Sale con código distinto de cero si algo falla; lo que falla se arregla ANTES de avisar.
import { execFileSync, spawnSync } from 'node:child_process';

const area = (process.argv.find((a) => a.startsWith('--area=')) ?? '')
  .slice(7)
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean);
const git = (...a) =>
  execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
let fallo = false;
const ok = (m) => console.log(`✅ ${m}`);
const mal = (m) => {
  fallo = true;
  console.log(`❌ ${m}`);
};

// (a) La rama incluye el último main.
try {
  git('fetch', '-q', 'origin', 'main');
  const r = spawnSync('git', ['merge-base', '--is-ancestor', 'origin/main', 'HEAD']);
  if (r.status === 0)
    ok(`(a) tu rama incluye el último main (${git('rev-parse', '--short', 'origin/main')})`);
  else
    mal(
      `(a) main se movió y tu rama no lo incluye: git merge origin/main (o rebasa), repite tus pruebas y vuelve a correr esto. Un rechazo por main movido cuesta 30 min a la fila.`,
    );
} catch (e) {
  mal(`(a) no pude traer origin/main: ${String(e.message).split('\n')[0]}`);
}

// (d) Archivos tocados (comparados con main) y los que quedan fuera del área declarada.
let tocados = [];
try {
  tocados = git('diff', '--name-only', 'origin/main...HEAD').split('\n').filter(Boolean);
  const sinCommit = git('status', '--porcelain').split('\n').filter(Boolean);
  if (sinCommit.length)
    mal(`(d) hay ${sinCommit.length} archivos sin commitear: ${sinCommit.slice(0, 5).join(' | ')}`);
  console.log(`   Archivos tocados respecto a main: ${tocados.length}`);
  if (area.length) {
    const fuera = tocados.filter((f) => !area.some((p) => f.startsWith(p)));
    if (fuera.length) {
      mal(
        `(d) archivos FUERA del área declarada (${area.join(', ')}):\n     ${fuera.join('\n     ')}`,
      );
    } else ok('(d) ningún archivo fuera del área declarada');
  } else {
    const grupos = new Map();
    for (const f of tocados) {
      const g = f.split('/').slice(0, 3).join('/');
      grupos.set(g, (grupos.get(g) ?? 0) + 1);
    }
    for (const [g, n] of grupos) console.log(`     ${n} · ${g}`);
    console.log('   (declara tu área con --area=prefijo1,prefijo2 para que lo ajeno falle)');
  }
} catch (e) {
  mal(`(d) no pude comparar con main: ${String(e.message).split('\n')[0]}`);
}

// (e) Los recorridos de punta a punta (e2e/recorrido) se rompen cuando cambia la conexión del conductor, las
// apps o el flujo del pedido, y las pruebas unitarias no lo ven (15 dic 2026: la palanca de la foto dejó en
// rojo el tren). Si tocaste eso, revisa e2e/recorrido y di en el aviso que lo hiciste.
const tocaRecorrido = tocados.filter((f) =>
  /^(apps\/servidor\/src\/rutas\/(operacion|kyc|repartidor[^/]*)\.ts|apps\/(repartidor|cliente|restaurante)\/src\/)/.test(
    f,
  ),
);
if (tocaRecorrido.length) {
  if (process.argv.includes('--e2e-revisado')) ok('(e) e2e/recorrido revisado por quien entrega');
  else
    mal(
      `(e) tocaste la conexión del conductor, las apps o el flujo del pedido (${tocaRecorrido.length} archivos). Revisa e2e/recorrido (recorrido.spec.ts, internacional.spec.ts: botones y pasos que ya no aparecen o cambiaron) y, cuando esté revisado, repite con --e2e-revisado`,
    );
}

// (b) Cruce de esquema: schema.sql ↔ COLUMNAS de esquema.ts ↔ el canario (esquemaColumnas.ts), y (c) textos
// ES/EN y candados del área tocada.
const pruebas = [
  'apps/servidor/src/esquemaCruce.test.ts',
  'apps/servidor/src/esquemaCompleto.test.ts',
  'apps/servidor/src/esquemaColumnaNueva.test.ts',
  'apps/servidor/src/mensajesEn.test.ts',
  'apps/panel/src/sitio/textosPublicos.test.ts',
];
if (tocados.some((f) => f.startsWith('apps/panel/src/sitio')))
  pruebas.push('apps/panel/src/sitio/visualDatosFijos.test.ts');
const relacionados = tocados.filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('.json'));
const base = ['vitest', 'run'];
const v1 = spawnSync('npx', [...base, ...pruebas], { stdio: 'inherit' });
if (v1.status === 0) ok('(b)(c) esquema cruzado y textos ES/EN en verde');
else
  mal(
    '(b)(c) falló el cruce de esquema o los textos ES/EN: lee el error de arriba (columna nueva: escríbela A MANO en COLUMNAS de esquema.ts, en schema.sql y regenera esquemaColumnas.ts)',
  );
if (relacionados.length) {
  const v2 = spawnSync('npx', ['vitest', 'related', '--run', ...relacionados], {
    stdio: 'inherit',
  });
  if (v2.status === 0)
    ok(`(c) pruebas ligadas a los ${relacionados.length} archivos tocados en verde`);
  else mal('(c) fallaron pruebas ligadas a lo que tocaste');
}

console.log(
  fallo
    ? '\nPRE-ENTREGA: ❌ NO LISTA. Arregla lo marcado antes de avisar.'
    : '\nPRE-ENTREGA: ✅ lista para avisar a Trenes (pega esta salida en el aviso).',
);
process.exit(fallo ? 1 : 0);

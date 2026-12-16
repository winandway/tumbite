// C-COLA-DE-INTEGRACION (12 dic 2026, orden de Richard por Gerencia: plan de infraestructura CI/CD).
// La cola de fusión nativa de GitHub NO aplica a este repositorio: la documentación oficial dice que
// solo existe en repositorios públicos de una ORGANIZACIÓN (o privados con Enterprise Cloud) y este es
// de una cuenta personal. Esta es la cola equivalente, hecha con Actions (flujo «cola»):
//
//   1. Una sesión pide entrar: su rama, ya subida, con un PR a main y la etiqueta «cola»
//      (node scripts/verify/cola.mjs pedir). Entra a un tren cuando su versión tiene «verify» verde.
//   2. La cola arma UNA rama candidata: main + cada rama pedida, en orden de llegada. La que choca
//      con las anteriores sale del tren con la etiqueta «cola-conflicto» y su aviso; las demás siguen.
//   3. La candidata corre el verify COMPLETO en la nube (el mismo de siempre). Si la candidata es
//      exactamente la versión ya verificada de una rama, no se repite (C-VERIFY-UNA-SOLA-VEZ).
//   4. Verde → main avanza a ESE commit (avance rápido, nunca forzado) y se llama a «verify» en main,
//      que lo reconoce como ya verificado y deja pasar a «publicar». Rojo → con varias ramas, el tren
//      se deshace y cada una vuelve a pasar SOLA («cola-solo») para encontrar a la culpable; una sola
//      en rojo sale con «cola-rojo» y el enlace a su corrida. Nunca entra a main nada sin verde.
//
// A main solo empuja con la variable del repositorio COLA_A_MAIN=si (la enciende Gerencia). Sin ella
// solo acepta destinos de ensayo («cola-ensayo/…»).
//
// Uso en la Mac:
//   node scripts/verify/cola.mjs pedir [rama]     → abre o reusa el PR a main, le pone «cola» y avisa a la cola
//   node scripts/verify/cola.mjs estado           → quién espera, quién salió y por qué
// Uso en la nube (flujo «cola»): node scripts/verify/cola.mjs tren
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { veredictoTren } from './tren.mjs';

export const ETIQUETA = 'cola';
export const SOLO = 'cola-solo';
export const ROJO = 'cola-rojo';
export const CONFLICTO = 'cola-conflicto';
export const A_MANO = 'cola-a-mano';
export const MAXIMO_POR_TREN = 8;

/**
 * ¿Esa rama cambia los flujos de GitHub? La cola empuja con el permiso propio de Actions, y GitHub
 * no deja que ese permiso cree ni cambie archivos de .github/workflows: esas ramas las integra trenes
 * a mano (con su verify en verde igual). Pura: recibe la lista de archivos que la rama cambia.
 */
export function tocaFlujos(archivos) {
  return (archivos ?? []).some((a) => /^\.github\/workflows\//.test(a));
}

/** ¿A ese destino puede empujar la cola? main solo con el permiso de Gerencia; lo demás, solo ensayos. */
export function destinoPermitido(destino, colaAMain) {
  if (destino === 'main') return colaAMain === 'si';
  return /^cola-ensayo\/[a-z0-9-]+$/.test(String(destino ?? ''));
}

/**
 * Quiénes van en el próximo tren. `prs`: [{ numero, rama, sha, etiquetas: [], deOtroRepositorio }];
 * `verde(sha)` dice si esa versión tiene el verify de su rama en verde. Pura.
 * - Solo entran PR de este repositorio, con «cola», sin «cola-rojo» ni «cola-conflicto», y en verde.
 * - Si alguno viene de un tren que salió en rojo («cola-solo»), pasa UNO solo, el más antiguo.
 * - Si no, hasta MAXIMO_POR_TREN, por orden de llegada (número de PR).
 */
export function elegir(prs, verde) {
  const listos = (prs ?? [])
    .filter(
      (p) =>
        !p.deOtroRepositorio &&
        p.etiquetas.includes(ETIQUETA) &&
        !p.etiquetas.includes(ROJO) &&
        !p.etiquetas.includes(CONFLICTO) &&
        !p.etiquetas.includes(A_MANO) &&
        verde(p.sha),
    )
    .sort((a, b) => a.numero - b.numero);
  const solos = listos.filter((p) => p.etiquetas.includes(SOLO));
  if (solos.length) return { modo: 'solo', tren: [solos[0]] };
  return { modo: 'tren', tren: listos.slice(0, MAXIMO_POR_TREN) };
}

/**
 * Qué se hace con cada PR del tren según cómo terminó. Pura. Devuelve [{ numero, poner, quitar, aviso }].
 */
export function despues({ verde, tren, destino, sha, enlace }) {
  if (verde)
    return tren.map((p) => {
      // Ensayo del 16 dic: la rama recibió un empuje nuevo mientras estaba en la cola. Entró la versión
      // que se verificó; la nueva sigue en la cola (no se le quita «cola») y entra cuando esté en verde.
      if (p.shaActual && p.shaActual !== p.sha)
        return {
          numero: p.numero,
          poner: [],
          quitar: [SOLO],
          aviso: `Entró en \`${destino}\` su versión verificada ${p.sha.slice(0, 10)} (commit ${sha.slice(0, 10)}). La rama ya tiene una versión nueva, ${p.shaActual.slice(0, 10)}: sigue en la cola y entra cuando su verify esté verde.`,
        };
      return {
        numero: p.numero,
        poner: [],
        quitar: [ETIQUETA, SOLO],
        aviso: `Integrada en \`${destino}\` con el commit ${sha.slice(0, 10)} (verify completo en verde sobre ese commit).`,
      };
    });
  if (tren.length > 1)
    return tren.map((p) => ({
      numero: p.numero,
      poner: [SOLO],
      quitar: [],
      aviso: `El tren con ${tren.length} ramas salió en rojo (${enlace}). Cada una vuelve a pasar sola para encontrar a la que lo rompe; no hay que hacer nada todavía.`,
    }));
  return tren.map((p) => ({
    numero: p.numero,
    poner: [ROJO],
    quitar: [ETIQUETA, SOLO],
    aviso: `Sola contra \`${destino}\` salió en rojo (${enlace}). Sale de la cola: se arregla en la rama y se vuelve a pedir.`,
  }));
}

/**
 * Por qué rebotó el empuje al destino. Pura. «regla»: lo rechazó una regla de la rama (p. ej. falta
 * «verify-listo» sobre ese commit): NO se rehace el tren, porque volvería a rebotar igual.
 * «movido»: el destino avanzó mientras se verificaba: el tren se rehace sobre el destino nuevo.
 */
export function motivoRechazo(salida) {
  const t = String(salida ?? '');
  if (/GH013|repository rule violations/i.test(t)) return 'regla';
  if (/\(fetch first\)|non-fast-forward|\[rejected\]/i.test(t)) return 'movido';
  return 'otro';
}

/** El nombre de la rama candidata de un destino (sin la vuelta). Pura. */
export const prefijoCandidata = (destino) => `cola/${String(destino).replace(/[^a-z0-9]+/g, '-')}-`;

/**
 * Ensayo del 16 dic: una vuelta cortada a mitad (cancelada, o se cayó la máquina) deja su candidata en
 * origin. Como corre una sola vuelta por destino a la vez, al empezar todas las de ese destino son
 * restos: se borran. Pura: recibe las referencias de origin («refs/heads/…»).
 */
export function candidatasViejas(refs, destino) {
  const prefijo = prefijoCandidata(destino);
  return (refs ?? [])
    .map((r) => String(r).replace(/^refs\/heads\//, ''))
    .filter((r) => r.startsWith(prefijo) && /^\d+$/.test(r.slice(prefijo.length)));
}

// ───────────────────────────── de aquí para abajo: órdenes de verdad ─────────────────────────────
const sh = (cmd, args, extra = {}) =>
  execFileSync(cmd, args, { encoding: 'utf8', ...extra }).trim();
const intento = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8' });
const aviso = (texto) => console.log(`::notice::${texto}`);
const espera = (s) => new Promise((r) => setTimeout(r, s * 1000));

function corridas(sha) {
  return JSON.parse(
    sh('gh', [
      'run',
      'list',
      '--commit',
      sha,
      '--limit',
      '50',
      '--json',
      'name,status,conclusion,headSha,event,databaseId,url,createdAt,headBranch',
    ]),
  );
}
const verde = (sha) => veredictoTren(corridas(sha), sha).ok;
// C-VERIFY-PANTALLAS-EN-TRENES: para ENTRAR al tren basta el verify de su rama (sin pantallas); para
// subir a main, «verde» exige el completo (tren o candidata).
const verdeRama = (sha) => veredictoTren(corridas(sha), sha, { soloCompletas: false }).ok;

function prsDe(destino) {
  return JSON.parse(
    sh('gh', [
      'pr',
      'list',
      '--base',
      destino,
      '--state',
      'open',
      '--label',
      ETIQUETA,
      '--limit',
      '100',
      '--json',
      'number,headRefName,headRefOid,labels,isCrossRepository',
    ]),
  ).map((p) => ({
    numero: p.number,
    rama: p.headRefName,
    sha: p.headRefOid,
    etiquetas: p.labels.map((l) => l.name),
    deOtroRepositorio: p.isCrossRepository,
  }));
}

function etiquetasListas() {
  for (const [nombre, color, texto] of [
    [ETIQUETA, '0E8A16', 'Pide entrar a main por la cola de integración'],
    [SOLO, 'FBCA04', 'Su tren salió en rojo: vuelve a pasar sola'],
    [ROJO, 'B60205', 'Salió de la cola: su verify contra main está en rojo'],
    [CONFLICTO, 'D93F0B', 'Salió de la cola: choca con main o con otra rama del tren'],
    [A_MANO, '5319E7', 'Cambia los flujos de GitHub: la integra trenes a mano'],
  ])
    intento('gh', ['label', 'create', nombre, '--color', color, '--description', texto, '--force']);
}

function aplicar(acciones) {
  for (const a of acciones) {
    const args = ['pr', 'edit', String(a.numero)];
    if (a.poner.length) args.push('--add-label', a.poner.join(','));
    if (a.quitar.length) args.push('--remove-label', a.quitar.join(','));
    if (args.length > 3) intento('gh', args);
    intento('gh', ['pr', 'comment', String(a.numero), '--body', `Cola de integración: ${a.aviso}`]);
  }
}

/** Arma la candidata sobre el destino. Devuelve { sha, dentro, fuera, aMano }. */
function armar(destino, tren) {
  sh('git', ['fetch', '-q', 'origin', destino, ...tren.map((p) => p.rama)]);
  sh('git', ['checkout', '-q', '--detach', `origin/${destino}`]);
  sh('git', ['config', 'user.name', 'cola-de-integracion']);
  sh('git', ['config', 'user.email', 'cola-de-integracion@users.noreply.github.com']);
  const dentro = [];
  const fuera = [];
  const aMano = [];
  for (const p of tren) {
    const cambia = sh('git', ['diff', '--name-only', `origin/${destino}...${p.sha}`]).split('\n');
    if (tocaFlujos(cambia)) {
      aMano.push(p);
      continue;
    }
    // La versión que se verificó, no la punta de la rama (pudo moverse después).
    const r = intento('git', ['merge', '--no-edit', '-m', `cola: ${p.rama} (#${p.numero})`, p.sha]);
    if (r.status === 0) dentro.push(p);
    else {
      intento('git', ['merge', '--abort']);
      fuera.push(p);
    }
  }
  return { sha: sh('git', ['rev-parse', 'HEAD']), dentro, fuera, aMano };
}

async function verificarCandidata(rama, sha) {
  sh('git', ['push', '-q', 'origin', `${sha}:refs/heads/${rama}`]);
  sh('gh', ['workflow', 'run', 'verify.yml', '--ref', rama]);
  let corrida = null;
  for (let i = 0; i < 30 && !corrida; i++) {
    await espera(10);
    corrida = corridas(sha).find((c) => c.name === 'verify' && c.event === 'workflow_dispatch');
  }
  if (!corrida) return { verde: false, enlace: 'el verify de la candidata no arrancó' };
  aviso(`Candidata ${sha.slice(0, 10)} verificándose: ${corrida.url}`);
  spawnSync('gh', ['run', 'watch', String(corrida.databaseId), '--interval', '30'], {
    stdio: 'ignore',
  });
  return { verde: verde(sha), enlace: corrida.url };
}

async function tren() {
  const destino = process.env.COLA_DESTINO || 'main';
  if (!destinoPermitido(destino, process.env.COLA_A_MAIN)) {
    aviso(
      `La cola no empuja a «${destino}»: a main solo con la variable COLA_A_MAIN=si (la enciende Gerencia).`,
    );
    return 0;
  }
  etiquetasListas();
  const restos = candidatasViejas(
    sh('git', ['ls-remote', '--heads', 'origin', `${prefijoCandidata(destino)}*`])
      .split('\n')
      .map((l) => l.split('\t')[1])
      .filter(Boolean),
    destino,
  );
  for (const r of restos) intento('git', ['push', '-q', 'origin', '--delete', r]);
  if (restos.length)
    aviso(`Se borraron ${restos.length} candidata(s) de vueltas cortadas: ${restos.join(', ')}`);
  const { modo, tren: elegidos } = elegir(prsDe(destino), verdeRama);
  if (elegidos.length === 0) {
    aviso(
      `Cola de ${destino}: nadie listo (sin etiqueta «cola» o su verify todavía no está verde).`,
    );
    return 0;
  }
  const { sha, dentro, fuera, aMano } = armar(destino, elegidos);
  aplicar(
    aMano.map((p) => ({
      numero: p.numero,
      poner: [A_MANO],
      quitar: [ETIQUETA, SOLO],
      aviso:
        'Esta rama cambia los flujos de GitHub (.github/workflows) y la cola no puede empujarlos con su permiso. La integra trenes a mano, con su verify en verde igual.',
    })),
  );
  aplicar(
    fuera.map((p) => ({
      numero: p.numero,
      poner: [CONFLICTO],
      quitar: [ETIQUETA, SOLO],
      aviso: `Choca con \`${destino}\` o con una rama que entró antes en el tren. Sale de la cola: se pone al día con \`${destino}\` en su rama y se vuelve a pedir.`,
    })),
  );
  if (dentro.length === 0) return 0;
  aviso(
    `Tren (${modo}) hacia ${destino}: ${dentro.map((p) => `#${p.numero} ${p.rama}`).join(', ')} → ${sha.slice(0, 10)}`,
  );
  // Si la candidata es exactamente una versión ya verificada (una sola rama, al día con el destino),
  // no se repite el verify: es el mismo commit.
  let resultado = { verde: verde(sha), enlace: 'verify de su rama' };
  const candidata = `${prefijoCandidata(destino)}${process.env.GITHUB_RUN_ID || Date.now()}`;
  let subida = false;
  if (!resultado.verde) {
    subida = true;
    resultado = await verificarCandidata(candidata, sha);
  }
  let integrado = false;
  let rechazo = null;
  if (resultado.verde) {
    // Avance rápido, nunca forzado: si el destino se movió mientras tanto, GitHub lo rechaza y el
    // tren se rehace en la próxima vuelta sobre el destino nuevo (nadie pierde su lugar).
    const p = intento('git', ['push', 'origin', `${sha}:refs/heads/${destino}`]);
    integrado = p.status === 0;
    if (!integrado) {
      rechazo = motivoRechazo(p.stderr);
      if (rechazo === 'movido')
        aviso(`«${destino}» se movió mientras se verificaba: el tren se rehace. ${p.stderr}`);
      else
        console.log(
          `::error::La regla de «${destino}» rechazó el empuje de ${sha.slice(0, 10)} aunque su verify está en verde. El tren NO se rehace (rebotaría igual): revisar la regla. ${p.stderr}`,
        );
    }
  }
  if (subida) intento('git', ['push', '-q', 'origin', '--delete', candidata]);
  if (integrado) {
    // La punta de cada rama AHORA: si recibió un empuje mientras tanto, su versión nueva sigue en la cola.
    const ahora = new Map(prsDe(destino).map((p) => [p.numero, p.sha]));
    const conPunta = dentro.map((p) => ({ ...p, shaActual: ahora.get(p.numero) ?? p.sha }));
    aplicar(despues({ verde: true, tren: conPunta, destino, sha, enlace: resultado.enlace }));
    // Un empuje hecho por Actions no dispara flujos: se llama a «verify» en el destino, que reconoce
    // el commit como ya verificado (segundos) y, en main, deja pasar a «publicar».
    intento('gh', ['workflow', 'run', 'verify.yml', '--ref', destino]);
    aviso(`${destino} avanzó a ${sha.slice(0, 10)} con ${dentro.length} rama(s).`);
  } else if (!resultado.verde) {
    aplicar(despues({ verde: false, tren: dentro, destino, sha, enlace: resultado.enlace }));
  }
  // Si queda gente esperando, otra vuelta (solo si esta avanzó en algo: nunca un bucle en seco).
  const avanzo =
    rechazo !== 'regla' &&
    rechazo !== 'otro' &&
    (integrado || !resultado.verde || fuera.length > 0 || aMano.length > 0);
  if (avanzo && elegir(prsDe(destino), verdeRama).tren.length > 0)
    intento('gh', [
      'workflow',
      'run',
      'cola.yml',
      '--ref',
      process.env.COLA_REF || 'main',
      '-f',
      `destino=${destino}`,
    ]);
  if (rechazo === 'regla' || rechazo === 'otro') return 1;
  return resultado.verde || integrado ? 0 : 1;
}

function pedir(ramaDada, destino = 'main') {
  const rama = ramaDada || sh('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
  if (rama === 'main' || rama === destino) {
    console.error('Se pide desde una rama de trabajo, no desde el destino.');
    return 1;
  }
  if (intento('git', ['ls-remote', '--exit-code', '--heads', 'origin', rama]).status !== 0) {
    console.error(`La rama ${rama} no está subida a origin: súbela primero (git push).`);
    return 1;
  }
  etiquetasListas();
  const abiertos = JSON.parse(
    sh('gh', [
      'pr',
      'list',
      '--head',
      rama,
      '--base',
      destino,
      '--state',
      'open',
      '--json',
      'number',
    ]),
  );
  const numero =
    abiertos[0]?.number ??
    Number(
      sh('gh', [
        'pr',
        'create',
        '--base',
        destino,
        '--head',
        rama,
        '--title',
        `Cola: ${rama}`,
        '--body',
        'Pide entrar por la cola de integración (C-COLA-DE-INTEGRACION): entra sola cuando su verify completo esté verde.',
      ])
        .split('/')
        .pop(),
    );
  sh('gh', [
    'pr',
    'edit',
    String(numero),
    '--add-label',
    ETIQUETA,
    '--remove-label',
    `${ROJO},${CONFLICTO},${A_MANO}`,
  ]);
  // La cola también se despierta sola cada vez que termina un verify; esto solo la adelanta.
  intento('gh', ['workflow', 'run', 'cola.yml', '-f', `destino=${destino}`]);
  console.log(
    `En la cola hacia ${destino}: #${numero} ${rama}. Entra sola cuando su verify esté verde.`,
  );
  return 0;
}

function estado(destino = 'main') {
  const todos = JSON.parse(
    sh('gh', [
      'pr',
      'list',
      '--base',
      destino,
      '--state',
      'open',
      '--limit',
      '100',
      '--json',
      'number,headRefName,headRefOid,labels',
    ]),
  );
  const con = (e) => todos.filter((p) => p.labels.some((l) => l.name === e));
  for (const p of con(ETIQUETA))
    console.log(
      `espera  #${p.number} ${p.headRefName} · verify ${verde(p.headRefOid) ? 'verde' : 'todavía no verde'}${p.labels.some((l) => l.name === SOLO) ? ' · pasa sola' : ''}`,
    );
  for (const p of con(ROJO)) console.log(`rojo    #${p.number} ${p.headRefName}`);
  for (const p of con(CONFLICTO)) console.log(`choca   #${p.number} ${p.headRefName}`);
  if (!con(ETIQUETA).length) console.log(`Nadie espera en la cola de ${destino}.`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [accion, a, b] = process.argv.slice(2);
  if (accion === 'tren') process.exit(await tren());
  else if (accion === 'pedir') process.exit(pedir(a, b));
  else if (accion === 'estado') process.exit(estado(a));
  else {
    console.error('Acciones: pedir [rama] [destino], estado [destino], tren (solo en la nube).');
    process.exit(1);
  }
}

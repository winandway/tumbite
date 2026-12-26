// C-RECORRIDO-TANDAS: corre una tanda del recorrido y cuida su reloj. Avisa en la corrida (anotación de
// GitHub y resumen) en cuanto pasa el 70 % de su límite y, si no alcanza, la corta ELLA MISMA un poco antes
// que GitHub, con un error que dice qué tanda fue, cuántas pruebas faltaban y qué hacer. Antes GitHub
// cortaba en silencio y parecía un fallo sin causa (tren 29, 26 dic 2026).
// Uso: node scripts/recorrido/con-tiempo.mjs <limite-en-minutos> <nombre> -- <comando…>
import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { pruebaTerminada, totalDePruebas } from './registro.mjs';

export const UMBRAL = 0.7;
/** Se corta a este punto del límite: queda tiempo para explicarlo y cerrar antes del corte de GitHub. */
export const CORTE = 0.95;
const QUE_HACER =
  'Reparte de nuevo: node scripts/recorrido/medir-tandas.mjs <corrida verde>; si alguna sigue sobre el margen, suma una tanda (NUMERO_DE_TANDAS).';

/** «iba por la 76 de 88 (faltaban 12)», o que no llegó a empezar. */
export function avance(total, hechas) {
  if (total === null) return 'todavía no empezaba las pruebas (preparar y compilar)';
  return `iba por la ${hechas} de ${total} pruebas (faltaban ${total - hechas})`;
}

/** El aviso que toca para lo que tardó (o null si va bien). */
export function avisoDeTiempo(nombre, segundos, limiteMin) {
  const limite = limiteMin * 60;
  if (segundos <= limite * UMBRAL) return null;
  const pct = Math.round((segundos / limite) * 100);
  return `${nombre} tardó ${Math.round(segundos / 60)} min, el ${pct} % de su límite de ${limiteMin} min. ${QUE_HACER}`;
}

/** El error cuando no alcanzó el tiempo. */
export function errorDeCorte(nombre, limiteMin, total, hechas, fallaron) {
  const estado = fallaron ? `${fallaron} fallaron` : 'ninguna falló';
  return `${nombre} NO ALCANZÓ A TERMINAR en ${limiteMin} min: ${avance(total, hechas)}; ${estado}. ${QUE_HACER}`;
}

function anotar(nivel, texto) {
  console.log(`::${nivel} title=Tiempo del recorrido::${texto}`);
  const resumen = process.env.GITHUB_STEP_SUMMARY;
  // La ruta del resumen la pone GitHub en la corrida (no viene de nadie de afuera).
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  if (resumen) appendFileSync(resumen, `${nivel === 'error' ? '❌' : '⚠️'} ${texto}\n\n`);
}

function principal([limiteTexto, nombre, separador, ...comando]) {
  const limiteMin = Number(limiteTexto);
  if (!limiteMin || !nombre || separador !== '--' || !comando.length)
    throw new Error('uso: con-tiempo.mjs <limite-min> <nombre> -- <comando…>');
  const limiteMs = limiteMin * 60_000;
  const inicio = Date.now();
  let total = null;
  let hechas = 0;
  let fallaron = 0;
  let cortada = false;

  // En su propio grupo de procesos: al cortar se cierra todo (npm, Playwright, servidor y navegador).
  const hijo = spawn(comando.join(' '), {
    stdio: ['inherit', 'pipe', 'inherit'],
    shell: true,
    detached: true,
  });
  const matar = (senal) => {
    try {
      process.kill(-hijo.pid, senal);
    } catch (e) {
      if (e.code !== 'ESRCH') throw e; // ya había terminado
    }
  };
  for (const senal of ['SIGINT', 'SIGTERM']) process.on(senal, () => matar(senal));

  createInterface({ input: hijo.stdout }).on('line', (linea) => {
    console.log(linea);
    total = totalDePruebas(linea) ?? total;
    const p = pruebaTerminada(linea);
    if (!p) return;
    hechas += 1;
    if (p.estado === '✘') fallaron += 1;
  });

  const alUmbral = setTimeout(() => {
    anotar(
      'warning',
      `${nombre} pasó del ${UMBRAL * 100} % de su límite de ${limiteMin} min: ${avance(total, hechas)}. ${QUE_HACER}`,
    );
  }, limiteMs * UMBRAL);
  const alCorte = setTimeout(() => {
    cortada = true;
    anotar('error', errorDeCorte(nombre, limiteMin, total, hechas, fallaron));
    matar('SIGTERM');
    setTimeout(() => matar('SIGKILL'), 10_000).unref();
    // Aunque algo quede con la salida abierta, este guion termina.
    setTimeout(() => process.exit(1), 15_000).unref();
  }, limiteMs * CORTE);

  hijo.on('close', (codigo) => {
    clearTimeout(alUmbral);
    clearTimeout(alCorte);
    const segundos = (Date.now() - inicio) / 1000;
    console.log(`${nombre}: ${Math.round(segundos)} s de ${limiteMin * 60} s`);
    const aviso = cortada ? null : avisoDeTiempo(nombre, segundos, limiteMin);
    if (aviso) anotar('warning', aviso);
    process.exit(cortada ? 1 : (codigo ?? 1));
  });
}

if (import.meta.url === `file://${process.argv[1]}`) principal(process.argv.slice(2));

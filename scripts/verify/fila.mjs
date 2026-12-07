// C-VERIFY-EN-FILA (30 nov 2026, Gerencia): un solo `npm run verify` a la vez en toda la máquina.
// Ocho sesiones de Divoox empujaban a la vez y cada pre-push corría el verify completo: la Mac llegó
// a carga 113 y los pre-push fallaban por tiempo. El verify sigue COMPLETO; solo se hace en fila.
// El candado es una carpeta (mkdir es atómico) compartida por todos los worktrees, con el dueño
// (pid, carpeta, hora) adentro. Si el dueño murió sin soltarlo, el siguiente lo limpia y sigue.
/* eslint-disable security/detect-non-literal-fs-filename -- carpeta fija del candado, dada por quien llama */
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const CANDADO = join(homedir(), '.cache', 'divoox-verify.lock');

/** ¿Ese proceso sigue vivo? (señal 0: no lo toca, solo pregunta). */
export function vivo(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e?.code === 'EPERM';
  }
}

/** Quién tiene el candado ahora (o null). */
export function dueno(candado = CANDADO) {
  try {
    return JSON.parse(readFileSync(join(candado, 'dueno.json'), 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Intenta tomar el candado una vez. Devuelve true si es nuestro. Si lo tiene un proceso muerto (o
 * quedó a medio escribir hace más de un minuto), lo limpia y lo toma.
 */
export function tomar(candado = CANDADO, yo = { pid: process.pid, carpeta: process.cwd() }) {
  mkdirSync(join(candado, '..'), { recursive: true });
  try {
    mkdirSync(candado);
  } catch (e) {
    if (e?.code !== 'EEXIST') throw e;
    const d = dueno(candado);
    const huerfano = d ? !vivo(d.pid) : Date.now() - (statEn(candado) ?? Date.now()) > 60_000;
    if (!huerfano) return false;
    rmSync(candado, { recursive: true, force: true });
    try {
      mkdirSync(candado);
    } catch {
      return false;
    }
  }
  try {
    writeFileSync(join(candado, 'dueno.json'), JSON.stringify({ ...yo, desde: Date.now() }));
  } catch {
    return false; // la carpeta desapareció entre crearla y escribir: se vuelve a esperar, sin caerse
  }
  return true;
}

/** Cuándo se creó la carpeta del candado (para el que quedó a medio escribir). */
function statEn(candado) {
  try {
    return statSync(candado).mtimeMs;
  } catch {
    return null;
  }
}

/**
 * Suelta el candado solo si es nuestro (nunca el de otro). C-FILA-SOLTAR-SOLO-LO-SUYO (6 dic 2026):
 * antes, si el dueño todavía no estaba escrito (otra sesión acababa de crear la carpeta y aún no
 * escribía dueno.json), cualquiera que saliera lo borraba: la que entraba se caía al escribir su
 * dueño, o dos compuertas corrían a la vez. Sin dueño escrito no se suelta: si de verdad quedó
 * huérfano, `tomar` lo limpia al minuto.
 */
export function soltar(candado = CANDADO, pid = process.pid) {
  const d = dueno(candado);
  if (!d || d.pid !== pid) return false;
  rmSync(candado, { recursive: true, force: true });
  return true;
}

/** El aviso mientras se espera: quién va y desde cuándo. */
export function avisoEspera(d, ahora = Date.now()) {
  if (!d) return 'esperando turno de la compuerta (otra sesión está verificando)…';
  const min = Math.max(0, Math.round((ahora - d.desde) / 60_000));
  const donde =
    String(d.carpeta ?? '')
      .split('/')
      .filter(Boolean)
      .pop() ?? 'otra sesión';
  return `esperando turno de la compuerta (otra sesión está verificando: ${donde}, proceso ${d.pid}, hace ${min} min)`;
}

/*
 * C-FILA-POR-LLEGADA (6 dic 2026, Gerencia): antes, cada sesión preguntaba cada 5 s y entraba la
 * primera que preguntara al soltarse el candado: un sorteo. Una sesión urgente esperó 66 minutos
 * mientras entraban otras que llegaron después. Ahora cada una saca un número de turno (un archivo en
 * la carpeta de turnos) y solo entra la de número más bajo entre las que siguen vivas. Los turnos de
 * procesos muertos se borran solos. Preguntar más seguido ya no sirve para colarse.
 */

/** La carpeta de los turnos de un candado. */
export function carpetaTurnos(candado = CANDADO) {
  return `${candado}.turnos`;
}

const pidDeTurno = (nombre) => Number(String(nombre).split('-')[1]?.replace('.json', ''));

/** Saca un número de turno (hora de llegada y proceso) y lo deja escrito. Devuelve el turno. */
export function sacarTurno(
  candado = CANDADO,
  yo = { pid: process.pid, carpeta: process.cwd() },
  ahora = Date.now(),
) {
  const dir = carpetaTurnos(candado);
  mkdirSync(dir, { recursive: true });
  const turno = `${String(ahora).padStart(15, '0')}-${String(yo.pid).padStart(10, '0')}.json`;
  writeFileSync(join(dir, turno), JSON.stringify({ ...yo, desde: ahora }));
  return turno;
}

/** Los turnos que siguen vivos, en orden de llegada. Los de procesos muertos se borran. */
export function turnosVivos(candado = CANDADO) {
  const dir = carpetaTurnos(candado);
  let nombres;
  try {
    nombres = readdirSync(dir).filter((n) => /^\d{15}-\d{10}\.json$/.test(n));
  } catch {
    return [];
  }
  const vivos = [];
  for (const n of nombres.sort()) {
    if (vivo(pidDeTurno(n))) vivos.push(n);
    else rmSync(join(dir, n), { force: true });
  }
  return vivos;
}

/** ¿Es el turno más antiguo de los vivos? */
export function meToca(candado, turno) {
  return turnosVivos(candado)[0] === turno;
}

/** Cuántos turnos vivos van delante. */
export function delante(candado, turno) {
  const v = turnosVivos(candado);
  const i = v.indexOf(turno);
  return i < 0 ? v.length : i;
}

/** Devuelve el turno (al entrar o al salir). */
export function soltarTurno(candado, turno) {
  if (turno) rmSync(join(carpetaTurnos(candado), turno), { force: true });
}

// C-VERIFY-EN-FILA (30 nov 2026, Gerencia): un solo `npm run verify` a la vez en toda la máquina.
// Ocho sesiones de Divoox empujaban a la vez y cada pre-push corría el verify completo: la Mac llegó
// a carga 113 y los pre-push fallaban por tiempo. El verify sigue COMPLETO; solo se hace en fila.
// El candado es una carpeta (mkdir es atómico) compartida por todos los worktrees, con el dueño
// (pid, carpeta, hora) adentro. Si el dueño murió sin soltarlo, el siguiente lo limpia y sigue.
/* eslint-disable security/detect-non-literal-fs-filename -- carpeta fija del candado, dada por quien llama */
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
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
  writeFileSync(join(candado, 'dueno.json'), JSON.stringify({ ...yo, desde: Date.now() }));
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

/** Suelta el candado solo si es nuestro (nunca el de otro). */
export function soltar(candado = CANDADO, pid = process.pid) {
  const d = dueno(candado);
  if (d && d.pid !== pid) return false;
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

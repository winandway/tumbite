// C-MAIN-SOLO-VERDE (12 dic 2026, plan CI/CD de Richard). La protección de main, escrita y lista:
// main solo acepta un commit que ya tiene «verify-listo» en verde (el último trabajo del flujo
// «verify»), no se puede borrar ni reescribir, y nadie se la salta (sin excepciones: todas las
// sesiones usan la misma cuenta, una excepción «para el dueño» sería no tener protección).
// La regla vive en .github/reglas/main-solo-verde.json. Las reglas de rama («rulesets») existen en
// repositorios públicos del plan gratis (documentación oficial de GitHub).
//
//   node scripts/verify/proteger-main.mjs ver                     → qué reglas hay hoy en el repositorio
//   node scripts/verify/proteger-main.mjs encender --lo-confirmo-trenes
//   node scripts/verify/proteger-main.mjs apagar                  → la quita (emergencia; se dice a Gerencia)
//   node scripts/verify/proteger-main.mjs ensayo <rama>           → la misma regla sobre una rama de ensayo
//
// SOLO se enciende cuando la sesión de trenes confirma que no hay ningún tren ni arreglo a medio subir:
// desde ese minuto, un empuje a main de un commit sin verify verde rebota (también los de emergencia;
// el camino es: rama → verify en la nube → cola o tren.mjs subir).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ARCHIVO = new URL('../../.github/reglas/main-solo-verde.json', import.meta.url);
// eslint-disable-next-line security/detect-non-literal-fs-filename -- archivo fijo del repositorio
export const leerRegla = () => JSON.parse(readFileSync(ARCHIVO, 'utf8'));

/** La misma regla, apuntada a otra rama (para ensayarla sin tocar main). Pura. */
export function reglaPara(regla, rama, nombre) {
  return {
    ...regla,
    name: nombre,
    conditions: { ref_name: { include: [`refs/heads/${rama}`], exclude: [] } },
  };
}

/** Lo que la regla tiene que exigir siempre. Devuelve lo que falta (vacío = bien). Pura. */
export function revisarRegla(regla) {
  const falta = [];
  const tipos = (regla.rules ?? []).map((r) => r.type);
  if (regla.enforcement !== 'active') falta.push('la regla no está activa');
  if ((regla.bypass_actors ?? []).length) falta.push('hay quien se la puede saltar');
  for (const t of ['deletion', 'non_fast_forward', 'required_status_checks'])
    if (!tipos.includes(t)) falta.push(`falta la regla ${t}`);
  const exigidos =
    (regla.rules ?? []).find((r) => r.type === 'required_status_checks')?.parameters
      ?.required_status_checks ?? [];
  if (!exigidos.some((c) => c.context === 'verify-listo')) falta.push('no exige «verify-listo»');
  return falta;
}

const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8' }).trim();
const repo = () => gh('repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner');

function existentes() {
  return JSON.parse(gh('api', `repos/${repo()}/rulesets`));
}
function poner(regla) {
  const ya = existentes().find((r) => r.name === regla.name);
  const ruta = ya ? `repos/${repo()}/rulesets/${ya.id}` : `repos/${repo()}/rulesets`;
  execFileSync('gh', ['api', '-X', ya ? 'PUT' : 'POST', ruta, '--input', '-'], {
    input: JSON.stringify(regla),
    stdio: ['pipe', 'inherit', 'inherit'],
  });
}
function quitar(nombre) {
  const ya = existentes().find((r) => r.name === nombre);
  if (ya) gh('api', '-X', 'DELETE', `repos/${repo()}/rulesets/${ya.id}`);
  return Boolean(ya);
}

function principal([accion, a]) {
  const regla = leerRegla();
  const falta = revisarRegla(regla);
  if (falta.length) {
    console.error(`La regla escrita está incompleta: ${falta.join('; ')}`);
    return 1;
  }
  if (accion === 'ver') {
    const hay = existentes();
    console.log(
      hay.length
        ? hay.map((r) => `${r.name} · ${r.enforcement} · id ${r.id}`).join('\n')
        : 'El repositorio no tiene ninguna regla de rama encendida.',
    );
    return 0;
  }
  if (accion === 'encender') {
    if (a !== '--lo-confirmo-trenes') {
      console.error(
        'No se enciende sin la confirmación de la sesión de trenes (ningún tren ni arreglo a medio subir): agrega --lo-confirmo-trenes.',
      );
      return 1;
    }
    poner(regla);
    console.log(
      '\nProtección de main ENCENDIDA: solo entra un commit con «verify-listo» en verde.',
    );
    return 0;
  }
  if (accion === 'apagar') {
    console.log(quitar(regla.name) ? 'Protección de main APAGADA.' : 'No estaba encendida.');
    return 0;
  }
  if (accion === 'ensayo' || accion === 'ensayo-quitar') {
    if (!/^cola-ensayo\/[a-z0-9-]+$/.test(a ?? '')) {
      console.error('El ensayo solo va sobre una rama cola-ensayo/<algo>.');
      return 1;
    }
    const nombre = `ensayo-${a.replace('/', '-')}`;
    if (accion === 'ensayo') poner(reglaPara(regla, a, nombre));
    else quitar(nombre);
    console.log(`\nRegla de ensayo ${accion === 'ensayo' ? 'puesta sobre' : 'quitada de'} ${a}.`);
    return 0;
  }
  console.error(
    'Acciones: ver, encender --lo-confirmo-trenes, apagar, ensayo <rama>, ensayo-quitar <rama>.',
  );
  return 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exit(principal(process.argv.slice(2)));

// C-ARRANQUE-SESION (16 dic 2026, sesión DevEx por orden de Gerencia). Lo corre cada sesión de Claude al
// empezar (gancho «SessionStart» de .claude/settings.json), en cualquiera de las dos cuentas de Richard:
// lo que sigue vive en el repositorio, no en la memoria de una sesión.
//   1. Ganchos centrales: los pone al día con origin/main y repara la ruta si una instalación la pisó.
//   2. Instalación propia: avisa si esta copia toma los paquetes de la carpeta principal.
//   3. La Mac: semáforo de memoria y cuántas sesiones más caben (solo informa; nunca cierra nada).
// Lo que imprime le llega a la sesión como contexto. Nunca falla y tarda menos de un segundo.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { registrar } from './eventos.mjs';
import { linea, medir } from './estado-mac.mjs';
import { ponerAlDia, tienePolitica } from './ganchos.mjs';

// La copia es la del propio guion, no la carpeta desde donde lo llamaron.
const cwd = fileURLToPath(new URL('../../', import.meta.url));
const avisos = [];
try {
  if (tienePolitica('origin/main', cwd)) ponerAlDia(cwd);
} catch (e) {
  avisos.push(`ganchos: no se pudieron revisar (${e.message}).`);
}
if (
  existsSync(join(cwd, 'package-lock.json')) &&
  !existsSync(join(cwd, 'node_modules', '.package-lock.json'))
)
  avisos.push(
    'Esta copia NO tiene instalación propia: toma los paquetes de la carpeta principal (otra rama) y los tipos fallan. Antes de probar o empujar: node scripts/devex/instalar.mjs (unos 15 s con la caché compartida).',
  );
try {
  const e = medir();
  avisos.push(linea(e));
  registrar(
    'mac',
    {
      color: e.color,
      librePct: e.librePct,
      swapUsadoMb: e.swapUsadoMb,
      sesiones: e.sesiones,
      mcp: e.mcp,
    },
    cwd,
  );
} catch (e) {
  avisos.push(`estado de la Mac: no se pudo medir (${e.message}).`);
}
console.log(`Arranque Divoox (C-ARRANQUE-SESION): ${avisos.join(' ')}`);
process.exit(0);

// C-VERIFY-EN-FILA (30 nov 2026, Gerencia): el pre-push corre `npm run verify` COMPLETO, pero en
// fila: espera su turno si otro worktree de Divoox ya está verificando, y suelta el candado al
// terminar, falle o no, y también si lo cortan (Ctrl+C, cierre de la terminal). Las pruebas usan
// la mitad de los núcleos (DIVOOX_VERIFY_LOCAL, en vitest.config.mts).
// Uso: node scripts/verify/verify-en-fila.mjs
import { spawn } from 'node:child_process';
import { CANDADO, avisoEspera, dueno, soltar, tomar } from './fila.mjs';

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let ultimo = '';
while (!tomar(CANDADO)) {
  const aviso = avisoEspera(dueno(CANDADO));
  if (aviso !== ultimo) console.log(aviso);
  ultimo = aviso;
  await espera(5_000);
}
console.log('turno de verify: empieza');
const hijo = spawn('npm', ['run', 'verify'], {
  stdio: 'inherit',
  env: { ...process.env, DIVOOX_VERIFY_LOCAL: '1' },
});
const salir = (codigo) => {
  soltar(CANDADO);
  process.exit(codigo);
};
for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(senal, () => {
    hijo.kill(senal);
    salir(130);
  });
process.on('exit', () => soltar(CANDADO));
hijo.on('exit', (codigo) => salir(codigo ?? 1));

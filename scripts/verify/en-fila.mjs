// C-COMPUERTA-EN-FILA (2 dic 2026, Gerencia: «la Mac de Richard está muy lenta… cinco o seis sesiones
// corren a la vez la compuerta local completa»). Corre UN comando de la compuerta local (el pre-commit,
// el pre-push o `npm run verify` a mano) en la MISMA fila de toda la máquina (C-VERIFY-EN-FILA):
// solo una compuerta a la vez; las demás esperan su turno con un aviso claro. Nunca se salta nada:
// el comando corre COMPLETO, solo que en fila. Si la compuerta muere, el candado se libera solo (el
// siguiente ve que su proceso ya no existe). Las pruebas usan la mitad de los núcleos
// (DIVOOX_VERIFY_LOCAL, en vitest.config.mts), también las del pre-commit.
// Dentro de una compuerta que ya tiene el turno (DIVOOX_COMPUERTA_TOMADA), corre directo: el pre-push
// llama a `npm run verify`, que también pasa por aquí, y no se espera a sí mismo.
// REGLA (Gerencia, 6 dic 2026): todo guardado y toda compuerta se lanzan en segundo plano, con su
// registro. La espera por orden de llegada puede pasar de diez minutos, y una orden en primer plano
// se corta sola a los diez (sale con 130 o 143 mientras espera turno).
// Uso: node scripts/verify/en-fila.mjs <comando> [argumentos…]
import { spawn } from 'node:child_process';
import {
  CANDADO,
  avisoEspera,
  delante,
  dueno,
  meToca,
  sacarTurno,
  soltar,
  soltarTurno,
  tomar,
} from './fila.mjs';

const [comando, ...args] = process.argv.slice(2);
if (!comando) {
  console.error('Uso: node scripts/verify/en-fila.mjs <comando> [argumentos…]');
  process.exit(2);
}
const candado = process.env.DIVOOX_COMPUERTA_CANDADO || CANDADO;
const yaTengoTurno = process.env.DIVOOX_COMPUERTA_TOMADA === candado;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// C-FILA-POR-LLEGADA: se saca número al llegar y se entra por orden, no al que pregunte primero.
const turno = yaTengoTurno ? null : sacarTurno(candado);
const devolverTurno = () => soltarTurno(candado, turno);
if (!yaTengoTurno) {
  let ultimo = '';
  while (!(meToca(candado, turno) && tomar(candado))) {
    const n = delante(candado, turno);
    const aviso = `${avisoEspera(dueno(candado))} · ${n === 0 ? 'eres el siguiente' : n === 1 ? '1 turno delante' : `${n} turnos delante`}`;
    if (aviso !== ultimo) console.log(aviso);
    ultimo = aviso;
    await espera(Number(process.env.DIVOOX_COMPUERTA_ESPERA_MS) || 2_000);
  }
  devolverTurno();
  console.log('turno de la compuerta: empieza');
}
const hijo = spawn(comando, args, {
  stdio: 'inherit',
  env: {
    ...process.env,
    DIVOOX_COMPUERTA_TOMADA: candado,
    // La mitad de los núcleos en la Mac; en la nube (CI) se usan todos.
    ...(process.env.CI ? {} : { DIVOOX_VERIFY_LOCAL: '1' }),
  },
});
const salir = (codigo) => {
  if (!yaTengoTurno) soltar(candado);
  process.exit(codigo);
};
for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(senal, () => {
    hijo.kill(senal);
    devolverTurno();
    salir(130);
  });
process.on('exit', () => {
  devolverTurno();
  if (!yaTengoTurno) soltar(candado);
});
hijo.on('exit', (codigo) => salir(codigo ?? 1));

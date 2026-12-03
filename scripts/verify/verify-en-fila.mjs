// C-VERIFY-EN-FILA / C-COMPUERTA-EN-FILA: se queda por compatibilidad (guiones y documentos viejos lo
// nombran). Hoy la fila vive en scripts/verify/en-fila.mjs y `npm run verify` ya pasa por ella.
// Uso: node scripts/verify/verify-en-fila.mjs
import { spawn } from 'node:child_process';

const hijo = spawn('npm', ['run', 'verify'], { stdio: 'inherit' });
hijo.on('exit', (codigo) => process.exit(codigo ?? 1));

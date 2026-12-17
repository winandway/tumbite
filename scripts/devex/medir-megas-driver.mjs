#!/usr/bin/env node
// C-DRIVER-POCOS-MEGAS · mide los bytes REALES en el cable (TLS incluido, HTTP/2 como la app) de cada
// llamada que hace el inicio de Driver, y calcula los MB/hora de un conductor conectado y quieto.
// SOLO staging (se niega con cualquier otro sitio). No escribe en ninguna base: son lecturas.
//
// Uso: DRIVER_TOKEN=<token de la cuenta demo de staging> node scripts/devex/medir-megas-driver.mjs [--sitio https://staging.tumbite.com]
// Sin DRIVER_TOKEN, lee ~/.config/tumbite/driver-token-pruebas. Nunca imprime el token.
import http2 from 'node:http2';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const argSitio = process.argv.indexOf('--sitio');
const sitio = new URL(argSitio > 0 ? process.argv[argSitio + 1] : 'https://staging.tumbite.com');
if (sitio.hostname !== 'staging.tumbite.com' && !sitio.hostname.endsWith('.workers.dev')) {
  console.error('Solo se mide en staging o en una vista previa de rama. Nada de producción.');
  process.exit(2);
}
let token = process.env.DRIVER_TOKEN;
if (!token) {
  try {
    token = readFileSync(join(homedir(), '.config/tumbite/driver-token-pruebas'), 'utf8').trim();
  } catch {
    console.error('Falta DRIVER_TOKEN (o el archivo ~/.config/tumbite/driver-token-pruebas).');
    process.exit(2);
  }
}

const CRITICO = [
  '/datos/repartidor/estado',
  '/datos/repartidor/ofertas',
  '/datos/conductor/operaciones/actual',
  '/datos/conductor/operaciones/ofertas',
];
const VIVO = ['/datos/conductor/panel-servicios', '/datos/v1/flex/conductor/rutas'];
const CADA_MINUTO = ['/datos/billetera'];
const PREGUNTA = '/datos/pregunta-corta?app=driver';
const N = 12;

const s = http2.connect(sitio.origin);
await new Promise((r) => s.once('connect', r));
const pedir = (p) =>
  new Promise((ok) => {
    const r = s.request({
      ':path': p,
      authorization: `Bearer ${token}`,
      'accept-encoding': 'gzip, br',
      'user-agent': 'okhttp/4.12.0',
    });
    let estado = 0;
    r.on('response', (h) => (estado = Number(h[':status'])));
    r.on('data', () => {});
    r.on('end', () => ok(estado));
    r.end();
  });
await pedir(PREGUNTA); // calienta TLS

const medir = async (ruta) => {
  const r0 = s.socket.bytesRead;
  const t0 = s.socket.bytesWritten;
  let malas = 0;
  for (let i = 0; i < N; i++) if ((await pedir(ruta)) !== 200) malas++;
  return { ruta, rx: (s.socket.bytesRead - r0) / N, tx: (s.socket.bytesWritten - t0) / N, malas };
};

const todas = [PREGUNTA, ...CRITICO, ...VIVO, ...CADA_MINUTO];
const m = new Map();
for (const ruta of todas) m.set(ruta, await medir(ruta));
s.close();

console.log(
  'ruta'.padEnd(46),
  'bajada B'.padStart(9),
  'subida B'.padStart(9),
  '(promedio de',
  N,
  'llamadas)',
);
for (const x of m.values())
  console.log(
    x.ruta.padEnd(46),
    String(Math.round(x.rx)).padStart(9),
    String(Math.round(x.tx)).padStart(9),
    x.malas ? `⚠ ${x.malas} no fueron 200 (¿token vencido?)` : '',
  );

const suma = (rutas, esRx) => rutas.reduce((a, r) => a + (esRx ? m.get(r).rx : m.get(r).tx), 0);
const MB = (bytes) => bytes / 1e6;
const VUELTAS_HORA = 3600 / 5; // cada 5 s
const cadaVuelta = [...CRITICO, ...VIVO];
const todo = [...cadaVuelta, ...CADA_MINUTO];
const antes = MB(suma(todo, true) * VUELTAS_HORA);
const ahora = MB(suma(cadaVuelta, true) * VUELTAS_HORA + suma(CADA_MINUTO, true) * 60);
const corta = MB(
  m.get(PREGUNTA).rx * VUELTAS_HORA +
    suma(CRITICO, true) * 60 +
    suma([...VIVO, ...CADA_MINUTO], true) * 12,
);
console.log('');
console.log(`Bajada de un conductor conectado y quieto (una hora, sin ofertas):`);
console.log(`  antes (todo cada 5 s) ........................ ${antes.toFixed(2)} MB/h`);
console.log(
  `  ahora (todo menos la billetera cada 5 s) ${ahora.toFixed(2)} MB/h  (${(((ahora - antes) / antes) * 100).toFixed(0)} %)`,
);
console.log(
  `  con «Pregunta corta» encendida ............... ${corta.toFixed(2)} MB/h  (${(((corta - antes) / antes) * 100).toFixed(0)} %)`,
);
console.log(
  'Nota: «antes» y «ahora» son del servidor desplegado; las cabeceras cortas se ven al comparar los bytes por llamada.',
);

// C-RECIBOS-AVISOS (6 dic 2026, Gerencia: «que Richard pruebe los avisos en su número de Estados
// Unidos») — todos los países. Manda UN aviso de prueba a los teléfonos de UNA cuenta de prueba de
// producción y espera el recibo de entrega del servicio de avisos (Expo): dice si llegó o por qué no.
// Solo LEE la base de producción (los tokens de esa cuenta); no escribe nada.
//
// Uso:
//   node scripts/produccion/aviso-prueba-cuenta.mjs <usuario_id>             → manda ya
//   node scripts/produccion/aviso-prueba-cuenta.mjs <usuario_id> --esperar   → espera (hasta 3 h) a
//        que esa cuenta abra la app en un teléfono nuevo y entonces manda
//
// Solo cuentas marcadas de prueba (usuarios.es_prueba = 1): nunca a una persona real.
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: archivos fijos de ~/.config */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const usuario = process.argv[2];
const esperar = process.argv.includes('--esperar');
if (!usuario) {
  console.error('Falta el id de la cuenta de prueba.');
  process.exit(1);
}
const LLAVE = execSync(
  'security find-generic-password -a tumbite -s yadominios-llave-ia-tumbite -w',
)
  .toString()
  .trim();
const archivoExpo = join(homedir(), '.config', 'tumbite', 'expo-token');
const EXPO = existsSync(archivoExpo) ? readFileSync(archivoExpo, 'utf8').trim() : '';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function sql(consulta, params = []) {
  await espera(600);
  const r = await fetch('https://yapanel.yadominios.com/api/sitio/v1/consultar_base', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${LLAVE}` },
    body: JSON.stringify({ sql: consulta, params }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.ok) throw new Error(`base: ${r.status} ${JSON.stringify(d).slice(0, 200)}`);
  return d.resultado.results ?? [];
}

async function expo(ruta, cuerpo) {
  const headers = { 'content-type': 'application/json', accept: 'application/json' };
  if (EXPO) headers.authorization = `Bearer ${EXPO}`;
  const r = await fetch(`https://exp.host/--/api/v2/push/${ruta}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(cuerpo),
  });
  return { estado: r.status, datos: await r.json().catch(() => null) };
}

const [cuenta] = await sql('SELECT nombre, es_prueba, idioma FROM usuarios WHERE id = ?', [
  usuario,
]);
if (!cuenta) throw new Error('Esa cuenta no existe en producción.');
if (cuenta.es_prueba !== 1)
  throw new Error('Esa cuenta no está marcada de prueba: no se le manda.');

const desde = new Date().toISOString().slice(0, 19).replace('T', ' ');
let tokens;
for (let vuelta = 0; ; vuelta++) {
  tokens = await sql(
    `SELECT token, plataforma, app, visto_en FROM dispositivos
      WHERE usuario_id = ? AND activo = 1 ${esperar ? 'AND visto_en >= ?' : ''}`,
    esperar ? [usuario, desde] : [usuario],
  );
  if (tokens.length || !esperar) break;
  if (vuelta > 180) throw new Error('En 3 horas la cuenta no abrió la app en ningún teléfono.');
  if (vuelta % 10 === 0) console.log(`esperando que la cuenta abra la app (${vuelta} min)…`);
  await espera(60_000);
}
if (!tokens.length) throw new Error('La cuenta no tiene ningún teléfono con avisos activos.');

const en = cuenta.idioma === 'en';
const envio = await expo(
  'send',
  tokens.map((t) => ({
    to: t.token,
    title: en ? 'Divoox notification test' : 'Prueba de avisos de Divoox',
    body: en
      ? 'If you can read this, notifications reach your phone.'
      : 'Si lees esto, los avisos llegan a tu celular.',
    sound: 'default',
    priority: 'high',
    channelId: 'pedidos',
    data: { tipo: 'marketing' },
  })),
);
const tickets = envio.datos?.data ?? [];
console.log(
  `enviado a ${tokens.length} ${tokens.length === 1 ? 'teléfono' : 'teléfonos'} (${tokens
    .map((t) => `${t.plataforma}/${t.app ?? '—'}`)
    .join(', ')}); respuesta ${envio.estado}`,
);
for (const t of tickets)
  console.log(t.status === 'ok' ? 'tomado: ok' : `no lo tomó: ${t.details?.error ?? t.message}`);
const ids = tickets.filter((t) => t.status === 'ok' && t.id).map((t) => t.id);
if (!ids.length) process.exit(1);

// El recibo: Expo lo tiene en segundos o minutos. Se pregunta hasta 5 minutos.
for (let i = 0; i < 20; i++) {
  await espera(15_000);
  const r = await expo('getReceipts', { ids });
  const recibos = r.datos?.data ?? {};
  if (Object.keys(recibos).length < ids.length) continue;
  for (const x of Object.values(recibos)) {
    console.log(
      x.status === 'ok'
        ? 'recibo: entregado a Google/Apple'
        : `recibo: falló (${x.details?.error ?? x.message})`,
    );
  }
  process.exit(Object.values(recibos).every((x) => x.status === 'ok') ? 0 : 1);
}
console.log('recibo: Expo todavía no lo tiene a los 5 minutos');
process.exit(1);

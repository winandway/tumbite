#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: archivos fijos de la Mac */
// C-BASE-POR-PAIS (1 ene 2027) — Venezuela. Mientras se muda Carabobo en la vista previa de una rama, mira
// cada dos segundos qué le pasa a alguien de OTRO estado (lee su saldo y escribe su idioma, en la central)
// y a alguien de Carabobo (lo mismo). Al cortarla (Ctrl+C o --segundos) resume los fallos, las demoras y el
// rato que Carabobo estuvo sin poder escribir.
//
// Uso: node scripts/celdas/sonda-mudanza.mjs <rama> [--segundos N]
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { nombreVistaPrevia, urlVistaPrevia } from '../vista-previa/reglas.mjs';

const rama = process.argv[2];
if (!rama) {
  console.error('Uso: node scripts/celdas/sonda-mudanza.mjs <rama> [--segundos N]');
  process.exit(2);
}
const i = process.argv.indexOf('--segundos');
const HASTA = i > 0 ? Date.now() + Number(process.argv[i + 1]) * 1000 : Infinity;
const URL = urlVistaPrevia(nombreVistaPrevia(rama));
if (!/^https:\/\/divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev$/.test(URL))
  throw new Error(`PARADA: ${URL} no es una vista previa`);
const clave = readFileSync(
  join(homedir(), '.config', 'tumbite', 'ensayo-celdas-clave'),
  'utf8',
).trim();

async function pedir(metodo, ruta, token, cuerpo) {
  const desde = Date.now();
  try {
    const r = await fetch(`${URL}${ruta}`, {
      method: metodo,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    return { estado: r.status, ms: Date.now() - desde, d: await r.json().catch(() => ({})) };
  } catch (e) {
    return { estado: 0, ms: Date.now() - desde, d: { error: String(e) } };
  }
}
const entrar = async (correo) => {
  const r = await pedir('POST', '/datos/cuentas/entrar', '', { correo, clave });
  // En pleno corte nadie de ese estado puede entrar: se sigue mirando a los demás.
  if (!r.d.token) console.log(`no entra ${correo}: ${r.estado}`);
  return r.d.token ?? '';
};
const gente = {
  merida: await entrar('zz-ens-mer-k-2@ejemplo.com'),
  carabobo: await entrar('zz-ens-car-k-2@ejemplo.com'),
};
const visto = [];
let sigue = true;
process.on('SIGINT', () => (sigue = false));
process.on('SIGTERM', () => (sigue = false));
while (sigue && Date.now() < HASTA) {
  const hora = new Date().toISOString().slice(11, 19);
  await Promise.all(
    Object.entries(gente)
      .filter(([, token]) => token)
      .flatMap(([quien, token]) =>
        [
          ['lee', 'GET', '/datos/repartidor/saldo-prepago'],
          ['escribe', 'PUT', '/datos/cuentas/idioma', { idioma: 'es' }],
        ].map(async ([que, metodo, ruta, cuerpo]) => {
          const r = await pedir(metodo, ruta, token, cuerpo);
          visto.push({ t: Date.now(), quien, que, estado: r.estado, ms: r.ms });
          if (r.estado !== 200)
            console.log(hora, quien, que, r.estado, r.ms, r.d.codigo ?? r.d.error ?? '');
        }),
      ),
  );
  await new Promise((r) => setTimeout(r, 2_000));
}
for (const quien of Object.keys(gente).filter((q) => Reflect.get(gente, q)))
  for (const que of ['lee', 'escribe']) {
    const suyos = visto.filter((v) => v.quien === quien && v.que === que);
    const ms = suyos.map((v) => v.ms).sort((a, b) => a - b);
    const mal = suyos.filter((v) => v.estado !== 200);
    const rato = mal.length ? Math.round((mal.at(-1).t - mal[0].t) / 1000) : 0;
    console.log(
      `${quien} ${que}: ${suyos.length} intentos, ${mal.length} fallos (${rato} s entre el primero y el último), mediana ${ms[Math.floor(ms.length / 2)]} ms, p95 ${ms[Math.floor(ms.length * 0.95)]} ms, máximo ${ms.at(-1)} ms`,
    );
  }

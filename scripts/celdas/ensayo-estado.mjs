#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: archivos fijos de la Mac */
// C-BASE-POR-PAIS (1 ene 2027) — Venezuela. Lo que ven un cliente, un conductor y el Gerente de Valencia
// antes, durante y después de mudar Carabobo, SOLO en la vista previa de una rama y con las cuentas de
// sembrar-ensayo.mjs. Comprueba en qué base vive la cuenta, que el saldo es el que tiene que ser, que una
// persona se registra y que el Gerente recarga a un conductor desde su panel. La recarga deja su marca:
// en la vuelta siguiente el saldo tiene que traerla.
//
// Uso: node scripts/celdas/ensayo-estado.mjs <rama> <central|estado> [--recargas-antes N]
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  nombreBaseCelda,
  nombreVistaPrevia,
  urlVistaPrevia,
  validarBaseVistaPrevia,
} from '../vista-previa/reglas.mjs';

const [rama, donde] = process.argv.slice(2);
if (!rama || !['central', 'estado'].includes(donde)) {
  console.error(
    'Uso: node scripts/celdas/ensayo-estado.mjs <rama> <central|estado> [--recargas-antes N]',
  );
  process.exit(2);
}
const i = process.argv.indexOf('--recargas-antes');
const ANTES = i > 0 ? Number(process.argv[i + 1]) : 0;
const URL = urlVistaPrevia(nombreVistaPrevia(rama));
if (!/^https:\/\/divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev$/.test(URL))
  throw new Error(`PARADA: ${URL} no es una vista previa`);
const CLAVE = readFileSync(
  join(homedir(), '.config', 'tumbite', 'ensayo-celdas-clave'),
  'utf8',
).trim();
const RECARGA = 500;
const PIN = '4827';
// La semilla: recarga de 20 dólares + n centavos, menos tres comisiones (107, 114 y 121).
const SALDO = (n) => 2000 + n - 342;

let fallos = 0;
const mira = (bien, que, visto) => {
  if (!bien) fallos++;
  console.log(`${bien ? 'bien ' : 'FALLO'} ${que}${bien ? '' : `: ${JSON.stringify(visto)}`}`);
};
async function pedir(metodo, ruta, { token, galleta, cuerpo } = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'x-idioma': 'es',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(galleta ? { cookie: `divoox_agente=${galleta}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  return { estado: r.status, d: await r.json().catch(() => ({})) };
}
const entrar = async (correo) => {
  const r = await pedir('POST', '/datos/cuentas/entrar', { cuerpo: { correo, clave: CLAVE } });
  mira(r.estado === 200, `entra ${correo.split('@')[0]}`, r);
  return r.d.token ?? '';
};
const enSuBase = (token) => token.startsWith('vecar.') === (donde === 'estado');

const cliente = await entrar('zz-ens-car-c-1@ejemplo.com');
mira(enSuBase(cliente), `el cliente de Valencia vive en: ${donde}`, cliente.slice(0, 7));
const conductor = await entrar('zz-ens-car-k-1@ejemplo.com');
mira(enSuBase(conductor), `el conductor de Valencia vive en: ${donde}`, conductor.slice(0, 7));
const saldo = async (token) => (await pedir('GET', '/datos/repartidor/saldo-prepago', { token })).d;
const visto = await saldo(conductor);
const total = (s) => s.disponible;
mira(
  total(visto) === SALDO(1) + ANTES * RECARGA,
  `saldo del conductor con ${ANTES} recargas del Gerente`,
  visto,
);

const merida = await entrar('zz-ens-mer-k-1@ejemplo.com');
mira(!merida.includes('.'), 'Mérida sigue en la central', merida.slice(0, 7));
mira(total(await saldo(merida)) === SALDO(1), 'el saldo de Mérida no cambió', await saldo(merida));

const correo = `zz-ens-nueva-${randomBytes(4).toString('hex')}@ejemplo.com`;
const alta = await pedir('POST', '/datos/cuentas/registro', {
  cuerpo: {
    correo,
    clave: CLAVE,
    nombre: 'Persona Nueva Ensayo',
    rol: 'cliente',
    lugar: {
      pais: 'VE',
      estado: 'G',
      ciudad: 'Valencia',
      lugarId: 'gn:3625549',
      lat: 10.162,
      lng: -68.0077,
    },
    aceptaTerminos: true,
  },
});
mira(
  alta.estado === 201 && enSuBase(alta.d.token ?? ''),
  'una persona nueva de Valencia se registra en su base',
  alta,
);

const galleta = createHash('sha256').update(`gerente:car:${CLAVE}`).digest('hex');
const gerente = (m, r, cuerpo) => pedir(m, `/datos/agent/${r}`, { galleta, cuerpo });
for (const r of ['me', 'team', 'wallet', 'history', 'recharges', 'zone-tasks', 'cases']) {
  const v = await gerente('GET', r);
  mira(v.estado === 200, `panel del Gerente: ${r}`, v);
}
const pin = await gerente('POST', 'pin', { pin: PIN, actual: PIN });
mira(pin.estado === 200, 'el Gerente pone su PIN', pin);
const hallado = await gerente('POST', 'drivers/find', { telefono: '04140000001' });
mira(hallado.d.conductor?.id === 'zz-ens-car-k-1', 'el Gerente encuentra a su conductor', hallado);
const venta = await gerente('POST', 'sales', {
  conductorId: 'zz-ens-car-k-1',
  monto: RECARGA,
  idem: `ensayo-${randomBytes(6).toString('hex')}`,
  pin: PIN,
});
mira(venta.estado === 201, 'el Gerente recarga a su conductor', venta);
mira(
  total(await saldo(conductor)) === SALDO(1) + (ANTES + 1) * RECARGA,
  'la recarga llegó al conductor',
  await saldo(conductor),
);

// C-CORREO-ENCUENTRA-SU-ESTADO: escriben a soporte una clienta de Valencia y una de Mérida (sin mudar). Se
// mira en qué base quedó cada correo. La llave es la de ESTA vista previa, derivada de su reloj.
const nombre = nombreVistaPrevia(rama);
const baseDe = (celda) => (celda ? nombreBaseCelda(nombre, celda) : nombre);
const { RELOJ } = JSON.parse(
  readFileSync(join(homedir(), '.config', 'tumbite', `vista-celdas-${nombre}.json`), 'utf8'),
);
const llave = createHash('sha256').update(`camila-correo:${RELOJ}`).digest('hex');
const quedoEn = (celda, id) => {
  const base = baseDe(celda);
  if (!base.startsWith('divoox-preview-')) throw new Error(`PARADA: ${base}`);
  validarBaseVistaPrevia({ nombre: base });
  const consulta = `SELECT COUNT(*) AS n FROM camila_correos c JOIN camila_personas p ON p.id = c.persona_id WHERE c.message_id = '${id}' AND p.usuario_id LIKE 'zz-ens-%'`;
  const salida = execFileSync(
    'npx',
    ['wrangler', 'd1', 'execute', base, '--remote', '--json', '--command', consulta],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  );
  return JSON.parse(salida)[0].results[0].n;
};
for (const [quien, suya] of [
  ['car', donde === 'estado' ? 'VE-CAR' : null],
  ['mer', null],
]) {
  const id = `<ensayo-${randomBytes(6).toString('hex')}@ejemplo.com>`;
  const r = await fetch(`${URL}/datos/gerente/camila/correo`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${llave}` },
    body: JSON.stringify({
      de: `zz-ens-${quien}-c-${2 + Math.floor(Math.random() * 900)}@ejemplo.com`,
      asunto: 'Una pregunta',
      texto: '¿Cómo recargo mi saldo?',
      messageId: id,
      autenticado: true,
    }),
  });
  const visto = { estado: r.status, d: await r.json().catch(() => ({})) };
  const quedo = { central: quedoEn(null, id), estado: quedoEn('VE-CAR', id) };
  mira(
    r.status === 200 && quedo.central === (suya ? 0 : 1) && quedo.estado === (suya ? 1 : 0),
    `el correo de soporte de «${quien}» se atiende en ${suya ? 'su estado' : 'la central'} y la reconoce`,
    { ...visto, ...quedo },
  );
}

console.log(fallos ? `${fallos} fallos` : 'todo bien');
process.exit(fallos ? 1 : 0);

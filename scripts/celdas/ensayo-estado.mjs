#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: archivos fijos de la Mac */
// C-BASE-POR-PAIS (1 ene 2027) — Venezuela. Lo que ven un cliente, un conductor y el Gerente de Valencia
// antes, durante y después de mudar Carabobo, SOLO en la vista previa de una rama y con las cuentas de
// sembrar-ensayo.mjs. Comprueba en qué base vive la cuenta, que el saldo es el que tiene que ser, que una
// persona se registra y que el Gerente recarga a un conductor desde su panel. La recarga deja su marca:
// en la vuelta siguiente el saldo tiene que traerla.
//
// Uso: node scripts/celdas/ensayo-estado.mjs <rama> <central|estado> [--recargas-antes N]
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { nombreVistaPrevia, urlVistaPrevia } from '../vista-previa/reglas.mjs';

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
const enSuBase = (token) => token.startsWith('ve-car.') === (donde === 'estado');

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
mira(!merida.startsWith('ve-'), 'Mérida sigue en la central', merida.slice(0, 7));
mira(total(await saldo(merida)) === SALDO(1), 'el saldo de Mérida no cambió', await saldo(merida));

const correo = `zz-ens-nueva-${randomBytes(4).toString('hex')}@ejemplo.com`;
const alta = await pedir('POST', '/datos/cuentas/registro', {
  cuerpo: {
    correo,
    clave: CLAVE,
    nombre: 'Persona Nueva Ensayo',
    rol: 'cliente',
    lugar: { pais: 'VE', estado: 'G', ciudad: 'Valencia' },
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

console.log(fallos ? `${fallos} fallos` : 'todo bien');
process.exit(fallos ? 1 : 0);

// C-AGENTE-SOLO-CELULAR (30 nov 2026, orden de Richard por Gerencia): la bienvenida por WhatsApp a los
// dos Gerentes de Zona de El Vigía que se nombraron directo en la base (Rubén Mendoza y Elensi
// Llerena). Espera a que Meta apruebe la plantilla «divoox_agente_bienvenida» (es) y les manda UNA vez
// a cada uno el mismo texto que sale al nombrar desde el panel. Nunca imprime teléfonos ni el token.
// Uso: node scripts/whatsapp/bienvenida-gerentes-el-vigia.mjs   (desde la raíz del repositorio)
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  AVISO,
  envioAvisoEnMeta,
  plantillaAviso,
} from '../../apps/servidor/src/whatsappPlantillasAvisos.ts';
import { credenciales, errorEnPalabras, meta } from './meta-comun.mjs';

const GERENTES = [
  { usuario: 'a0a8ed00-a8fb-4a44-bc01-5d8126e6ff7b', nombre: 'Ruben' },
  { usuario: 'c8a140a5-0ea6-4c6f-bb6a-cbb15ae0783a', nombre: 'Elensi' },
];
const CIUDAD = 'El Vigía';
// La marca de «ya se mandó» es una ruta fija de esta computadora (no viene de afuera).
/* eslint-disable security/detect-non-literal-fs-filename */
const HECHO = join(homedir(), '.config', 'tumbite', 'bienvenida-gerentes-el-vigia.hecho');
if (existsSync(HECHO)) {
  console.log('Ya se mandó antes: no se repite.');
  process.exit(0);
}
const { token, waba } = credenciales();
const def = plantillaAviso(AVISO.agenteBienvenida, 'es');

async function aprobada() {
  const r = await meta(`${waba}/message_templates?fields=name,language,status&limit=200`, {
    token,
  });
  if (!r.ok) return false;
  return (r.datos?.data ?? []).some(
    (t) => t.name === def.nombre && t.language === def.idioma && t.status === 'APPROVED',
  );
}

for (let i = 0; !(await aprobada()); i++) {
  if (i >= 288) {
    console.log('Meta no la aprobó en 24 horas: no se mandó nada.');
    process.exit(1);
  }
  await new Promise((r) => setTimeout(r, 5 * 60_000));
}

const numeros = await meta(`${waba}/phone_numbers?fields=id`, { token });
const telefonoId = numeros.datos?.data?.[0]?.id;
if (!numeros.ok || !telefonoId) {
  console.error(errorEnPalabras(numeros));
  process.exit(1);
}
// Los celulares salen de producción (la llave de consultas del llavero); nunca se imprimen.
const llave = execFileSync(
  'security',
  ['find-generic-password', '-s', 'yadominios-llave-ia-tumbite', '-w'],
  {
    encoding: 'utf8',
  },
).trim();
const consulta = await fetch('https://yapanel.yadominios.com/api/sitio/v1/consultar_base', {
  method: 'POST',
  headers: { authorization: `Bearer ${llave}`, 'content-type': 'application/json' },
  body: JSON.stringify({
    sql: 'SELECT id, telefono_canonico AS t FROM usuarios WHERE id IN (?, ?)',
    params: GERENTES.map((g) => g.usuario),
  }),
}).then((r) => r.json());
const filas = consulta.resultado?.results ?? consulta.resultado ?? [];
let enviados = 0;
for (const g of GERENTES) {
  const t = filas.find((f) => f.id === g.usuario)?.t;
  if (!t) {
    console.log(`${g.nombre}: sin celular en su cuenta, no se mandó.`);
    continue;
  }
  const r = await meta(`${telefonoId}/messages`, {
    token,
    metodo: 'POST',
    cuerpo: envioAvisoEnMeta(def, `+${t}`, [g.nombre, CIUDAD]),
  });
  console.log(`${g.nombre}: ${r.ok ? 'bienvenida enviada' : errorEnPalabras(r)}`);
  if (r.ok) enviados++;
}
if (enviados === GERENTES.length) writeFileSync(HECHO, new Date().toISOString());

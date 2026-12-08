// C-CAMIONETA (6 dic 2026, orden de Richard por Gerencia) — todos los países.
// Los conductores con camioneta quedaron registrados como «auto» porque la opción no existía. Este
// guion busca los carros vivos que siguen en «auto», reconoce por marca y modelo las camionetas,
// pick-ups y vans (lista única en packages/compartido/src/carrocerias.ts), MUESTRA el plan y solo con
// --aplicar pone la carrocería y las plazas de fábrica (la Explorer, 7). El estado, la aprobación y
// los papeles no se tocan; cada cambio queda en la auditoría con el actor. Se puede repetir: lo ya
// reclasificado no vuelve a salir.
//
// Uso:
//   node scripts/produccion/reclasificar-camionetas.mjs                 (producción, solo mira)
//   node scripts/produccion/reclasificar-camionetas.mjs --pruebas       (sitio de pruebas)
//   node scripts/produccion/reclasificar-camionetas.mjs --aplicar [--actor correo@equipo]
// El actor por defecto es la cuenta del superadmin; tiene que existir en esa base.
import { execFileSync } from 'node:child_process';
import {
  CONSULTA_CANDIDATOS,
  planReclasificar,
  sentenciasDe,
} from './reclasificarCamionetas.lib.mjs';

const PRUEBAS = process.argv.includes('--pruebas');
const APLICAR = process.argv.includes('--aplicar');
const iActor = process.argv.indexOf('--actor');
const ACTOR = iActor > 0 ? process.argv[iActor + 1] : 'tumbite.com@gmail.com';

const LLAVE = execFileSync(
  'security',
  ['find-generic-password', '-s', `yadominios-llave-ia-tumbite${PRUEBAS ? '-pruebas' : ''}`, '-w'],
  { encoding: 'utf8' },
).trim();

async function sql(q, params = []) {
  const r = await fetch('https://yapanel.yadominios.com/api/sitio/v1/consultar_base', {
    method: 'POST',
    headers: { authorization: `Bearer ${LLAVE}`, 'content-type': 'application/json' },
    body: JSON.stringify({ sql: q, params }),
  });
  const d = await r.json();
  if (!d.ok) throw new Error(`base: ${d.mensaje ?? d.error ?? r.status} — ${q.slice(0, 80)}`);
  return d.resultado?.results ?? [];
}

const plan = planReclasificar(await sql(CONSULTA_CANDIDATOS));
console.log(
  `Base: ${PRUEBAS ? 'pruebas' : 'PRODUCCIÓN'} · ${plan.length} vehículo(s) para reclasificar`,
);
for (const c of plan)
  console.log(
    `- ${c.id} · ${c.vehiculo}${c.anio ? ` ${c.anio}` : ''} · ${c.zona ?? 'sin zona'} · ${c.estado} · ` +
      `${c.antes.carroceria}/${c.antes.plazas ?? '-'} plazas → ${c.despues.carroceria}/${c.despues.plazas ?? '-'} plazas`,
  );

if (!APLICAR) {
  console.log('Solo se mostró el plan. Para aplicarlo: --aplicar');
  process.exit(0);
}
if (!plan.length) process.exit(0);
const [actor] = await sql('SELECT id FROM usuarios WHERE lower(correo) = lower(?)', [ACTOR]);
if (!actor) throw new Error(`No existe la cuenta del actor (${ACTOR}) en esa base.`);
for (const c of plan) for (const s of sentenciasDe(c, actor.id)) await sql(s.sql, s.params);
const quedan = planReclasificar(await sql(CONSULTA_CANDIDATOS));
console.log(`Aplicado. Quedan por reclasificar: ${quedan.length}`);

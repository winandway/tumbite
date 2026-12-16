#!/usr/bin/env node
/* eslint-disable security/detect-object-injection -- guion local: los sitios son una lista fija */
// C-TERRITORIOS-VE (16 dic 2026, plan territorial V4.1) — Venezuela. Normaliza el catálogo de zonas:
// cada zona venezolana queda con su estado en `zonas.region` escrito con la letra OFICIAL (ISO 3166-2:VE).
// De ahí sale la base de cada cuenta. Nunca se adivina: el estado sale del `region` que ya tiene
// (código largo «CAR» → «G») o del estado que trae el id de la zona («VE-BOL-UPATA» → «F»). Una zona
// sin ninguna de las dos queda en la lista «sin resolver» para que la resuelva una persona.
//
// Uso (desde la raíz del repo):
//   node scripts/celdas/normalizar-catalogo.mjs <pruebas|produccion>            solo mira y propone
//   node scripts/celdas/normalizar-catalogo.mjs <pruebas|produccion> --aplicar  escribe lo propuesto
// En producción, --aplicar exige el «sí» de Gerencia (dato real). Cada UPDATE solo cambia la fila si
// su `region` sigue igual a lo leído; si alguien la cambió entretanto, no se toca.
import { execFileSync } from 'node:child_process';

import { TERRITORIOS_VE, territorioDeRegion } from '../../apps/servidor/src/territorios.ts';

const SITIOS = {
  pruebas: { nombre: 'tumbite-pruebas', llavero: 'yadominios-llave-ia-tumbite-pruebas' },
  produccion: { nombre: 'tumbite', llavero: 'yadominios-llave-ia-tumbite' },
};
const API = 'https://yapanel.yadominios.com/api/sitio/v1';

/** La letra oficial que le toca a una zona, y de dónde salió. Sin evidencia: null. */
export function estadoDeZona(zona) {
  const id = String(zona.id ?? '').toUpperCase();
  if (!id.startsWith('VE-')) return null;
  const porRegion = territorioDeRegion(zona.region);
  if (porRegion) return { iso: porRegion.iso, fuente: 'region' };
  const delId = /^VE-([A-Z]{3})-/.exec(id)?.[1];
  const porId = delId ? TERRITORIOS_VE.find((t) => t.celda === `VE-${delId}`) : undefined;
  return porId ? { iso: porId.iso, fuente: 'id' } : null;
}

/** Lo que hay que cambiar en el catálogo, y lo que no se puede resolver sin una persona. */
export function planCatalogo(zonas) {
  const cambios = [];
  const sinResolver = [];
  for (const z of zonas) {
    if (!String(z.id).toUpperCase().startsWith('VE-')) continue;
    const e = estadoDeZona(z);
    if (!e) {
      if (Number(z.activa) === 1) sinResolver.push(z);
      continue;
    }
    if ((z.region ?? '') !== e.iso)
      cambios.push({
        id: z.id,
        nombre: z.nombre,
        antes: z.region ?? '',
        despues: e.iso,
        fuente: e.fuente,
      });
  }
  return { cambios, sinResolver };
}

async function main() {
  const [quien, opcion] = process.argv.slice(2);
  const sitio = SITIOS[quien];
  if (!sitio || (opcion && opcion !== '--aplicar')) {
    console.error(
      'Uso: node scripts/celdas/normalizar-catalogo.mjs <pruebas|produccion> [--aplicar]',
    );
    process.exit(2);
  }
  const llave = execFileSync(
    'security',
    ['find-generic-password', '-a', 'tumbite', '-s', sitio.llavero, '-w'],
    {
      encoding: 'utf8',
    },
  ).trim();
  const api = async (herramienta, cuerpo = {}) => {
    const r = await fetch(`${API}/${herramienta}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${llave}`, 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
    const d = await r.json();
    if (!d.ok) throw new Error(`${herramienta}: ${JSON.stringify(d.error ?? d)}`);
    return d.resultado;
  };
  const estado = await api('estado_del_sitio');
  if (estado?.nombre !== sitio.nombre) throw new Error(`La llave no es del sitio ${sitio.nombre}.`);

  const { results } = await api('consultar_base', {
    sql: "SELECT id, nombre, region, activa FROM zonas WHERE id LIKE 'VE-%' ORDER BY id",
    params: [],
  });
  const { cambios, sinResolver } = planCatalogo(results);
  console.log(
    `${sitio.nombre}: ${results.length} zonas de Venezuela, ${cambios.length} por normalizar.`,
  );
  for (const c of cambios)
    console.log(`  ${c.id} (${c.nombre}): «${c.antes}» → «${c.despues}» (por ${c.fuente})`);
  if (sinResolver.length) {
    console.log(
      `Sin resolver (las resuelve una persona, nunca se adivinan): ${sinResolver.length}`,
    );
    for (const z of sinResolver) console.log(`  ${z.id} (${z.nombre})`);
  }
  if (opcion !== '--aplicar' || !cambios.length) return;
  let hechos = 0;
  for (const c of cambios) {
    const r = await api('consultar_base', {
      sql: "UPDATE zonas SET region = ? WHERE id = ? AND coalesce(region, '') = ?",
      params: [c.despues, c.id, c.antes],
    });
    hechos += Number(r?.rowsWritten ?? r?.meta?.changes ?? 0) > 0 ? 1 : 0;
  }
  console.log(`Aplicado: ${hechos} de ${cambios.length}.`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();

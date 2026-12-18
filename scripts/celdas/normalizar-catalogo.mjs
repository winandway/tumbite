#!/usr/bin/env node
/* eslint-disable security/detect-object-injection -- guion local: los sitios son una lista fija */
// C-TERRITORIOS-VE (16 dic 2026, plan territorial V4.1) — Venezuela. Normaliza el catálogo de zonas:
// cada zona venezolana queda con su estado en `zonas.region` escrito con la letra OFICIAL (ISO 3166-2:VE).
// De ahí sale la base de cada cuenta. Nunca se adivina: el estado sale del `region` que ya tiene
// (código largo «CAR» → «G») o del estado que trae el id de la zona («VE-BOL-UPATA» → «F»). Una zona
// sin ninguna de las dos queda en la lista «sin resolver» para que la resuelva una persona.
//
// Uso (desde la raíz del repo), SOLO LECTURA:
//   node scripts/celdas/normalizar-catalogo.mjs <pruebas|produccion>
// La escritura NUNCA va por SQL suelto (orden de Gerencia, 16 dic): va por la ruta de administración
// de zonas (`/datos/admin/zonas/estados-oficiales`, botón en el panel de Zonas), que guarda la foto de
// antes en la auditoría y solo cambia la fila si su `region` sigue igual a lo leído.
import { execFileSync } from 'node:child_process';

import { planEstadosOficiales } from '../../packages/compartido/src/pais/territoriosVE.ts';

const SITIOS = {
  pruebas: { nombre: 'tumbite-pruebas', llavero: 'yadominios-llave-ia-tumbite-pruebas' },
  produccion: { nombre: 'tumbite', llavero: 'yadominios-llave-ia-tumbite' },
};
const API = 'https://yapanel.yadominios.com/api/sitio/v1';

/** El plan es la misma pieza que usa el servidor (C-TERRITORIOS-VE). */
export const planCatalogo = planEstadosOficiales;

async function main() {
  const [quien, opcion] = process.argv.slice(2);
  const sitio = SITIOS[quien];
  if (!sitio || opcion) {
    console.error('Uso: node scripts/celdas/normalizar-catalogo.mjs <pruebas|produccion>');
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
  if (cambios.length)
    console.log(
      'Para escribirlo: panel → Zonas → «Estado oficial de las zonas» (ruta /datos/admin/zonas/estados-oficiales), con el «sí» de Gerencia en producción.',
    );
}

if (import.meta.url === `file://${process.argv[1]}`) await main();

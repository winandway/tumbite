#!/usr/bin/env node
// C-ALARMA-APPS-SIN-SUBIR (1 dic 2026, regla de Richard: «todo lo que se haga se manda a revisión de
// inmediato»). Suena en rojo si main tiene cambios en una app (Driver, Divoox o Merchant) que no están
// en la última versión mandada a Google Play y que ya tienen más de UN día. Publicar solo la web no
// cierra un trabajo de app. La corre el trabajo diario `.github/workflows/alarma-tiendas.yml`, que abre
// o pone al día el aviso «Apps sin subir a la tienda» en GitHub para Gerencia; también se corre a mano.
// Uso: node scripts/tiendas/alarma-apps-sin-subir.mjs   (sale con 1 si hay alguna app atrasada)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Lo que cambia lo que lleva cada app adentro: su carpeta y las piezas compartidas. */
export const CARPETAS_APP = {
  repartidor: ['apps/repartidor/', 'packages/movil/', 'packages/compartido/'],
  cliente: ['apps/cliente/', 'packages/movil/', 'packages/compartido/'],
  restaurante: ['apps/restaurante/', 'packages/movil/', 'packages/compartido/'],
};
export const NOMBRE_APP = {
  repartidor: 'Divoox Driver',
  cliente: 'Divoox',
  restaurante: 'Divoox Merchant',
};
/** Margen para compilar, auditar y subir: lo que tiene más de esto ya debía estar en revisión. */
export const MARGEN_HORAS = 24;

/**
 * `cambios`: por app, los commits de main posteriores a su versión subida que tocan sus carpetas, con
 * su fecha. Devuelve las apps atrasadas: con al menos un cambio de más de MARGEN_HORAS.
 */
export function appsAtrasadas(cambios, ahora = new Date()) {
  const limite = ahora.getTime() - MARGEN_HORAS * 3600_000;
  return Object.entries(cambios)
    .map(([app, lista]) => {
      const viejos = lista.filter((c) => new Date(c.fecha).getTime() <= limite);
      return {
        app,
        nombre: new Map(Object.entries(NOMBRE_APP)).get(app) ?? app,
        pendientes: lista.length,
        masViejo: viejos.at(-1),
      };
    })
    .filter((a) => a.masViejo);
}

export function mensaje(atrasadas) {
  if (!atrasadas.length)
    return 'Las tres apps tienen en la tienda todo lo de main (o lo nuevo tiene menos de un día).';
  return atrasadas
    .map(
      (a) =>
        `🔴 ${a.nombre}: ${a.pendientes} cambio(s) de main sin mandar a revisión de Google Play; el más viejo es de ${a.masViejo.fecha.slice(0, 10)} (${a.masViejo.commit.slice(0, 10)} ${a.masViejo.titulo}). Compilar, pasar por el auditor y subir hoy.`,
    )
    .join('\n');
}

const REGISTRO = join(import.meta.dirname, 'versiones-subidas.json');
const APP_DE_PAQUETE = {
  'com.windoce.tumbite.driver': 'repartidor',
  'com.windoce.tumbite': 'cliente',
  'com.windoce.tumbite.restaurants': 'restaurante',
};

/**
 * La subida a Google Play anota la versión mandada a revisión y el commit de main con que se compiló
 * (COMMIT=<sha> si la compilación salió de otro commit; si no, el de esta carpeta). El que sube hace
 * commit de versiones-subidas.json en el mismo trabajo.
 */
export function anotarVersionSubida(paquete, version, commit = process.env.COMMIT) {
  const app = new Map(Object.entries(APP_DE_PAQUETE)).get(paquete);
  if (!app) return;
  const sha = commit || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const registro = JSON.parse(readFileSync(REGISTRO, 'utf8'));
  const nuevo = {
    ...registro,
    [app]: { paquete, version, commit: sha, fecha: new Date().toISOString() },
  };
  writeFileSync(REGISTRO, `${JSON.stringify(nuevo, null, 2)}\n`);
  console.log(
    `anotado en scripts/tiendas/versiones-subidas.json: ${app} ${version} (${sha.slice(0, 10)}); haz commit de ese archivo`,
  );
}

function cambiosDesde(commit, carpetas) {
  const salida = execFileSync(
    'git',
    ['log', '--format=%H%x09%cI%x09%s', `${commit}..HEAD`, '--', ...carpetas],
    { encoding: 'utf8' },
  );
  return salida
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [h, fecha, ...titulo] = l.split('\t');
      return { commit: h, fecha, titulo: titulo.join('\t') };
    });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const registro = JSON.parse(readFileSync(REGISTRO, 'utf8'));
  const subidas = new Map(Object.entries(registro));
  const cambios = Object.fromEntries(
    Object.entries(CARPETAS_APP).map(([app, carpetas]) => [
      app,
      cambiosDesde(subidas.get(app).commit, carpetas),
    ]),
  );
  const atrasadas = appsAtrasadas(cambios);
  console.log(mensaje(atrasadas));
  if (atrasadas.length) process.exit(1);
}

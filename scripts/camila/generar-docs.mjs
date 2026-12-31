// C-CAMILA-CONOCIMIENTO (18 nov 2026, Richard): Camila sabe TODO lo que dicen las guías públicas de
// Docs del cliente y del conductor, en los dos idiomas. Este guion lee las guías del sitio
// (apps/panel/src/sitio/docs/guias.ts) y escribe apps/servidor/src/camila/docsPublicos.ts, que es lo
// que el servidor consulta. Solo guías PÚBLICAS: nada de la ayuda interna.
// C-CASOS-SOPORTE-LECTURAS (31 dic 2026): además escribe casosSoporte/guiasGerencia.ts, el manual del
// Gerente de Zona (sección «business»). Va aparte: a un cliente o a un conductor no le toca.
// Uso: node scripts/camila/generar-docs.mjs          (escribe el archivo)
//      node scripts/camila/generar-docs.mjs --check  (falla si el archivo quedó viejo)
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(import.meta.dirname, '..', '..');
const destino = join(raiz, 'apps', 'servidor', 'src', 'camila', 'docsPublicos.ts');
const destinoGerencia = join(raiz, 'apps/servidor/src/casosSoporte/guiasGerencia.ts');
const DEL_GERENTE = (s, g) => s.id === 'business' && g.id.startsWith('zone-manager-');
// Las secciones que le sirven a un cliente o a un conductor.
const SECCIONES = ['ordering', 'drivers', 'trust', 'account'];

// C-DOCS-VIDEO: las guías que tienen video (Camila lo comparte debajo del enlace de la guía).
const rv = await build({
  entryPoints: [join(raiz, 'apps', 'panel', 'src', 'sitio', 'docs', 'videos.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  logLevel: 'silent',
});
const { VIDEOS } = await import(
  `data:text/javascript;base64,${Buffer.from(rv.outputFiles[0].text).toString('base64')}`
);
// Por idioma: un video solo en español no se ofrece en inglés.
const conVideo = new Set(
  VIDEOS.flatMap((v) => [`es:${v.guia}`, ...(v.en ? [`en:${v.guia}`] : [])]),
);

const r = await build({
  entryPoints: [join(raiz, 'apps', 'panel', 'src', 'sitio', 'docs', 'guias.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  logLevel: 'silent',
});
const { DOCS } = await import(
  `data:text/javascript;base64,${Buffer.from(r.outputFiles[0].text).toString('base64')}`
);

const corto = (t, max) => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t);
const guias = [];
const gerencia = [];
const enCorto = (idioma, s, g, largo) => ({
  idioma,
  ruta: `${s.id}/${g.id}`,
  titulo: g.titulo,
  resumen: g.resumen,
  preguntas: g.preguntas ?? [],
  pasos: (g.pasos ?? []).map((p) => corto(p, 320)),
  // Lo que explica la guía, para buscar por palabras (no se muestra entero).
  cuerpo: corto((g.explicacion ?? []).join(' '), largo),
  ...(conVideo.has(`${idioma}:${s.id}/${g.id}`) ? { video: true } : {}),
});
for (const idioma of ['es', 'en'])
  for (const s of idioma === 'en' ? DOCS.en : DOCS.es)
    for (const g of s.guias) {
      if (SECCIONES.includes(s.id)) guias.push(enCorto(idioma, s, g, 1600));
      else if (DEL_GERENTE(s, g)) gerencia.push(enCorto(idioma, s, g, 6000));
    }
const salida = `// GENERADO por scripts/camila/generar-docs.mjs a partir de las guías públicas de Docs. No editar a mano.
export type GuiaPublica = {
  idioma: 'es' | 'en';
  ruta: string;
  titulo: string;
  resumen: string;
  preguntas: string[];
  pasos: string[];
  cuerpo: string;
  /** C-DOCS-VIDEO: la guía tiene video (va arriba de la guía, con el ancla #video). */
  video?: true;
};
export const DOCS_PUBLICOS: readonly GuiaPublica[] = ${JSON.stringify(guias, null, 1)};
`;
const salidaGerencia = `// GENERADO por scripts/camila/generar-docs.mjs a partir del manual del Gerente de Zona en Docs. No editar a mano.
import type { GuiaPublica } from '../camila/docsPublicos';
export const GUIAS_GERENCIA: readonly GuiaPublica[] = ${JSON.stringify(gerencia, null, 1)};
`;
const archivos = [
  [destino, salida],
  [destinoGerencia, salidaGerencia],
];
if (process.argv.includes('--check')) {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- las dos rutas son fijas, de arriba
  if (archivos.some(([a, t]) => readFileSync(a, 'utf8') !== t)) {
    console.error('camila: las guías están viejas. Corre: node scripts/camila/generar-docs.mjs');
    process.exit(1);
  }
  console.log(`camila: ${guias.length} guías al día`);
} else {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- las dos rutas son fijas, de arriba
  for (const [a, t] of archivos) writeFileSync(a, t);
  console.log(`camila: ${guias.length} guías escritas y ${gerencia.length} del Gerente`);
}

/**
 * C-TROZOS-UNA-VEZ (12 dic 2026, dieta del paquete, orden de Gerencia) — todos los países.
 * El pie y la barra de Docs viajan UNA vez en el paquete («_paginas/_trozos/<nombre>.html», lo arma
 * scripts/trozos-una-vez.mjs) y cada página lleva una marca en su lugar. Aquí, al entregar la página,
 * cada marca se cambia por su bloque con la guía activa y las secciones abiertas en su sitio: la
 * persona y Google reciben los mismos bytes que antes de la dieta.
 * El nombre del trozo lleva su huella, así que lo guardado en memoria nunca queda viejo.
 */
const MARCA = /<!--divoox-trozo:([a-z]+-[0-9a-f]{12})([@\d:ao]*)-->/g;
const ACTIVO = ' class="activo"';
const ABIERTO = ' open';
export const RUTA_TROZOS = '/_trozos/';

const guardados = new Map<string, string>();

export const tieneTrozos = (html: string) => html.includes('<!--divoox-trozo:');

/**
 * Cambia cada marca por su bloque. `traer` da el bloque por su nombre (o null si no está): sin
 * bloque, la página no se entrega a medias y se lanza un error.
 */
export async function armarTrozos(
  html: string,
  traer: (nombre: string) => Promise<string | null>,
): Promise<string> {
  const nombres = [...new Set([...html.matchAll(MARCA)].map((m) => m[1]!))];
  await Promise.all(
    nombres
      .filter((n) => !guardados.has(n))
      .map(async (n) => {
        const bloque = await traer(n);
        if (bloque === null) throw new Error(`falta el trozo ${n} de la página`);
        guardados.set(n, bloque);
      }),
  );
  return html.replace(MARCA, (_, nombre: string, resto: string) => {
    const base = guardados.get(nombre)!;
    let salida = '';
    let k = 0;
    for (const m of resto.matchAll(/@(\d+):([ao])/g)) {
      const pos = Number(m[1]);
      salida += base.slice(k, pos) + (m[2] === 'a' ? ACTIVO : ABIERTO);
      k = pos;
    }
    return salida + base.slice(k);
  });
}

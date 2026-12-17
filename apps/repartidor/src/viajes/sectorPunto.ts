/**
 * C-SECTOR-EN-OFERTA (16 dic 2026, Richard por Gerencia) — todos los países. La ciudad y el sector de
 * cada punto del viaje, como los manda el servidor (sacados del punto del mapa, no de lo que escribió
 * el cliente): «Recoger: San Félix · El Tubo» va en grande y la calle debajo, más pequeña. Sin sector
 * (servidor viejo o punto sin datos) la ruta se ve como antes.
 */
export type SectorDelPunto = { ciudad: string | null; sector: string | null } | null | undefined;

/** «San Félix · El Tubo», «Novi» o null. */
export function zonaDelPunto(s: SectorDelPunto): string | null {
  const partes = [s?.ciudad, s?.sector]
    .map((x) => (x ?? '').trim())
    .filter((x, i, todas) => x && todas.indexOf(x) === i);
  return partes.length ? partes.join(' · ') : null;
}

/** «Recoger: San Félix · El Tubo» o null (sin sector). */
export function rotuloDelPunto(etiqueta: string, s: SectorDelPunto): string | null {
  const zona = zonaDelPunto(s);
  return zona ? `${etiqueta}: ${zona}` : null;
}

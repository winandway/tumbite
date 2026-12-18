/**
 * C-PLACA-CRUZADA (5 dic 2026, Richard: «el título de la moto debe ver la placa y coincidir con la
 * foto de la placa»). Cruza la placa leída en la foto de la placa y en el registro con la que escribió
 * el conductor (y, si no escribió ninguna, con la otra lectura). Vale para moto y para carro.
 *
 * C-LECTOR-PAPELES (17 dic 2026, Richard por Gerencia, caso de VE-PUE-000257): una lectura que se
 * equivoca en uno o dos caracteres («AA483H» por «AA4X83W», «AA4X93W» por «AA4X83W») ya no se pinta
 * como «no coincide»: queda «dudosa» y la mira una persona. «distinta» es solo otra placa de verdad
 * (con su formato y tres o más caracteres distintos). Nada de esto aprueba: el robot sigue aprobando
 * solo lo «igual».
 */
export type EstadoCruce = 'igual' | 'dudosa' | 'distinta' | 'unica';
export type CrucePlaca = { estado: EstadoCruce; placa: string; contra: string };

/** Mayúsculas y solo letras y números: «ah4-jq2t» y «AH4 JQ2T» son la misma placa. */
export const normalizarPlaca = (p: string | null | undefined): string =>
  (p ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * C-LECTOR-PAPELES: los formatos de placa de Venezuela (los que de verdad tienen los vehículos
 * aprobados en producción, medido el 17 dic 2026). Moto: AB1C23D. Carro: AB123CD y la vieja ABC12D.
 * Carga: A12BC3D.
 */
export const FORMATOS_PLACA_VE: readonly RegExp[] = [
  /^[A-Z]{2}\d[A-Z]\d{2}[A-Z]$/,
  /^[A-Z]{2}\d{3}[A-Z]{2}$/,
  /^[A-Z]{3}\d{2}[A-Z]$/,
  /^[A-Z]\d{2}[A-Z]{2}\d[A-Z]$/,
];

/** ¿La placa tiene un formato de su país? Sin formatos conocidos para el país, cualquiera vale. */
export function placaConFormato(placa: string | null | undefined, pais = 'VE'): boolean {
  const p = normalizarPlaca(placa);
  if (!p) return false;
  if (pais.toUpperCase() !== 'VE') return true;
  return FORMATOS_PLACA_VE.some((f) => f.test(p));
}

/** Cuántos caracteres hay que cambiar, quitar o poner para pasar de una placa a la otra. */
export function distanciaPlaca(a: string, b: string): number {
  const x = normalizarPlaca(a);
  const y = normalizarPlaca(b);
  let previa = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const fila = [i];
    for (let j = 1; j <= y.length; j++)
      fila.push(
        Math.min(
          (previa.at(j) ?? 0) + 1,
          (fila.at(j - 1) ?? 0) + 1,
          (previa.at(j - 1) ?? 0) + (x.charAt(i - 1) === y.charAt(j - 1) ? 0 : 1),
        ),
      );
    previa = fila;
  }
  return previa.at(y.length) ?? 0;
}

/** Hasta aquí, una lectura distinta puede ser un carácter mal leído: la mira una persona. */
export const DISTANCIA_DUDOSA = 2;

/** El estado de una placa leída contra otra. Pura. */
export function estadoDeCruce(placa: string, contra: string, pais = 'VE'): EstadoCruce {
  const p = normalizarPlaca(placa);
  const c = normalizarPlaca(contra);
  if (!c) return 'unica';
  if (p === c) return 'igual';
  if (!placaConFormato(p, pais) || distanciaPlaca(p, c) <= DISTANCIA_DUDOSA) return 'dudosa';
  return 'distinta';
}

export function cruceDePlacas(
  documentos: readonly { id: string; tipo: string; placaLeida?: string | null }[],
  placaEscrita: string | null,
  pais = 'VE',
): Map<string, CrucePlaca> {
  const foto = documentos.find((d) => d.tipo === 'foto_placa' && normalizarPlaca(d.placaLeida));
  const registro = documentos.find((d) => d.tipo === 'registro' && normalizarPlaca(d.placaLeida));
  const escrita = normalizarPlaca(placaEscrita);
  const pFoto = normalizarPlaca(foto?.placaLeida);
  const pRegistro = normalizarPlaca(registro?.placaLeida);
  const salida = new Map<string, CrucePlaca>();
  // C-LECTOR-PAPELES: primero contra la escrita (la que el conductor ve en su papel); la otra lectura
  // solo si no escribió ninguna. Antes, dos lecturas malas se cruzaban entre sí y decían «no coincide».
  if (foto && pFoto) {
    const contra = escrita || pRegistro;
    salida.set(foto.id, { estado: estadoDeCruce(pFoto, contra, pais), placa: pFoto, contra });
  }
  if (registro && pRegistro) {
    const contra = escrita || pFoto;
    salida.set(registro.id, {
      estado: estadoDeCruce(pRegistro, contra, pais),
      placa: pRegistro,
      contra,
    });
  }
  return salida;
}

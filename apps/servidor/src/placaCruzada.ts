/**
 * C-PLACA-CRUZADA (5 dic 2026, Richard: «el título de la moto debe ver la placa y coincidir con la
 * foto de la placa»). Cruza la placa leída en la foto de la placa con la del registro y con la que
 * escribió el conductor. Vale para moto y para carro.
 */
export type CrucePlaca = { estado: 'igual' | 'distinta' | 'unica'; placa: string; contra: string };

/** Mayúsculas y solo letras y números: «ah4-jq2t» y «AH4 JQ2T» son la misma placa. */
export const normalizarPlaca = (p: string | null | undefined): string =>
  (p ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export function cruceDePlacas(
  documentos: readonly { id: string; tipo: string; placaLeida?: string | null }[],
  placaEscrita: string | null,
): Map<string, CrucePlaca> {
  const foto = documentos.find((d) => d.tipo === 'foto_placa' && normalizarPlaca(d.placaLeida));
  const registro = documentos.find((d) => d.tipo === 'registro' && normalizarPlaca(d.placaLeida));
  const escrita = normalizarPlaca(placaEscrita);
  const pFoto = normalizarPlaca(foto?.placaLeida);
  const pRegistro = normalizarPlaca(registro?.placaLeida);
  const salida = new Map<string, CrucePlaca>();
  if (foto && pFoto) {
    const contra = pRegistro || escrita;
    salida.set(foto.id, {
      estado: !contra ? 'unica' : contra === pFoto ? 'igual' : 'distinta',
      placa: pFoto,
      contra,
    });
  }
  if (registro && pRegistro) {
    const contra = pFoto || escrita;
    salida.set(registro.id, {
      estado: !contra ? 'unica' : contra === pRegistro ? 'igual' : 'distinta',
      placa: pRegistro,
      contra,
    });
  }
  return salida;
}

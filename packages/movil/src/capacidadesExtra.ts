/**
 * C-OFERTA-SOBRE-BLOQUEO (21 dic 2026): capacidades que solo una app sabe (Driver: si puede abrir la
 * oferta encima del bloqueo). La app registra su función al arrancar y el registro del teléfono
 * (`useAvisosCelular`) las suma cada vez que revisa: al activar el permiso y volver, se avisa solo.
 */
let fuente: (() => string[]) | null = null;

export function registrarCapacidadesExtra(f: (() => string[]) | null) {
  fuente = f;
}

export function capacidadesExtra(): string[] {
  try {
    return fuente?.() ?? [];
  } catch {
    return [];
  }
}

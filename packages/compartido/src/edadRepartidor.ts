/**
 * G3 (2 nov 2026): edad mínima para repartir, como DoorDash y Uber (estudios de Richard, E2 p.3).
 * DoorDash pide 18, 19 en Florida y Texas y 21 en California para cuentas nuevas; Uber pide 19 en
 * moto o carro. Manda la mayor de las reglas que apliquen. Fuera de EE. UU., la mayoría de edad.
 */
export const EDAD_BASE_REPARTIDOR = 18;

/** Estados de EE. UU. con una edad mayor a la base. */
export const EDAD_POR_ESTADO: ReadonlyMap<string, number> = new Map([
  ['FL', 19],
  ['TX', 19],
  ['CA', 21],
]);

/** Vehículos que piden más edad (Uber: 19 en moto o carro). */
export const EDAD_POR_VEHICULO: ReadonlyMap<string, number> = new Map([
  ['carro', 19],
  ['moto', 19],
]);

/**
 * «US-FL-MIAMI» → «FL». Solo EE. UU.; en otro país no hay estado que aplique. La ciudad que se abrió
 * sola no lo lleva en el código («US-NOVI»): ahí sale de su `region` («MI»).
 */
export function estadoEeuuDeZona(
  zonaId: string | null | undefined,
  region?: string | null,
): string | null {
  const id = zonaId ?? '';
  const m = /^US-([A-Z]{2})-/.exec(id);
  if (m?.[1]) return m[1];
  const r = (region ?? '').trim().toUpperCase();
  return id.startsWith('US-') && /^[A-Z]{2}$/.test(r) ? r : null;
}

export function edadMinimaRepartidor(d: {
  zonaId: string | null | undefined;
  /** El estado de la ciudad (`zonas.region`), para la que no lo lleva en el código. */
  region?: string | null;
  vehiculo: string | null | undefined;
}): number {
  if (!(d.zonaId ?? '').startsWith('US-')) return EDAD_BASE_REPARTIDOR;
  const estado = estadoEeuuDeZona(d.zonaId, d.region);
  return Math.max(
    EDAD_BASE_REPARTIDOR,
    (estado && EDAD_POR_ESTADO.get(estado)) || 0,
    EDAD_POR_VEHICULO.get(d.vehiculo ?? '') ?? 0,
  );
}

/** Años cumplidos a partir de «AAAA-MM-DD». Null si la fecha no se puede leer. */
export function edadEnAnios(fecha: string | null | undefined, hoy = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha ?? '');
  if (!m) return null;
  const [a, me, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let edad = hoy.getUTCFullYear() - a;
  const mes = hoy.getUTCMonth() + 1;
  if (mes < me || (mes === me && hoy.getUTCDate() < d)) edad -= 1;
  // C-EDAD-NO-NEGATIVA (4 dic 2026, Richard: «el sí es mayor de edad… ¿por qué ese error?»): una fecha
  // en el futuro no es una fecha de nacimiento. Antes devolvía una edad negativa, la ficha de una
  // persona con un dato mal escrito quedaba frenada con «Esta persona tiene -1 años» y el equipo no
  // podía aprobarla. Ahora se trata como fecha desconocida (lo revisa una persona con el documento) y
  // una edad imposible (más de 120) tampoco cuenta.
  return edad >= 0 && edad <= 120 ? edad : null;
}

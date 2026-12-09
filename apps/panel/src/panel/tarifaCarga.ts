/**
 * C-CARGA (8 dic 2026, orden de Richard: «todo lo de los camiones» funcional) — todos los países. La
 * tarifa de «Carga y mudanzas» en el superadmin: la base es la de la pick-up; cada vehículo más grande
 * va por su factor (veces el precio de la pick-up, de 1 a 6; vacío = la ciudad no lo ofrece) y cada
 * ayudante suma un monto fijo, que es del conductor. Sin React para probarlo aparte.
 */
import { type Idioma, formatearMonto, textoVehiculoCarga } from '@tumbite/compartido';

/** Las casillas del formulario, la clave que guarda el servidor y el vehículo de cada una. */
export const FACTORES_CARGA = [
  { campo: 'cargaVan', clave: 'cargaVanPb', vehiculo: 'van' },
  { campo: 'carga350', clave: 'carga350Pb', vehiculo: 'camion_350' },
  { campo: 'cargaCerrado', clave: 'cargaCerradoPb', vehiculo: 'camion_cerrado' },
  { campo: 'cargaMudanza', clave: 'cargaMudanzaPb', vehiculo: 'camion_mudanza' },
] as const;

export type CampoFactorCarga = (typeof FACTORES_CARGA)[number]['campo'];
export type ClaveFactorCarga = (typeof FACTORES_CARGA)[number]['clave'];
type FactoresGuardados = Partial<Record<ClaveFactorCarga, number>> & { cargoAyudante?: number };

/** Lo mismo que acepta el servidor (esquemaTarifaViaje: 10 000 a 60 000 puntos). */
const FACTOR_MINIMO = 1;
const FACTOR_MAXIMO = 6;

const valorDe = (v: Partial<Record<CampoFactorCarga, string>>, campo: CampoFactorCarga) =>
  (new Map(Object.entries(v)).get(campo) ?? '').trim();

/**
 * Los factores escritos («1,25» o «1.25») en puntos básicos. Vacío = la ciudad no ofrece ese
 * vehículo. Un valor fuera de 1 a 6, o que no es un número, no se manda: `ok: false`.
 */
export function factoresCargaDeTexto(
  v: Partial<Record<CampoFactorCarga, string>>,
): { ok: true; factores: Partial<Record<ClaveFactorCarga, number>> } | { ok: false } {
  const factores: Partial<Record<ClaveFactorCarga, number>> = {};
  for (const f of FACTORES_CARGA) {
    const texto = valorDe(v, f.campo);
    if (!texto) continue;
    const n = Number(texto.replace(',', '.'));
    if (!Number.isFinite(n) || n < FACTOR_MINIMO || n > FACTOR_MAXIMO) return { ok: false };
    Object.assign(factores, { [f.clave]: Math.round(n * 10_000) });
  }
  return { ok: true, factores };
}

/** Un factor guardado, como se escribe en la casilla («1.25»; sin factor, vacío). */
export function textoDeFactor(t: FactoresGuardados, campo: CampoFactorCarga): string {
  const f = FACTORES_CARGA.find((x) => x.campo === campo);
  const pb = f ? new Map(Object.entries(t)).get(f.clave) : undefined;
  return pb ? String(pb / 10_000) : '';
}

const veces = (pb: number, idioma: Idioma) =>
  (pb / 10_000).toLocaleString(idioma === 'en' ? 'en-US' : 'es', { maximumFractionDigits: 2 });

/**
 * Lo que dice la lista de tarifas de una tarifa de Carga: la pick-up como base, cada vehículo que se
 * ofrece con su multiplicador («Van × 1,25») y lo de cada ayudante.
 */
export function lineasTarifaCarga(
  t: FactoresGuardados & { moneda: string },
  idioma: Idioma,
): string[] {
  const i = idioma === 'en' ? 'en' : 'es';
  const pickup = textoVehiculoCarga('pickup', i)?.nombre ?? 'Pick-up';
  const guardados = new Map(Object.entries(t));
  const vehiculos = FACTORES_CARGA.flatMap((f) => {
    const pb = Number(guardados.get(f.clave) ?? 0);
    const nombre = textoVehiculoCarga(f.vehiculo, i)?.nombre ?? f.vehiculo;
    return pb ? [`${nombre} × ${veces(pb, idioma)}`] : [];
  });
  const ayudante = t.cargoAyudante
    ? `${i === 'en' ? 'Per helper' : 'Por ayudante'} ${formatearMonto(t.cargoAyudante, t.moneda, idioma)}`
    : i === 'en'
      ? 'No helpers'
      : 'Sin ayudantes';
  return [`${pickup} (${i === 'en' ? 'base fare' : 'tarifa base'})`, ...vehiculos, ayudante];
}

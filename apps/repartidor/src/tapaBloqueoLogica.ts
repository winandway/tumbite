/**
 * C-OFERTA-SOBRE-BLOQUEO (27 dic 2026, revisor) — todos los países · Driver Android. Con Driver encima del
 * bloqueo y sin una oferta a la vista, una tapa cubre la app: nadie ve ni toca ganancias, mapa o cuenta sin
 * desbloquear. Aquí la regla y lo que Inicio le cuenta a la tapa, sin react-native.
 */
export function debeTapar(o: { sobreBloqueo: boolean; bloqueado: boolean; hayOferta: boolean }) {
  return o.sobreBloqueo && o.bloqueado && !o.hayOferta;
}

export type EnPantalla = { hayOferta: boolean; conViaje: boolean };

let ahora: EnPantalla = { hayOferta: false, conViaje: false };
const oyentes = new Set<() => void>();
export const enPantalla = {
  leer: () => ahora,
  poner(o: EnPantalla) {
    if (o.hayOferta === ahora.hayOferta && o.conViaje === ahora.conViaje) return;
    ahora = o;
    for (const fn of [...oyentes]) fn();
  },
  oir(fn: () => void) {
    oyentes.add(fn);
    return () => {
      oyentes.delete(fn);
    };
  },
};

export const TEXTOS_TAPA = {
  es: { cargando: 'Cargando la oferta…', desbloquea: 'Desbloquea para seguir' },
  en: { cargando: 'Loading the offer…', desbloquea: 'Unlock to continue' },
} as const;

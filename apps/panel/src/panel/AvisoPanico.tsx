/**
 * C-PANICO-SIN-COPIA — todos los países. Los textos únicos de «responsable de pánico copiado de otra
 * ciudad» (por confirmar).
 *
 * C-SIN-AVISO-PANICO-SIN-RESPONSABLE (15 dic 2026, orden de Richard: «quitar del panel todo aviso o
 * alerta de pánico sin responsable… no lo quiere ver más»): se retiraron los textos y el aviso de «zona
 * sin responsable de pánico» (Zonas, Países y servicios, cambiar de ciudad y la ficha del conductor).
 * No se vuelven a poner sin orden escrita de Richard.
 */
export const T_PANICO = {
  es: {
    heredado: (de: string) =>
      `El responsable de pánico se copió de ${de} para que nadie quede sin ayuda. Confírmalo o pon el de esta zona.`,
    heredadoCiudad: (zona: string, de: string) =>
      `${zona}: el responsable de pánico se copió de ${de}. Confírmalo o pon el de esta zona en Zonas.`,
    heredadas: 'Zonas con el responsable de pánico copiado de otra ciudad (por confirmar)',
  },
  en: {
    heredado: (de: string) =>
      `The panic contact was copied from ${de} so no one is left without help. Confirm it or add this zone’s own.`,
    heredadoCiudad: (zona: string, de: string) =>
      `${zona}: the panic contact was copied from ${de}. Confirm it or add this zone’s own in Zones.`,
    heredadas: 'Zones with a panic contact copied from another city (to confirm)',
  },
};

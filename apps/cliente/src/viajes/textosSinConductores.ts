/**
 * C-SIN-CONDUCTORES-CERCA (6 dic 2026) — todos los países. Lo que el pasajero lee cuando no hay
 * conductores conectados cerca: antes de pedir (con la sugerencia del otro servicio y «Avísame») y en
 * la búsqueda, a los 60 segundos sin que nadie reciba la oferta. Sin nombrar ciudades.
 */
type Servicio = 'moto' | 'carro';
type TextosSinConductores = {
  ninguno: Record<Servicio, string>;
  prueba: Record<Servicio, string>;
  avisame: string;
  avisado: string;
  buscandoTitulo: string;
  buscandoCuerpo: string;
};

export const TEXTOS_SIN_CONDUCTORES: Record<'es' | 'en', TextosSinConductores> = {
  es: {
    ninguno: {
      carro: 'Ahora no hay Autodrivers conectados cerca.',
      moto: 'Ahora no hay Motodrivers conectados cerca.',
    },
    prueba: { moto: 'Prueba con Moto', carro: 'Prueba con Carro' },
    avisame: 'Avísame cuando haya uno',
    avisado: 'Te avisamos por la app apenas haya uno cerca (durante las próximas 2 horas).',
    buscandoTitulo: 'Todavía no hay conductores conectados cerca',
    buscandoCuerpo: 'Seguimos buscando y te avisamos.',
  },
  en: {
    ninguno: {
      carro: 'No car drivers are online near you right now.',
      moto: 'No motorcycle drivers are online near you right now.',
    },
    prueba: { moto: 'Try Moto', carro: 'Try Car' },
    avisame: 'Notify me when one is available',
    avisado: 'We’ll notify you in the app as soon as one is nearby (over the next 2 hours).',
    buscandoTitulo: 'No drivers are online near you yet',
    buscandoCuerpo: 'We’re still searching and will let you know.',
  },
};

/** «Ahora no hay Autodrivers conectados cerca. Prueba con Moto» (la sugerencia, solo si hay). */
export function textoSinConductores(
  idioma: 'es' | 'en',
  servicio: Servicio,
  otro: Servicio | null,
): string {
  const t = idioma === 'en' ? TEXTOS_SIN_CONDUCTORES.en : TEXTOS_SIN_CONDUCTORES.es;
  const ninguno = servicio === 'carro' ? t.ninguno.carro : t.ninguno.moto;
  if (!otro) return ninguno;
  return `${ninguno} ${otro === 'carro' ? t.prueba.carro : t.prueba.moto}`;
}

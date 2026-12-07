/**
 * C-ELEGIR-MAPAS (10 nov 2026, punto D2) — todos los países. Las apps de mapas que se le ofrecen
 * al repartidor al tocar «Cómo llegar», en comida, viajes y Flex (como Amazon Flex, Uber Driver y
 * Dasher: cada uno navega con la app que prefiere). Una sola lista para todas las pantallas.
 */
export type AppDeMapa = { id: 'apple' | 'google' | 'waze'; nombre: string; url: string };

export function appsDeMapa(
  plataforma: string,
  destino: { lat: number | null; lng: number | null; direccion?: string },
): AppDeMapa[] {
  const conPunto = destino.lat != null && destino.lng != null;
  const d = conPunto
    ? `${destino.lat},${destino.lng}`
    : encodeURIComponent(destino.direccion ?? '');
  const apps: AppDeMapa[] = [
    {
      id: 'google',
      nombre: 'Google Maps',
      url: `https://www.google.com/maps/dir/?api=1&destination=${d}`,
    },
    {
      id: 'waze',
      nombre: 'Waze',
      url: `https://waze.com/ul?${conPunto ? `ll=${d}` : `q=${d}`}&navigate=yes`,
    },
  ];
  // Apple Maps solo existe en el iPhone, y ahí va primero.
  return plataforma === 'ios'
    ? [{ id: 'apple', nombre: 'Apple Maps', url: `http://maps.apple.com/?daddr=${d}` }, ...apps]
    : apps;
}

/**
 * C-NAVEGAR-CON-SU-APP (6 dic 2026, Gerencia) — todos los países. Como Uber Driver (Ajustes →
 * Navegación), el conductor elige UNA vez con qué app navega y el botón la abre directo con el
 * destino. «preguntar» (o nada guardado) muestra la lista, y lo que elige ahí queda guardado.
 */
export type PreferenciaMapa = AppDeMapa['id'] | 'preguntar';
export const PREFERENCIAS_MAPA: readonly PreferenciaMapa[] = [
  'google',
  'waze',
  'apple',
  'preguntar',
];
/** La llave del celular donde vive la preferencia. */
export const LLAVE_APP_MAPAS = 'divoox:app-mapas';

/** Lo guardado, leído con cuidado: cualquier otra cosa es «preguntar». */
export function leerPreferenciaMapa(texto: string | null | undefined): PreferenciaMapa {
  return (PREFERENCIAS_MAPA as readonly string[]).includes(texto ?? '')
    ? (texto as PreferenciaMapa)
    : 'preguntar';
}

/** La app que se abre directo, o null para mostrar la lista (Apple Maps no existe en Android). */
export function appPreferida(apps: readonly AppDeMapa[], pref: PreferenciaMapa): AppDeMapa | null {
  if (pref === 'preguntar') return null;
  return apps.find((a) => a.id === pref) ?? null;
}

/** Las opciones del ajuste en este teléfono (sin Apple Maps fuera del iPhone). */
export const preferenciasDe = (plataforma: string): PreferenciaMapa[] =>
  PREFERENCIAS_MAPA.filter((p) => p !== 'apple' || plataforma === 'ios');

export const TEXTOS_NAVEGACION = {
  es: {
    titulo: 'Navegar con',
    ayuda: 'El botón «Cómo llegar» abre esta app con el destino.',
    preguntar: 'Preguntar cada vez',
    elegir: 'Elige la app de mapas',
    recordamos: 'La recordamos para la próxima. Puedes cambiarla en tu perfil, en «Navegar con».',
    cancelar: 'Cancelar',
  },
  en: {
    titulo: 'Navigate with',
    ayuda: 'The “Directions” button opens this app with the destination.',
    preguntar: 'Ask every time',
    elegir: 'Choose a maps app',
    recordamos:
      'We’ll remember it next time. You can change it in your profile, under “Navigate with.”',
    cancelar: 'Cancel',
  },
} as const;

export const textosNavegacion = (idioma: string) =>
  idioma === 'en' ? TEXTOS_NAVEGACION.en : TEXTOS_NAVEGACION.es;

/** El nombre de cada opción en el ajuste. */
export function nombrePreferenciaMapa(p: PreferenciaMapa, idioma: 'es' | 'en'): string {
  if (p === 'google') return 'Google Maps';
  if (p === 'waze') return 'Waze';
  if (p === 'apple') return 'Apple Maps';
  return textosNavegacion(idioma).preguntar;
}

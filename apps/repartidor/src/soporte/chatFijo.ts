import { Platform } from 'react-native';

/**
 * C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026) — todos los países. En Driver, fuera del iPhone, la pantalla del chat
 * de ayuda no desliza: la casilla y «Enviar» quedan fijos encima de la barra de pestañas y la conversación desliza
 * dentro del espacio que queda, con la línea como lo último (27 dic 2026: fija, con la letra grande, tapaba la
 * casilla). Antes deslizaba la pantalla entera y una conversación larga los dejaba
 * fuera de la vista al abrir. El iPhone, donde no hay línea, conserva su pantalla de siempre.
 */
export const CHAT_FIJO = Platform.OS !== 'ios';

/** Toma el alto que queda y ni uno más: lo de adentro desliza, no empuja. */
export const OCUPA_LO_QUE_QUEDA = {
  flexGrow: 1,
  flexShrink: 1,
  flexBasis: 0,
  minHeight: 0,
} as const;

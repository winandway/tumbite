import { Platform } from 'react-native';

/**
 * C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026) — todos los países. En Driver, fuera del iPhone, la pantalla del chat
 * de ayuda no desliza: la línea, la casilla y «Enviar» quedan fijos encima de la barra de pestañas y los mensajes
 * deslizan dentro del espacio que queda. Antes deslizaba la pantalla entera y una conversación larga los dejaba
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

/** Su alto natural; si la pantalla es muy baja, se encoge y desliza por dentro antes de tapar «Enviar». */
export const ENCOGE = { flexGrow: 0, flexShrink: 1 } as const;

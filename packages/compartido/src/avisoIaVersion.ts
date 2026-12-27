/**
 * C-AVISO-IA-UNICO: la versión del texto del aviso de IA de Divoox Driver («Cómo revisamos tus
 * documentos»). Cambia cada vez que cambia una palabra (con el dictamen del auditor de tiendas).
 * C-AVISO-QUE-SE-VIO (10 dic 2026): la app manda la versión del texto que MOSTRÓ. Un permiso dado
 * con un texto viejo no vale para el proveedor de hoy: esas fotos las revisa una persona.
 * - 2026-11-21: el aviso único.
 * - 2026-12-01: la revisión automática puede aprobar sin una persona.
 * - 2026-12-10: el proveedor puede tratar y guardar las fotos y los mensajes en China.
 */
export const VERSION_AVISO_IA = 'aviso-2026-12-10';
/**
 * C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026): el aviso de Driver en Android habla SOLO de las fotos de los
 * papeles; el chat de ayuda ya no pide permiso ahí. Lo que se contesta con este texto no es un permiso (ni un
 * «no») para el chat. No se le vuelve a preguntar a quien ya contestó el anterior: decía lo mismo de las
 * fotos y algo más. El iPhone sigue con `VERSION_AVISO_IA`, que vale para las dos cosas.
 */
export const VERSION_AVISO_IA_FOTOS = 'aviso-2026-12-26';
export const versionAvisoIa = (plataforma: 'ios' | 'android' | 'web') =>
  plataforma === 'ios' ? VERSION_AVISO_IA : VERSION_AVISO_IA_FOTOS;
/** La que se guarda si la app no dice qué texto mostró (las ya publicadas). */
export const VERSION_AVISO_IA_ANTERIOR = 'aviso-2026-12-01';

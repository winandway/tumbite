/**
 * C-AVISO-IA-UNICO y C-AVISO-IA-ROBOT: la versión del texto del aviso de IA de Divoox Driver
 * («Cómo revisamos tus documentos»). Cambia cada vez que cambia una palabra del aviso (con el dictamen
 * del auditor de tiendas): quien contestó una versión anterior lo vuelve a ver una vez.
 * - 2026-11-21: el aviso único (dictamen duodécimo).
 * - 2026-12-01: dice que, si todo cuadra, una revisión automática puede aprobar sin una persona (el
 *   robot de identidad, C-ROBOT-IDENTIDAD). Dictamen del 30 nov 2026: quien aceptó antes lo vuelve a ver.
 * Vive aparte (sin dependencias) para que el robot la use sin cargar la ruta de la verificación.
 */
export const VERSION_AVISO_IA = 'aviso-2026-12-01';

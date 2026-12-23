/**
 * C-CAMILA-IA-SIN-PREGUNTAR (23 dic 2026, condición del auditor de tiendas) — todos los países. ¿Esta
 * petición salió de una app instalada? Las apps se identifican con `x-tumbite-app` en cada llamada. El
 * permiso de IA de dentro de las apps es aparte del de la web, así que lo decide la cabecera y no lo que
 * diga el cuerpo del mensaje.
 */
type Peticion = { header(nombre: string): string | undefined };

export const desdeLaApp = (req: Peticion) => Boolean((req.header('x-tumbite-app') ?? '').trim());

/** Una página de divoox.com abierta por dentro de una app (la app pone «DivooxApp» en su agente). */
export const paginaDentroDeLaApp = (req: Peticion) =>
  (req.header('user-agent') ?? '').includes('DivooxApp');

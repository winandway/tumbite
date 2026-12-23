/**
 * C-CAMILA-IA-SIN-PREGUNTAR (23 dic 2026, condición del auditor de tiendas) — todos los países. ¿Esta
 * petición salió de una app instalada? Las apps se identifican con `x-tumbite-app` en cada llamada. El
 * permiso de IA de dentro de las apps es aparte del de la web, así que lo decide la cabecera y no lo que
 * diga el cuerpo del mensaje.
 */
type Peticion = { header(nombre: string): string | undefined };

const agente = (req: Peticion) => req.header('user-agent') ?? '';

/** Una página de divoox.com abierta por dentro de una app (la app pone «DivooxApp» en su agente). */
export const paginaDentroDeLaApp = (req: Peticion) => agente(req).includes('DivooxApp');

/**
 * La app, o una página de divoox.com abierta dentro de la app de iPhone o iPad: Apple pide ahí el mismo
 * permiso explícito. En Android el chat de esa página es el de la web, con su línea. Un iPad puede
 * presentarse como «Macintosh», así que cuenta todo lo que no diga Android.
 */
export const desdeLaApp = (req: Peticion) =>
  Boolean((req.header('x-tumbite-app') ?? '').trim()) ||
  (paginaDentroDeLaApp(req) && !/android/i.test(agente(req)));

/**
 * ¿Qué permiso manda en el chat que hace esta petición: el de las apps o el de la web? Igual que
 * `desdeLaApp`, y además en una página abierta dentro de la app de Android cuando la persona dijo que no:
 * ese «no» vale dentro de las apps (condición del auditor de tiendas, 23 dic 2026).
 */
export const mandaElPermisoDeLaApp = (
  req: Peticion,
  p: { permiso_app?: number | null | undefined },
) => desdeLaApp(req) || (paginaDentroDeLaApp(req) && Number(p.permiso_app ?? -1) === 0);

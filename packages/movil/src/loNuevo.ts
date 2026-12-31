import { type RespuestaLoNuevo, partesVersion, versionMenor } from '@tumbite/compartido';

/**
 * C-LO-NUEVO-EN-TU-APP (30 dic 2026, Richard) — la ventana «Lo nuevo en tu app», sin pantalla (se prueba
 * sola). Vale para las tres apps; hoy solo la enciende Divoox Driver.
 */
export type AlmacenSimple = {
  leer: (k: string) => string | null | Promise<string | null>;
  guardar: (k: string, v: string) => unknown;
};

/** Va por teléfono, no por cuenta: dos personas en el mismo teléfono no la ven dos veces. */
export const llaveLoNuevo = (app: string) => `divoox:lo-nuevo-visto:${app}`;
export const llaveEsperarWifi = (app: string) => `divoox:esperar-wifi:${app}`;

/**
 * Qué toca al abrir la app: nada, anotar esta versión sin mostrar (instalación de cero) o preguntar qué ganó
 * desde `desde`. Sin registro, solo cuenta como actualización si el teléfono lo dice (Android).
 */
export function queHacerAlAbrir(p: {
  vista: string | null;
  instalada: string;
  actualizada: boolean;
}): { hacer: 'nada' } | { hacer: 'anotar' } | { hacer: 'preguntar'; desde: string | null } {
  if (!partesVersion(p.instalada)) return { hacer: 'nada' };
  if (partesVersion(p.vista))
    return versionMenor(p.vista, p.instalada)
      ? { hacer: 'preguntar', desde: p.vista }
      : { hacer: 'nada' };
  return p.actualizada ? { hacer: 'preguntar', desde: null } : { hacer: 'anotar' };
}

/** Android guarda cuándo se instaló y cuándo se actualizó: distintos es que ya la tenía de antes. */
export const esActualizacion = (instaladaEn: Date | null, actualizadaEn: Date | null): boolean =>
  Boolean(instaladaEn && actualizadaEn && actualizadaEn.getTime() - instaladaEn.getTime() > 60_000);

/**
 * Prepara la ventana: devuelve lo que hay que contar, o null si no sale. Si algo falla (sin red, el servidor
 * no contesta, el teléfono no deja leer) no anota nada y puede salir la próxima vez que se abra la app.
 */
export async function prepararLoNuevo(p: {
  app: string;
  instalada: string;
  almacen: AlmacenSimple;
  actualizada: () => Promise<boolean>;
  pedir: (desde: string | null) => Promise<RespuestaLoNuevo>;
}): Promise<RespuestaLoNuevo['mejoras'] | null> {
  try {
    const vista = await p.almacen.leer(llaveLoNuevo(p.app));
    const actualizada = partesVersion(vista) ? true : await p.actualizada();
    const que = queHacerAlAbrir({ vista, instalada: p.instalada, actualizada });
    if (que.hacer === 'nada') return null;
    if (que.hacer === 'preguntar') {
      const r = await p.pedir(que.desde);
      if (!Array.isArray(r.mejoras)) return null;
      if (r.mejoras.length) return r.mejoras.slice(0, 3);
    }
    await p.almacen.guardar(llaveLoNuevo(p.app), p.instalada);
    return null;
  } catch {
    return null;
  }
}

/** Se anota ANTES de mostrarla: si el teléfono no deja guardar, no sale (saldría en cada apertura). */
export async function anotarVista(p: {
  app: string;
  instalada: string;
  almacen: AlmacenSimple;
}): Promise<boolean> {
  try {
    await p.almacen.guardar(llaveLoNuevo(p.app), p.instalada);
    return (await p.almacen.leer(llaveLoNuevo(p.app))) === p.instalada;
  } catch {
    return false;
  }
}

/** «Divoox Driver 0.1.249 · Samsung SM-A145M»: lo que acompaña al mensaje de «Contar cómo me va». */
export function lineaDelTelefono(p: {
  app: string;
  version: string;
  marca?: string | null;
  modelo?: string | null;
}): string {
  const marca = (p.marca ?? '').trim();
  const modelo = (p.modelo ?? '').trim();
  const bonita = marca ? marca.charAt(0).toUpperCase() + marca.slice(1) : '';
  const telefono =
    bonita && modelo.toLowerCase().startsWith(marca.toLowerCase())
      ? modelo
      : [bonita, modelo].filter(Boolean).join(' ');
  return [`${p.app} ${p.version}`, telefono].filter(Boolean).join(' · ').slice(0, 120);
}

/** Lo escrito y, en su propio renglón, los datos del teléfono. Si no caben, va lo escrito: nada se corta. */
export function conDatosDelTelefono(escrito: string, datos: string | null, largo: number): string {
  if (!datos) return escrito;
  const todo = [escrito, datos].filter(Boolean).join('\n\n');
  return todo.length <= largo ? todo : escrito;
}

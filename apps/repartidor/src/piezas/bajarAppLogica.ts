/**
 * C-INSTALADOR-VIEJO (6 dic 2026, Gerencia) — todos los países. Quien usa Divoox Driver en el
 * navegador de un Android no recibe avisos ni manda su ubicación con el navegador cerrado: se le
 * pide bajar la app de Google Play con un aviso que se puede cerrar (vuelve al día siguiente). En
 * iPhone no sale: ahí no hay Google Play. En la app instalada tampoco.
 */
export const LLAVE_BAJAR_APP = 'divoox.bajar-app-cerrado';
const UN_DIA = 24 * 60 * 60 * 1000;

export function mostrarBajarApp(o: {
  plataforma: string;
  agente: string;
  cerradoEn: string | null;
  ahora: number;
}): boolean {
  if (o.plataforma !== 'web') return false;
  if (!/android/i.test(o.agente)) return false;
  const cerrado = o.cerradoEn ? Number(o.cerradoEn) : NaN;
  return !(Number.isFinite(cerrado) && o.ahora - cerrado < UN_DIA);
}

export const TEXTOS_BAJAR_APP = {
  es: {
    titulo: 'Baja la app Divoox Driver',
    cuerpo:
      'Desde el navegador no te llegan los avisos de viajes y, si lo cierras, dejas de recibirlos. Con la app de Google Play sí.',
    boton: 'Bajar de Google Play',
    cerrar: 'Ahora no',
  },
  en: {
    titulo: 'Get the Divoox Driver app',
    cuerpo:
      'In the browser you don’t get ride notifications, and if you close it you stop getting requests. The Google Play app fixes that.',
    boton: 'Get it on Google Play',
    cerrar: 'Not now',
  },
} as const;

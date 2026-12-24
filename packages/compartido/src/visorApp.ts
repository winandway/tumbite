/**
 * C-CAMILA-IA-SIN-PREGUNTAR (23 dic 2026) — todos los países. ¿Esta página de divoox.com la abrió por
 * dentro una de nuestras apps? Lo usan la web (qué permiso muestra el chat) y el servidor (cuál exige).
 *
 * - Las compilaciones nuevas lo dicen: el visor agrega «DivooxApp» a su agente.
 * - Las ya instaladas tienen visores sin esa marca (las guías que abre un anuncio y los enlaces de
 *   seguimiento). Se reconocen porque el agente de un visor sin nombre termina «pelado»: en iPhone sin
 *   «Safari/» y en Android con «; wv)». Los navegadores de Instagram, Facebook o Google agregan su nombre
 *   al final, así que siguen siendo la web: a quien llega desde un anuncio no se le pide permiso.
 */
export type VisorApp = 'ios' | 'android' | null;

const IOS_PELADO =
  /^Mozilla\/5\.0 \((iPhone|iPad|iPod|Macintosh)[^)]*\) AppleWebKit\/[\d.]+ \(KHTML, like Gecko\)$/;
// El modelo puede llevar paréntesis: «moto g(9) play».
const ANDROID_PELADO =
  /^Mozilla\/5\.0 \(Linux;.*; wv\) AppleWebKit\/[\d.]+ \(KHTML, like Gecko\) Version\/[\d.]+ Chrome\/[\d.]+( Mobile)? Safari\/[\d.]+$/;

export function visorDeLaApp(agente: string | null | undefined): VisorApp {
  const ua = (agente ?? '').trim();
  // Un iPad puede presentarse como «Macintosh»: con la marca, todo lo que no diga Android es de Apple.
  if (/\bDivooxApp\b/.test(ua)) return /android/i.test(ua) ? 'android' : 'ios';
  if (IOS_PELADO.test(ua.replace(/ Mobile\/\w+$/, ''))) return 'ios';
  return ANDROID_PELADO.test(ua) ? 'android' : null;
}

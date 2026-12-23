import { extraerComprobante, type Lectura } from './comprobante';
type Motor = (foto: Blob) => Promise<string>;
let cargando: Promise<Motor> | undefined;
function motor(): Promise<Motor> {
  const w = window as Window & { leerPagoLocal?: Motor };
  if (w.leerPagoLocal) return Promise.resolve(w.leerPagoLocal);
  if (!cargando)
    cargando = new Promise<Motor>((ok, fail) => {
      const script = document.createElement('script');
      script.src = '/lector/leer.js';
      script.onload = () => (w.leerPagoLocal ? ok(w.leerPagoLocal) : fail(new Error('lector')));
      script.onerror = () => fail(new Error('lector'));
      document.head.appendChild(script);
    });
  return cargando;
}
export async function leerComprobanteWeb(foto: Blob): Promise<Lectura> {
  if (typeof Worker === 'undefined') return {};
  let reloj: ReturnType<typeof setTimeout> | undefined;
  try {
    const lectura = motor()
      .then((leer) => leer(foto))
      .then(extraerComprobante);
    return await Promise.race([
      lectura,
      new Promise<Lectura>((_, fail) => {
        reloj = setTimeout(() => fail(new Error('tiempo')), 24000);
      }),
    ]);
  } catch {
    cargando = undefined;
    return {};
  } finally {
    clearTimeout(reloj);
  }
}

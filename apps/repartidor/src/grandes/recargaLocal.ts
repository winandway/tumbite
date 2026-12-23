import { Platform } from 'react-native';
import { llavero } from '@tumbite/movil/src/llavero';
const llave = 'driver.recarga.pendiente';
export const vigencia = 30 * 60 * 1000;
let cola = Promise.resolve();
function ordenar(tarea: () => Promise<void>) {
  if (Platform.OS === 'web') return;
  cola = cola.then(tarea).catch(() => {
    console.warn('[recarga] fallo de almacenamiento seguro');
  });
}
let propietario: object | undefined;
export function limpiarRecarga(sesion?: object) {
  if (sesion && propietario !== sesion) return;
  propietario = undefined;
  ordenar(() => llavero.borrar(llave));
}
type Datos = {
  cuenta?: string;
  monto: string;
  referencia: string;
  banco: string;
  pagadoEn: 'USD' | 'VES';
  vence: number;
};
export function persistirRecarga(
  sesion: object,
  { cuenta, monto, referencia, banco, pagadoEn, vence }: Datos,
) {
  if (!cuenta || !(monto || referencia || banco) || referencia.length > 120 || monto.length > 32)
    return limpiarRecarga();
  propietario = sesion;
  const texto = JSON.stringify({ cuenta, monto, referencia, banco, pagadoEn, vence });
  ordenar(() => llavero.guardar(llave, texto));
}
export function recuperarRecarga(cuenta: string, restaurar: (d: Datos) => void) {
  ordenar(async () => {
    const texto = await llavero.leer(llave);
    if (!texto) return;
    let d: Datos;
    try {
      d = JSON.parse(texto);
    } catch {
      return llavero.borrar(llave);
    }
    const ahora = Date.now();
    if (
      d?.cuenta !== cuenta ||
      !Number.isSafeInteger(d.vence) ||
      d.vence <= ahora ||
      d.vence > ahora + vigencia ||
      ![d.monto, d.banco, d.referencia].every((x) => typeof x === 'string') ||
      !['USD', 'VES'].includes(d.pagadoEn)
    )
      return llavero.borrar(llave);
    restaurar({
      cuenta,
      monto: d.monto,
      referencia: d.referencia,
      banco: d.banco,
      pagadoEn: d.pagadoEn,
      vence: d.vence,
    });
  });
}

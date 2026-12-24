import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Api } from '@tumbite/compartido';

// C-TRASPASO-UNICO. Las cuatro entradas a PasarASaldo comparten el mismo intento.
// No es una cola de envíos. Solo una confirmación explícita del conductor hace POST.
const enCurso = new Set<string>();

export async function traspasar(
  api: Api,
  cuenta: string | undefined,
  moneda: string,
  monto: number,
) {
  if (!cuenta) return 'sinCuenta';
  const casilla = `divoox.traspaso.${cuenta}.${moneda}.${monto}`;
  if (enCurso.has(casilla)) return 'ocupado';
  enCurso.add(casilla);
  try {
    let clave: string;
    try {
      const anterior = await AsyncStorage.getItem(casilla);
      if (anterior !== null && !/^[a-zA-Z0-9_-]{8,80}$/.test(anterior)) return 'sinGuardar';
      clave = anterior ?? `t${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
      if (!anterior) await AsyncStorage.setItem(casilla, clave);
    } catch (e) {
      console.warn('No se pudo conservar el intento de traspaso', e);
      return 'sinGuardar';
    }
    // Con respuesta incierta se conserva la clave incluso al cerrar o cambiar de pantalla.
    const hecho = await api.pedir<{ monto: number; repetido?: boolean }>(
      'POST',
      '/datos/repartidor/regalos/a-saldo',
      { monto },
      { cabeceras: { 'idempotency-key': clave } },
    );
    if (hecho?.monto !== monto) throw new Error('traspaso sin confirmación del monto');
    try {
      await AsyncStorage.removeItem(casilla);
    } catch (e) {
      // Una respuesta confirmada no se pinta como un pago fallido. La clave vieja es segura.
      console.warn('No se pudo liberar la clave de un traspaso confirmado', e);
    }
    return hecho;
  } finally {
    enCurso.delete(casilla);
  }
}

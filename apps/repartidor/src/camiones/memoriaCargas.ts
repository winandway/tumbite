import { almacenTelefono } from '@tumbite/movil';
import { type CargasVistas, leerVistas, sumarVistas } from './logica';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. Qué cargas ya le saltaron a este conductor. Lo recuerda SU
 * teléfono, por cuenta: mirar una carga no escribe nada en la base.
 */
const llave = (uid: string) => `divoox.camiones.saltaron.${uid}`;
const memoria = new Map<string, CargasVistas>();

export async function vistasDe(uid: string): Promise<CargasVistas> {
  const ya = memoria.get(uid);
  if (ya) return ya;
  const texto = await Promise.resolve(almacenTelefono.leer(llave(uid))).catch((e: unknown) => {
    console.warn('camiones: no se pudo leer qué cargas ya saltaron', e);
    return null;
  });
  // Mientras se leía pudo anotarse una: se suman, nunca se pisan.
  const enMemoria = memoria.get(uid);
  const v = leerVistas(texto);
  const junto = enMemoria ? sumarVistas(v, enMemoria.cargas, enMemoria.perdidas) : v;
  memoria.set(uid, junto);
  return junto;
}

export async function marcarVistas(
  uid: string,
  cargas: readonly string[],
  perdidas: readonly string[] = [],
): Promise<void> {
  if (!uid || (!cargas.length && !perdidas.length)) return;
  const antes = await vistasDe(uid);
  const nuevas = sumarVistas(antes, cargas, perdidas);
  if (
    nuevas.cargas.length === antes.cargas.length &&
    nuevas.perdidas.length === antes.perdidas.length &&
    cargas.every((id) => antes.cargas.includes(id)) &&
    perdidas.every((id) => antes.perdidas.includes(id))
  )
    return;
  memoria.set(uid, nuevas);
  await Promise.resolve(almacenTelefono.guardar(llave(uid), JSON.stringify(nuevas))).catch(
    (e: unknown) => console.warn('camiones: no se pudo guardar qué cargas ya saltaron', e),
  );
}

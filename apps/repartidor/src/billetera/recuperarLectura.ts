import { crearSondeo } from '@tumbite/compartido';
import { alCambiarRed, estaSinRed } from '../estadoRed';

// El sondeo general y la pantalla pueden pedir el mismo saldo al volver al frente.
// Se comparte solo la consulta pendiente, nunca un resultado anterior ni un envío.
export type Consulta<T> = { promesa: Promise<T>; contexto: unknown[] } | null;
export function unaLectura<T>(
  ref: { current: Consulta<T> },
  leer: () => Promise<T>,
  ...contexto: unknown[]
) {
  const previa = ref.current;
  if (
    previa &&
    previa.contexto.length === contexto.length &&
    contexto.every((valor, i) => Object.is(valor, previa.contexto.at(i)))
  )
    return previa.promesa;
  const promesa = leer().finally(() => {
    if (ref.current?.promesa === promesa) ref.current = null;
  });
  ref.current = { promesa, contexto };
  return promesa;
}

// Solo GET. El sondeo común despierta con la API y al volver al frente. La ubicación
// también puede detectar el regreso de la red. La primera respuesta válida lo retira.
export function recuperarLectura<T>(
  leer: () => Promise<T>,
  recibir: (dato: T) => void,
  fallo: () => void,
) {
  let vivo = true;
  const sondeo = crearSondeo({
    cadaMs: 5000,
    topeMs: 60000,
    fn: async () => {
      let dato: T;
      try {
        dato = await leer();
      } catch {
        if (vivo) fallo();
        return false;
      }
      if (vivo) {
        detener();
        recibir(dato);
      }
      return true;
    },
  });
  const soltar = alCambiarRed(() => {
    if (!estaSinRed() && sondeo.fallos()) sondeo.ya();
  });
  function detener() {
    vivo = false;
    soltar();
    sondeo.detener();
  }
  return detener;
}

import type { Idioma } from '@tumbite/compartido';
import { FilaDriver } from '@tumbite/movil';
import type { EntradaCamiones } from './logica';
import { useTextos } from './piezas';

/** C-CAMIONES-CLASIFICADOS — Venezuela. La fila «Camiones» del inicio y de Cuenta. */
export function FilaCamiones({
  entrada,
  idioma,
  alAbrir,
  primera,
  testID,
}: {
  entrada: EntradaCamiones;
  idioma: Idioma;
  alAbrir: () => void;
  primera?: boolean;
  testID: string;
}) {
  const t = useTextos(idioma);
  return (
    <FilaDriver
      primera={primera}
      icono="bus-outline"
      titulo={t.titulo}
      detalle={
        entrada.sinLeer
          ? t.entradaMensajes(entrada.sinLeer)
          : entrada.cargas
            ? t.entradaCargas(entrada.cargas)
            : t.entradaDetalle
      }
      alTocar={alAbrir}
      testID={testID}
    />
  );
}

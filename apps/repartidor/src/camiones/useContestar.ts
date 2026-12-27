import { useState } from 'react';
import { montoEscrito, useBorrador } from '@tumbite/compartido';
import { alSalirTelefono, almacenTelefono, useSesion } from '@tumbite/movil';
import { type CargaParaMi, type FichaDeCamion, type Reparto, camionesQuePueden } from './logica';
import { type Fallo, falloDe } from './piezas';
import { useReparto } from './useReparto';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. Contestar una carga con su precio, igual en la lista y en la
 * hoja que salta sola: el mismo borrador, la ganancia mientras escribe y, con más de un camión que
 * pueda, con cuál va.
 */
export function useContestar(
  c: CargaParaMi,
  camiones: readonly FichaDeCamion[],
  alEnviar: (miRespuesta: Reparto) => Promise<unknown> | void,
) {
  const { api, idioma, usuario } = useSesion();
  const b = useBorrador({
    formulario: `camiones-precio-${c.id}`,
    cuenta: usuario?.id,
    inicial: { precio: '' },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const [malo, setMalo] = useState(false);
  const [escogido, setEscogido] = useState<string>();
  const precio = montoEscrito(b.valores.precio, c.moneda);
  const reparto = useReparto(api, c.id, precio);
  const ruta = `/datos/conductor/camiones/cargas/${encodeURIComponent(c.id)}`;
  const opciones = camionesQuePueden(camiones, c.pesoKg);
  const elegido = [escogido, c.camion?.id, opciones[0]?.vehiculoId].find((id) =>
    opciones.some((o) => o.vehiculoId === id),
  );

  /** Una orden a la vez; si falla, lo escrito se queda y se dice por qué. */
  async function hacer(orden: () => Promise<unknown>) {
    if (ocupado) return;
    setOcupado(true);
    setFallo(null);
    try {
      await orden();
    } catch (x) {
      setFallo(falloDe(x, idioma));
    } finally {
      setOcupado(false);
    }
  }
  const enviar = () => {
    if (!precio) {
      setMalo(true);
      return;
    }
    void hacer(async () => {
      const r = await api.pedir<Reparto>('PUT', `${ruta}/respuesta`, {
        precio,
        // Con un solo camión lo escoge el servidor.
        ...(opciones.length > 1 && elegido ? { vehiculoId: elegido } : {}),
      });
      await b.limpiar();
      await alEnviar(r);
    });
  };
  const escribir = (x: string) => {
    setMalo(false);
    b.cambiar('precio', x);
  };
  return {
    b,
    precio,
    reparto,
    ruta,
    malo,
    ocupado,
    fallo,
    hacer,
    enviar,
    escribir,
    opciones,
    elegido,
    alElegir: setEscogido,
  };
}

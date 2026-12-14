import { useEffect, useState } from 'react';
import { dolaresGanadosPorEsperar } from '@tumbite/compartido';
import { TarjetaDolarPorEsperar, almacenTelefono, useSesion } from '@tumbite/movil';

/**
 * C-COBRA-DOLAR (14 dic 2026, idea de Richard por Gerencia): cuando la persona junta un dólar entero
 * en puntos de «Cobra por esperar», sale UNA vez una tarjeta del mismo estilo de la tarjeta regalo
 * (C-TARJETA-VIRTUAL): «¡Ganaste 1 dólar por esperar!», con su saldo. Se cierra con «Listo» y los
 * puntos siguen en su saldo. Cuenta lo GANADO en total (no el saldo), así usar puntos no la repite;
 * cada dólar entero nuevo la vuelve a mostrar una vez. Lo visto se guarda en el teléfono (o el
 * navegador): mirar no escribe nada en la nube.
 */
export const llaveDolarVisto = (usuarioId: string) => `divoox.cobra-dolar.${usuarioId}`;

type Puntos = { saldo: number; valorCentavos: number; ganadosCentavos?: number };

export function DolarPorEsperar({ vuelta = 0 }: { vuelta?: number }) {
  const { api, usuario, idioma } = useSesion();
  const [mostrar, setMostrar] = useState<{ dolares: number; p: Puntos } | null>(null);
  const id = usuario?.id;
  useEffect(() => {
    if (!id) return;
    let vivo = true;
    void (async () => {
      try {
        const p = await api.pedir<Puntos>('GET', '/datos/puntos-espera');
        const dolares = dolaresGanadosPorEsperar(p.ganadosCentavos ?? 0);
        if (dolares < 1) return;
        const visto = Number((await almacenTelefono.leer(llaveDolarVisto(id))) ?? 0);
        if (vivo && dolares > visto) setMostrar({ dolares, p });
      } catch {
        /* sin conexión o sin la promoción: la tarjeta sale la próxima vez */
      }
    })();
    return () => {
      vivo = false;
    };
  }, [api, id, vuelta]);
  if (!mostrar || !id) return null;
  const cerrar = () => {
    void almacenTelefono.guardar(llaveDolarVisto(id), String(mostrar.dolares));
    setMostrar(null);
  };
  return (
    <TarjetaDolarPorEsperar
      dolares={mostrar.dolares}
      saldo={mostrar.p.saldo}
      saldoCentavos={mostrar.p.valorCentavos}
      idioma={idioma}
      alCerrar={cerrar}
    />
  );
}

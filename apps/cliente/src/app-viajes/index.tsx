import { PantallaCarga, SesionSinConfirmar, useSesion } from '@tumbite/movil';
import { InicioViajes } from '../soloViajes/InicioViajes';

/** C-IPHONE-SOLO-VIAJES: la entrada de la variante «viajes» (misma lógica que la de siempre). */
export default function Entrada() {
  const { cargando, usuario, sinConfirmar } = useSesion();
  // C-ARRANQUE-CON-MARCA: la pantalla de carga con la marca de la app mientras se lee la sesión.
  if (cargando) return <PantallaCarga />;
  // C-SESION-CON-LIMITE: con una sesión guardada que no se pudo confirmar, se reintenta.
  if (!usuario && sinConfirmar) return <SesionSinConfirmar />;
  return <InicioViajes />;
}

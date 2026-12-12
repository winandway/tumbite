import { useSesion } from '@tumbite/movil';
import { WalletPantalla } from '../app/wallet';
import { conCuenta } from '../ConCuenta';
import { BarraViajes } from '../soloViajes/BarraViajes';

/**
 * C-IPHONE-SOLO-VIAJES: la misma Wallet de siempre, como pestaña: lleva abajo la barra de la variante
 * «viajes», igual que Inicio, Mis viajes y Cuenta.
 */
function WalletViajes() {
  const { idioma } = useSesion();
  return <WalletPantalla pie={<BarraViajes idioma={idioma} activa="wallet" />} />;
}

export default conCuenta(WalletViajes);

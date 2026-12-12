import { router } from 'expo-router';
import type { Idioma } from '@tumbite/compartido';
import { BarraPestanas, COLOR } from '@tumbite/movil';
import { textosViajes } from './textos';

export type PestanaViajes = 'inicio' | 'viajes' | 'wallet' | 'cuenta';

const DESTINO = new Map<string, '/rides' | '/wallet' | '/account'>([
  ['viajes', '/rides'],
  ['wallet', '/wallet'],
  ['cuenta', '/account'],
]);

/**
 * C-IPHONE-SOLO-VIAJES: la barra inferior de la variante «viajes»: Inicio, Viajes, Wallet y Mi
 * cuenta. Mismo estilo que la de siempre (íconos de línea que se rellenan al elegirse).
 */
export function BarraViajes({ idioma, activa }: { idioma: Idioma; activa: PestanaViajes }) {
  const t = textosViajes(idioma).nav;
  const ir = (clave: string) => {
    if (clave === activa) return;
    const destino = DESTINO.get(clave);
    if (destino) router.push(destino);
    else router.replace('/');
  };
  return (
    <BarraPestanas
      activa={activa}
      alTocar={ir}
      colorActivo={COLOR.marcaOscuro}
      pestanas={[
        { clave: 'inicio', texto: t.inicio, icono: 'home-outline', iconoActivo: 'home' },
        { clave: 'viajes', texto: t.viajes, icono: 'car-outline', iconoActivo: 'car' },
        { clave: 'wallet', texto: t.wallet, icono: 'wallet-outline', iconoActivo: 'wallet' },
        { clave: 'cuenta', texto: t.cuenta, icono: 'person-outline', iconoActivo: 'person' },
      ]}
    />
  );
}

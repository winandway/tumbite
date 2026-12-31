import { useEffect, useRef, useState } from 'react';
import { AppState, Dimensions, Pressable, View } from 'react-native';
import { diaDelAnuncio } from '@tumbite/compartido';
import { Boton, C, Icono, Text, almacenTelefono, e, useSesion } from '@tumbite/movil';
import { estadoBurbuja, pedirPermisoBurbuja } from '../motorNativo';
import { crearTarjetaBurbuja, estaALaVista, textosBurbuja } from './logica';

const tarjeta = crearTarjetaBurbuja(almacenTelefono);
/** El servidor lo dice en la respuesta de la posición: se vuelve a mirar cada tanto, sin red. */
const MIRAR_MS = 15_000;
/** Cada cuánto se comprueba si ya la tiene delante; al verla se deja de mirar. */
const VER_MS = 1_000;

/**
 * C-BURBUJA-DRIVER: ver `logica.ts`. Fuera del grupo de la burbuja no pinta nada. `tapada`: hay una oferta
 * encima, así que la tarjeta no se está viendo.
 */
export function TarjetaBurbuja({ conectado, tapada }: { conectado: boolean; tapada: boolean }) {
  const { idioma } = useSesion();
  const t = textosBurbuja(idioma);
  const [sale, setSale] = useState(false);
  const caja = useRef<View>(null);
  useEffect(() => {
    if (!conectado) return;
    let vivo = true;
    const mirar = () => {
      if (AppState.currentState !== 'active') return;
      void tarjeta.toca(estadoBurbuja(), diaDelAnuncio()).then((si) => {
        if (vivo) setSale(si);
      });
    };
    mirar();
    const reloj = setInterval(mirar, MIRAR_MS);
    const alVolver = AppState.addEventListener('change', mirar);
    return () => {
      vivo = false;
      clearInterval(reloj);
      alVolver.remove();
    };
  }, [conectado]);
  useEffect(() => {
    if (!sale || !conectado || tapada) return;
    let vivo = true;
    const ver = () => {
      if (AppState.currentState !== 'active') return;
      caja.current?.measureInWindow((_x, y, _ancho, alto) => {
        if (!vivo || !estaALaVista({ y, alto, altoVentana: Dimensions.get('window').height }))
          return;
        clearInterval(reloj);
        void tarjeta.vista(diaDelAnuncio()).then((si) => {
          if (vivo && !si) setSale(false);
        });
      });
    };
    const reloj = setInterval(ver, VER_MS);
    return () => {
      vivo = false;
      clearInterval(reloj);
    };
  }, [sale, conectado, tapada]);
  if (!sale || !conectado) return null;
  const cerrar = () => {
    setSale(false);
    void tarjeta.cerrar();
  };
  return (
    <View ref={caja} collapsable={false} testID="burbuja-permiso" style={[e.tarjeta, { gap: 12 }]}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        <Icono nombre="ellipse-outline" tamano={24} color={C.secundario} />
        <Text style={{ flex: 1, fontWeight: '800', fontSize: 16, lineHeight: 22 }}>{t.titulo}</Text>
        <Pressable
          onPress={cerrar}
          accessibilityRole="button"
          accessibilityLabel={t.cerrar}
          hitSlop={12}
          testID="burbuja-permiso-cerrar"
        >
          <Icono nombre="close" tamano={22} color="#666B73" />
        </Pressable>
      </View>
      <Text style={{ color: '#666B73', lineHeight: 20 }}>{t.texto}</Text>
      <Boton
        texto={t.activar}
        alTocar={() => {
          pedirPermisoBurbuja();
          cerrar();
        }}
        testID="burbuja-permiso-activar"
      />
    </View>
  );
}

import { useState } from 'react';
import { Image, Linking, Pressable, View, type ImageSourcePropType } from 'react-native';
import { REDES_SOCIALES, TEXTOS_REDES, enIdioma, type RedSocial } from '@tumbite/compartido';
import { useSesion } from './sesion';
import { Text } from './diseno';
import { C } from './ui';
import facebook from '../assets/redes/facebook.png';
import instagram from '../assets/redes/instagram.png';
import tiktok from '../assets/redes/tiktok.png';
import youtube from '../assets/redes/youtube.png';

/** Los logotipos en un solo color; la fila los tiñe (gris de apoyo y, al tocar, color de la red). */
const DIBUJOS: Record<RedSocial['id'], ImageSourcePropType> = {
  facebook,
  instagram,
  tiktok,
  youtube,
};

/** En el fondo blanco de las apps el turquesa de TikTok no se ve: al tocar va su negro oficial. */
const colorAlTocar = (red: RedSocial) => (red.id === 'tiktok' ? '#101010' : red.color);

/**
 * C-REDES-SOCIALES (29 nov 2026, orden de Richard): «Síguenos en redes» con los cuatro íconos, la
 * misma fila en las tres apps, al final del menú de la cuenta y antes de «Cerrar sesión». Las
 * direcciones salen de la lista única REDES_SOCIALES; al tocar se abre la app de la red si está
 * instalada (enlace universal https) o el navegador si no. Cada ícono mide 48 × 48 al tacto.
 */
export function RedesSociales() {
  const { idioma } = useSesion();
  const t = enIdioma(TEXTOS_REDES, idioma);
  const [tocada, setTocada] = useState<string | null>(null);
  const redes = REDES_SOCIALES.filter((r) => r.url);
  if (redes.length === 0) return null;
  return (
    <View testID="redes-sociales" style={{ gap: 6 }}>
      <Text style={{ fontWeight: '700', fontSize: 15, color: C.texto }}>{t.siguenosEnRedes}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {redes.map((red) => (
          <Pressable
            key={red.id}
            testID={`red-${red.id}`}
            accessibilityRole="link"
            accessibilityLabel={t.abrirApp(red.nombre)}
            onPressIn={() => setTocada(red.id)}
            onPressOut={() => setTocada(null)}
            onPress={() => void Linking.openURL(red.url).catch(() => undefined)}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              borderWidth: 1,
              borderColor: '#E3E4E6',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Image
              source={DIBUJOS[red.id]}
              style={{
                width: 22,
                height: 22,
                tintColor: tocada === red.id ? colorAlTocar(red) : C.gris,
              }}
              accessibilityIgnoresInvertColors
            />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

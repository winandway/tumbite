import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Idioma } from '@tumbite/compartido';
import { Icono, Text } from './diseno';
import { Modal } from './Hoja';
import { useFotoPrivada } from './fotoPrivada';

/**
 * C-CAMIONES-GALERIA (26 dic 2026, orden de Richard por Gerencia: «como una especie de galería de los
 * camiones… hasta 10 fotos») — Venezuela, visible desde cualquier país. Fotos que se deslizan, con
 * «1 de 4», y la foto a pantalla completa. Solo baja la foto que se mira y sus vecinas: con datos
 * lentos, diez fotos a la vez no dejan ver ninguna.
 */
const T = {
  es: {
    de: (n: number, total: number) => `${n} de ${total}`,
    foto: (n: number, total: number) => `Foto ${n} de ${total}`,
    antes: 'Foto anterior',
    despues: 'Foto siguiente',
    cerrar: 'Cerrar',
    noCargo: 'No pudimos mostrar esta foto.',
  },
  en: {
    de: (n: number, total: number) => `${n} of ${total}`,
    foto: (n: number, total: number) => `Photo ${n} of ${total}`,
    antes: 'Previous photo',
    despues: 'Next photo',
    cerrar: 'Close',
    noCargo: 'We couldn’t show this photo.',
  },
};

/** En qué foto quedó la tira al deslizarla, sin salirse por los lados. */
export const fotoDeLaTira = (x: number, ancho: number, total: number): number =>
  ancho > 0 ? Math.min(Math.max(Math.round(x / ancho), 0), Math.max(total - 1, 0)) : 0;

function Foto({
  ruta,
  etiqueta,
  modo,
  idioma,
}: {
  ruta: string | null;
  etiqueta: string;
  modo: 'cover' | 'contain';
  idioma: Idioma;
}) {
  const uri = useFotoPrivada(ruta);
  if (uri)
    return (
      <Image
        source={{ uri }}
        accessibilityLabel={etiqueta}
        resizeMode={modo}
        style={{ width: '100%', height: '100%' }}
        accessibilityIgnoresInvertColors
      />
    );
  return ruta && uri === false ? (
    <Text style={{ color: modo === 'contain' ? '#FFFFFF' : '#666B73', padding: 16 }}>
      {T[idioma === 'en' ? 'en' : 'es'].noCargo}
    </Text>
  ) : null;
}

export function TiraDeFotos({
  fotos,
  alto,
  idioma,
  inicial = 0,
  completa = false,
  alTocar,
  testID,
}: {
  fotos: readonly string[];
  alto: number;
  idioma: Idioma;
  inicial?: number;
  /** A pantalla completa la foto se ve entera; en la ficha llena su espacio. */
  completa?: boolean;
  alTocar?: (n: number) => void;
  testID?: string;
}) {
  const t = T[idioma === 'en' ? 'en' : 'es'];
  const tira = useRef<ScrollView>(null);
  const [ancho, setAncho] = useState(0);
  const [en, setEn] = useState(inicial);
  const actual = Math.min(en, fotos.length - 1);
  // Al medir (o girar el teléfono) la tira queda en la foto que se estaba mirando.
  useEffect(() => {
    if (ancho) tira.current?.scrollTo({ x: actual * ancho, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambia el ancho
  }, [ancho]);
  const ir = (n: number) => {
    setEn(n);
    tira.current?.scrollTo({ x: n * ancho, animated: true });
  };
  const flecha = (paso: -1 | 1) => {
    const n = actual + paso;
    if (n < 0 || n >= fotos.length) return null;
    return (
      <Pressable
        onPress={() => ir(n)}
        accessibilityRole="button"
        accessibilityLabel={paso < 0 ? t.antes : t.despues}
        hitSlop={8}
        testID={`${testID}-${paso < 0 ? 'antes' : 'despues'}`}
        style={{
          position: 'absolute',
          top: alto / 2 - 17,
          ...(paso < 0 ? { left: 8 } : { right: 8 }),
          width: 34,
          height: 34,
          borderRadius: 17,
          backgroundColor: 'rgba(255,255,255,0.92)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icono nombre={paso < 0 ? 'chevron-back' : 'chevron-forward'} tamano={20} />
      </Pressable>
    );
  };
  return (
    <View
      testID={testID}
      style={{ width: '100%', height: alto }}
      onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
    >
      <ScrollView
        ref={tira}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => setEn(fotoDeLaTira(e.nativeEvent.contentOffset.x, ancho, fotos.length))}
      >
        {fotos.map((ruta, i) => (
          <Pressable
            key={ruta}
            disabled={!alTocar}
            onPress={() => alTocar?.(i)}
            accessibilityRole={alTocar ? 'imagebutton' : 'image'}
            accessibilityLabel={t.foto(i + 1, fotos.length)}
            testID={`${testID}-foto-${i + 1}`}
            style={{ width: ancho, height: alto, alignItems: 'center', justifyContent: 'center' }}
          >
            <Foto
              ruta={Math.abs(i - actual) <= 1 ? ruta : null}
              etiqueta={t.foto(i + 1, fotos.length)}
              modo={completa ? 'contain' : 'cover'}
              idioma={idioma}
            />
          </Pressable>
        ))}
      </ScrollView>
      {flecha(-1)}
      {flecha(1)}
      {fotos.length > 1 ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            right: 10,
            bottom: 10,
            backgroundColor: 'rgba(16,16,16,0.75)',
            borderRadius: 10,
            paddingVertical: 2,
            paddingHorizontal: 9,
          }}
        >
          <Text
            testID={`${testID}-cuenta`}
            style={{ color: '#FFFFFF', fontSize: 12, lineHeight: 18, fontWeight: '600' }}
          >
            {t.de(actual + 1, fotos.length)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Las fotos a pantalla completa, empezando por la que se tocó. `null` = cerrada. */
export function FotosEnGrande({
  fotos,
  abierta,
  idioma,
  alCerrar,
}: {
  fotos: readonly string[];
  abierta: number | null;
  idioma: Idioma;
  alCerrar: () => void;
}) {
  const { height } = useWindowDimensions();
  const arriba = Math.max(useSafeAreaInsets().top, 20);
  const t = T[idioma === 'en' ? 'en' : 'es'];
  return (
    <Modal
      visible={abierta !== null && fotos.length > 0}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={alCerrar}
      colorBarra="#000000"
      testID="fotos-en-grande"
    >
      <View style={{ flex: 1, backgroundColor: '#000000', justifyContent: 'center' }}>
        <TiraDeFotos
          fotos={fotos}
          alto={Math.round(height * 0.72)}
          idioma={idioma}
          inicial={abierta ?? 0}
          completa
          testID="fotos-grandes"
        />
        <Pressable
          onPress={alCerrar}
          accessibilityRole="button"
          accessibilityLabel={t.cerrar}
          hitSlop={10}
          testID="fotos-en-grande-cerrar"
          style={{
            position: 'absolute',
            top: arriba + 4,
            right: 14,
            width: 44,
            height: 44,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icono nombre="close" tamano={28} color="#FFFFFF" />
        </Pressable>
      </View>
    </Modal>
  );
}

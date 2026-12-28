import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Icono } from './diseno';
import { useFotoPrivada } from './fotoPrivada';
import { FotosEnGrande } from './Galeria';
import { useSesion } from './sesion';
import { COLOR, RADIO } from './tokens';

const ruta = (id: string) => `/datos/camiones/fotos-de-carga/${encodeURIComponent(id)}`;

/**
 * C-CAMIONES-ASISTENTE (Richard, 27 dic 2026) — Venezuela, visible desde cualquier país. Las fotos de lo
 * que lleva el cliente, en su app y en Driver. Son privadas: se piden con la sesión. Tocar una la abre
 * entera; con `quitar`, cada una lleva su botón para quitarla.
 */
export function FotosDeCarga({
  fotos,
  lado = 88,
  quitar,
  testID = 'camiones-fotos',
}: {
  fotos: readonly string[] | null | undefined;
  lado?: number;
  quitar?: { nombre: (n: number) => string; alTocar: (id: string) => void };
  testID?: string;
}) {
  const { idioma } = useSesion();
  const [abierta, setAbierta] = useState<number | null>(null);
  const en = idioma === 'en';
  if (!fotos?.length) return null;
  return (
    <View testID={testID} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {fotos.map((id, i) => (
        <View key={id}>
          <Pressable
            onPress={() => setAbierta(i)}
            accessibilityRole="button"
            accessibilityLabel={`${en ? 'Open photo' : 'Abrir la foto'} ${i + 1}`}
            testID={`${testID}-${i}`}
          >
            <Foto id={id} estilo={{ width: lado, height: lado, borderRadius: RADIO.m }} />
          </Pressable>
          {quitar ? (
            <Pressable
              onPress={() => quitar.alTocar(id)}
              accessibilityRole="button"
              accessibilityLabel={quitar.nombre(i + 1)}
              hitSlop={8}
              testID={`${testID}-quitar-${i}`}
              style={{
                position: 'absolute',
                top: 4,
                right: 4,
                width: 28,
                height: 28,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(16,16,16,0.75)',
              }}
            >
              <Icono nombre="close" tamano={16} color="#fff" />
            </Pressable>
          ) : null}
        </View>
      ))}
      <FotosEnGrande
        fotos={fotos.map(ruta)}
        abierta={abierta}
        idioma={idioma}
        alCerrar={() => setAbierta(null)}
      />
    </View>
  );
}

function Foto({ id, estilo }: { id: string; estilo: object }) {
  const uri = useFotoPrivada(ruta(id));
  return uri ? (
    <Image source={{ uri }} style={estilo} resizeMode="cover" />
  ) : (
    <View
      style={[
        estilo,
        { alignItems: 'center', justifyContent: 'center', backgroundColor: COLOR.superficie },
      ]}
    >
      {/* `false`: no cargó. Mientras llega queda el recuadro gris. */}
      {uri === false ? <Icono nombre="image-outline" tamano={24} color={COLOR.textoSuave} /> : null}
    </View>
  );
}

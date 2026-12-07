import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Boton, C, Icono, Text, almacenTelefono, e, useSesion } from '@tumbite/movil';
import {
  ENLACE_GOOGLE_MAPS,
  LLAVE_MAPA_SIN_SENAL,
  debeMostrarMapaSinSenal,
  textosMapaSinSenal,
} from './logica';

/** Los seis pasos de Google Maps con su número, y el botón que la abre. */
export function PasosMapaSinSenal() {
  const { idioma } = useSesion();
  const t = textosMapaSinSenal(idioma);
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: '#666B73', lineHeight: 20 }}>{t.texto}</Text>
      <View style={{ gap: 8 }}>
        {t.pasos.map((paso, n) => (
          <View key={paso} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: C.secundario,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>{n + 1}</Text>
            </View>
            <Text style={{ flex: 1, lineHeight: 22 }}>{paso}</Text>
          </View>
        ))}
      </View>
      <Boton
        texto={t.abrir}
        alTocar={() => void Linking.openURL(ENLACE_GOOGLE_MAPS).catch(() => undefined)}
        testID="mapa-sin-senal-abrir"
      />
    </View>
  );
}

/**
 * C-MAPA-SIN-SENAL (6 dic 2026, Gerencia) — todos los países. Al conectarse por primera vez: la
 * tarjeta que enseña a descargar el mapa de su zona en Google Maps. Se cierra con la X y no vuelve;
 * los mismos pasos quedan en Ayuda → «Mapa sin señal».
 */
export function TarjetaMapaSinSenal({ conectado }: { conectado: boolean }) {
  const { idioma } = useSesion();
  const t = textosMapaSinSenal(idioma);
  const [visto, setVisto] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    void Promise.resolve(almacenTelefono.leer(LLAVE_MAPA_SIN_SENAL))
      .then((x: string | null) => setVisto(x))
      .catch(() => setVisto(null));
  }, []);
  // Mientras no se leyó lo guardado, no se pinta (evita que asome y desaparezca).
  if (visto === undefined) return null;
  if (!debeMostrarMapaSinSenal({ conectado, visto })) return null;
  const cerrar = () => {
    setVisto('1');
    void Promise.resolve(almacenTelefono.guardar(LLAVE_MAPA_SIN_SENAL, '1')).catch(() => undefined);
  };
  return (
    <View testID="mapa-sin-senal" style={[e.tarjeta, { gap: 12 }]}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        <Icono nombre="map-outline" tamano={24} color={C.secundario} />
        <Text style={{ flex: 1, fontWeight: '800', fontSize: 16, lineHeight: 22 }}>{t.titulo}</Text>
        <Pressable
          onPress={cerrar}
          accessibilityRole="button"
          accessibilityLabel={t.cerrar}
          hitSlop={12}
          testID="mapa-sin-senal-cerrar"
        >
          <Icono nombre="close" tamano={22} color="#666B73" />
        </Pressable>
      </View>
      <PasosMapaSinSenal />
    </View>
  );
}

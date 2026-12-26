import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type Idioma, LARGO_PROBLEMA, useBorrador } from '@tumbite/compartido';
import {
  AnchoDriver,
  BotonDriver,
  COLOR,
  Campo,
  LETRA,
  Modal,
  RADIO,
  Text,
  alSalirTelefono,
  almacenTelefono,
  margenAbajoEnHoja,
  useSesion,
} from '@tumbite/movil';
import { type Fallo, LineaFallo, falloDe, useTextos } from './piezas';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. «Tengo un problema con este flete»: una casilla y «Enviar». Le
 * llega al equipo de soporte y no cambia el paso del flete.
 */
export function HojaProblema({
  acuerdoId,
  idioma,
  alCerrar,
  alEnviar,
}: {
  acuerdoId: string;
  idioma: Idioma;
  alCerrar: () => void;
  alEnviar: () => Promise<unknown>;
}) {
  const { api, usuario } = useSesion();
  const t = useTextos(idioma);
  const bordes = useSafeAreaInsets();
  const b = useBorrador({
    formulario: `camiones-problema-${acuerdoId}`,
    cuenta: usuario?.id,
    inicial: { texto: '' },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const [ocupado, setOcupado] = useState(false);
  const [corto, setCorto] = useState(false);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  async function enviar() {
    const texto = b.valores.texto.trim();
    if (texto.length < 3) {
      setCorto(true);
      return;
    }
    if (ocupado) return;
    setOcupado(true);
    setFallo(null);
    try {
      await api.pedir(
        'POST',
        `/datos/conductor/camiones/acuerdos/${encodeURIComponent(acuerdoId)}/problema`,
        { texto },
      );
      await b.limpiar();
      await alEnviar();
      alCerrar();
    } catch (x) {
      setFallo(falloDe(x, idioma));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <Modal
      transparent
      visible
      animationType="slide"
      onRequestClose={alCerrar}
      testID="camiones-hoja-problema"
    >
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(16,16,16,0.45)' }}>
        <View
          style={{
            backgroundColor: COLOR.blanco,
            borderTopLeftRadius: RADIO.hoja,
            borderTopRightRadius: RADIO.hoja,
            maxHeight: '90%',
            paddingBottom: margenAbajoEnHoja(bordes.bottom),
          }}
        >
          <ScrollView
            style={{ flexGrow: 0 }}
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled"
          >
            <AnchoDriver estilo={{ padding: 16, paddingTop: 20, gap: 12 }}>
              <Text accessibilityRole="header" style={LETRA.subtitulo}>
                {t.problema}
              </Text>
              <Campo
                etiqueta={t.problemaQue}
                value={b.valores.texto}
                onChangeText={(x) => {
                  setCorto(false);
                  b.cambiar('texto', x);
                }}
                maxLength={LARGO_PROBLEMA}
                multiline
                error={corto ? t.problemaCorto : undefined}
                testID="camiones-problema-texto"
              />
              <LineaFallo fallo={fallo} idioma={idioma} testID="camiones-problema-error" />
              <BotonDriver
                texto={t.problemaEnviar}
                alTocar={() => void enviar()}
                cargando={ocupado}
                testID="camiones-problema-enviar"
              />
              <BotonDriver
                variante="texto"
                texto={t.cerrar}
                alTocar={alCerrar}
                testID="camiones-problema-cerrar"
              />
            </AnchoDriver>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

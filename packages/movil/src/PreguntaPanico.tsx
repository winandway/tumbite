import { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import {
  type Idioma,
  PANICO_ESCALA_MS,
  TEXTOS_PREGUNTA_PANICO,
  enIdioma,
} from '@tumbite/compartido';
import { Modal } from './Hoja';
import { Text } from './diseno';
import { Boton } from './ui';

/**
 * C-PANICO-PREGUNTA (16 dic 2026, Richard por Gerencia: «debería haber un sistema automático que
 * pregunte si lo tocó por accidente o en verdad tiene un problema») — todos los países. Apenas la
 * persona toca el botón de pánico (pasajero en Divoox o conductor en Driver), la app abre esta
 * ventana: «Recibimos tu alerta. ¿Estás bien?» con «Fue sin querer, estoy bien» y «Necesito ayuda».
 * La respuesta llega al caso en el panel. Si en 2 minutos no contesta, la app lo avisa sola
 * («sin_respuesta») y el caso sube a rojo; si la app quedó cerrada, el panel lo sube igual al leer
 * su alarma (sin consultas nuevas por minuto).
 *
 * `responder` lo pone cada app con su ruta (pasajero o conductor).
 */
export type RespuestaDePanico = 'bien' | 'ayuda' | 'sin_respuesta';

export function PreguntaPanico({
  idioma,
  numero,
  responder,
  alCerrar,
}: {
  idioma: Idioma;
  /** El número de emergencias del país (el mismo que la app ya marcó). */
  numero: string;
  responder: (r: RespuestaDePanico) => Promise<unknown>;
  alCerrar: () => void;
}) {
  const t = enIdioma(TEXTOS_PREGUNTA_PANICO, idioma);
  const [paso, setPaso] = useState<'pregunta' | 'bien' | 'ayuda'>('pregunta');
  const [enviando, setEnviando] = useState(false);
  const [falla, setFalla] = useState(false);
  const contesto = useRef(false);
  // `responder` cambia en cada render de la pantalla: el reloj usa siempre el último sin reiniciarse.
  const responderActual = useRef(responder);
  useEffect(() => {
    responderActual.current = responder;
  }, [responder]);

  // Los 2 minutos: si no contestó, avisa solo (una vez) y la ventana queda abierta por si contesta.
  useEffect(() => {
    const reloj = setTimeout(() => {
      if (contesto.current) return;
      void responderActual
        .current('sin_respuesta')
        .catch((x: unknown) => console.warn('pánico: aviso de sin respuesta', x));
    }, PANICO_ESCALA_MS);
    return () => clearTimeout(reloj);
  }, []);

  async function contestar(r: 'bien' | 'ayuda') {
    setEnviando(true);
    setFalla(false);
    try {
      await responder(r);
      contesto.current = true;
      setPaso(r);
    } catch (x) {
      console.warn('pánico: respuesta', x);
      setFalla(true);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={alCerrar}
      testID="pregunta-panico"
    >
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <View
          style={{
            backgroundColor: '#fff',
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            padding: 20,
            paddingBottom: 32,
            gap: 12,
            width: '100%',
            maxWidth: 560,
            alignSelf: 'center',
          }}
        >
          {paso === 'pregunta' ? (
            <>
              <Text
                accessibilityRole="header"
                style={{ fontWeight: '700', fontSize: 21, color: '#101010' }}
              >
                {t.titulo}
              </Text>
              <Text style={{ color: '#101010', fontSize: 16, lineHeight: 22 }}>{t.cuerpo}</Text>
              <Boton
                texto={t.ayuda}
                tipo="principal"
                cargando={enviando}
                testID="panico-ayuda"
                alTocar={() => void contestar('ayuda')}
              />
              <Boton
                texto={t.bien}
                exito
                cargando={enviando}
                testID="panico-bien"
                alTocar={() => void contestar('bien')}
              />
              {falla ? (
                <Text testID="panico-falla" style={{ color: '#C20A1A', fontSize: 15 }}>
                  {t.error}
                </Text>
              ) : null}
            </>
          ) : (
            <>
              <Text
                testID={paso === 'bien' ? 'panico-gracias' : 'panico-en-camino'}
                style={{ fontWeight: '700', fontSize: 19, color: '#101010', lineHeight: 26 }}
              >
                {paso === 'bien' ? t.gracias : t.enCamino}
              </Text>
              {paso === 'ayuda' ? (
                <Boton
                  texto={`${t.llamar} · ${numero}`}
                  tipo="principal"
                  icono="call-outline"
                  testID="panico-llamar"
                  alTocar={() => void Linking.openURL(`tel:${numero}`)}
                />
              ) : null}
              <Boton texto={t.cerrar} secundario testID="panico-cerrar" alTocar={alCerrar} />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

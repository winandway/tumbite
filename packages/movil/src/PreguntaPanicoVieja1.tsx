import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import {
  type Idioma,
  PANICO_ESCALA_MS,
  TEXTOS_PREGUNTA_PANICO,
  enIdioma,
  textoLlamarAl,
} from '@tumbite/compartido';
import { Modal } from './Hoja';
import { Text } from './diseno';
import { abrirMarcador, useAvisoEmergencia } from './emergencia';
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
 * C-EMERGENCIA-LLAMA-PRIMERO (27 dic 2026): «Llamar al …» está a la vista desde el primer momento y no
 * depende de ninguna respuesta; «Necesito ayuda» abre el marcador en el mismo toque y avisa a la vez.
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
  const { sinAviso, avisar } = useAvisoEmergencia();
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

  function pedirAyuda() {
    abrirMarcador(numero);
    setFalla(false);
    setEnviando(true);
    void avisar(
      () => responderActual.current('ayuda'),
      () => {
        contesto.current = true;
        setPaso('ayuda');
      },
    ).then(() => setEnviando(false));
  }

  async function estoyBien() {
    setEnviando(true);
    setFalla(false);
    try {
      await responder('bien');
      contesto.current = true;
      setPaso('bien');
    } catch (x) {
      console.warn('pánico: respuesta', x);
      setFalla(true);
    } finally {
      setEnviando(false);
    }
  }

  const llamar = (
    <Boton
      texto={textoLlamarAl(numero, idioma)}
      secundario
      icono="call-outline"
      testID="panico-llamar"
      alTocar={() => abrirMarcador(numero)}
    />
  );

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
                alTocar={pedirAyuda}
              />
              {llamar}
              <Boton
                texto={t.bien}
                exito
                cargando={enviando}
                testID="panico-bien"
                alTocar={() => void estoyBien()}
              />
              {sinAviso || falla ? (
                <Text
                  accessibilityRole="alert"
                  testID="panico-falla"
                  style={{ color: '#C20A1A', fontSize: 15 }}
                >
                  {sinAviso ? t.sinAviso : t.error}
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
              {paso === 'ayuda' ? llamar : null}
              <Boton texto={t.cerrar} secundario testID="panico-cerrar" alTocar={alCerrar} />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

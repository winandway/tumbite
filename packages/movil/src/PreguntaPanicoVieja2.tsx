import { useContext, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import {
  type Idioma,
  PANICO_ESCALA_MS,
  TEXTOS_PREGUNTA_PANICO,
  enIdioma,
  textoLlamarAl,
} from '@tumbite/compartido';
import { Modal } from './Hoja';
import { Text } from './diseno';
import { TOPE_AVISO_MS, abrirMarcador, useAvisoEmergencia } from './emergencia';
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
 * Esos dos van FIJOS al pie; lo demás se desplaza por dentro, así en pantalla chica con letra grande nada
 * se sale por arriba. «Fue sin querer» no espera a un aviso de ayuda colgado.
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
  const [pidiendo, setPidiendo] = useState(false);
  const [diciendoBien, setDiciendoBien] = useState(false);
  const [falla, setFalla] = useState(false);
  const { sinAviso, avisar, dejarDeAvisar } = useAvisoEmergencia();
  const contesto = useRef(false);
  // Manda lo último que la persona tocó: cada «Necesito ayuda» deja vieja la respuesta «estoy bien» que
  // siguiera en camino, y un «estoy bien» confirmado deja vieja la ayuda que llegue tarde.
  const pedidasDeAyuda = useRef(0);
  const estaBien = useRef(false);
  const arriba = useContext(SafeAreaInsetsContext)?.top ?? 0;
  const lista = useRef<ScrollView>(null);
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

  // El aviso de que algo falló va de primero: si la persona había bajado, se le muestra.
  const conFalla = sinAviso || falla;
  useEffect(() => {
    if (conFalla) lista.current?.scrollTo({ y: 0, animated: false });
  }, [conFalla]);

  function pedirAyuda() {
    abrirMarcador(numero);
    pedidasDeAyuda.current += 1;
    setFalla(false);
    setDiciendoBien(false);
    setPidiendo(true);
    void avisar(
      () => responderActual.current('ayuda'),
      () => {
        if (estaBien.current) return;
        contesto.current = true;
        setPaso('ayuda');
      },
    ).then(() => setPidiendo(false));
  }

  async function estoyBien() {
    const pedidas = pedidasDeAyuda.current;
    const sigueValiendo = () => pedidas === pedidasDeAyuda.current;
    const noSalio = () => {
      if (!sigueValiendo() || estaBien.current) return;
      setFalla(true);
      setDiciendoBien(false);
    };
    setDiciendoBien(true);
    setFalla(false);
    // Un servidor que no contesta nunca no deja el botón ocupado.
    const reloj = setTimeout(noSalio, TOPE_AVISO_MS);
    try {
      await responder('bien');
      if (!sigueValiendo()) return;
      // Recién aquí se dejan de repetir los avisos de ayuda: si «estoy bien» falla, la ayuda sigue.
      estaBien.current = true;
      contesto.current = true;
      dejarDeAvisar();
      setPaso('bien');
    } catch (x) {
      console.warn('pánico: respuesta', x);
      noSalio();
    } finally {
      clearTimeout(reloj);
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
      <View
        style={{
          flex: 1,
          justifyContent: 'flex-end',
          backgroundColor: 'rgba(0,0,0,0.5)',
          paddingTop: arriba + 8,
        }}
      >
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
            flexShrink: 1,
          }}
        >
          {/* Lo que puede crecer se encoge y se desplaza; lo del pie nunca. */}
          <ScrollView
            ref={lista}
            testID="panico-desplaza"
            persistentScrollbar
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={{ gap: 12 }}
          >
            {paso === 'pregunta' ? (
              <>
                {conFalla ? (
                  <Text
                    accessibilityRole="alert"
                    testID="panico-falla"
                    style={{ color: '#C20A1A', fontSize: 15 }}
                  >
                    {sinAviso ? t.sinAviso : t.error}
                  </Text>
                ) : null}
                <Text
                  accessibilityRole="header"
                  style={{ fontWeight: '700', fontSize: 21, color: '#101010' }}
                >
                  {t.titulo}
                </Text>
                <Text style={{ color: '#101010', fontSize: 16, lineHeight: 22 }}>{t.cuerpo}</Text>
                <Boton
                  texto={t.bien}
                  exito
                  cargando={diciendoBien}
                  testID="panico-bien"
                  alTocar={() => void estoyBien()}
                />
              </>
            ) : (
              <Text
                testID={paso === 'bien' ? 'panico-gracias' : 'panico-en-camino'}
                style={{ fontWeight: '700', fontSize: 19, color: '#101010', lineHeight: 26 }}
              >
                {paso === 'bien' ? t.gracias : t.enCamino}
              </Text>
            )}
          </ScrollView>
          <View testID="panico-pie" style={{ gap: 12, flexShrink: 0 }}>
            {paso === 'pregunta' ? (
              <Boton
                texto={t.ayuda}
                tipo="principal"
                cargando={pidiendo}
                testID="panico-ayuda"
                alTocar={pedirAyuda}
              />
            ) : null}
            {paso === 'bien' ? null : llamar}
            {paso === 'pregunta' ? null : (
              <Boton texto={t.cerrar} secundario testID="panico-cerrar" alTocar={alCerrar} />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

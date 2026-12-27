import { useContext, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import {
  ErrorApi,
  type Idioma,
  PANICO_ESCALA_MS,
  TEXTOS_PREGUNTA_PANICO,
  enIdioma,
  textoLlamarAl,
} from '@tumbite/compartido';
import { Modal } from './Hoja';
import { Icono, Text } from './diseno';
import { PAUSA_AVISO_MS, TOPE_AVISO_MS, abrirMarcador, useAvisoEmergencia } from './emergencia';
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

/** Entre una ronda y otra de «Necesito ayuda» sin confirmar: 2, 4, 8… hasta 30 segundos. */
const PAUSA_MAXIMA_AYUDA_MS = 30_000;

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
  // Manda lo ÚLTIMO que la persona tocó, y el servidor guarda lo último que le LLEGA: con mala red no es
  // lo mismo. Un «estoy bien» que quedó viejo puede llegar después de la ayuda y pintar el caso de verde.
  // Por eso, cuando uno termina (llegue o falle), la ayuda se vuelve a mandar hasta que se confirme.
  const quiere = useRef<'nada' | 'bien' | 'ayuda'>('nada');
  const quiereAhora = () => quiere.current;
  const toque = useRef(0);
  const huboBien = useRef(false);
  const huboAyuda = useRef(false);
  const estaBien = useRef(false);
  const vuelta = useRef(0);
  const [sinConfirmar, setSinConfirmar] = useState(false);
  const arriba = useContext(SafeAreaInsetsContext)?.top ?? 0;
  const lista = useRef<ScrollView>(null);
  // Cuánto queda sin ver hacia abajo: en pantalla chica «Fue sin querer» puede quedar bajo el pliegue.
  const medidas = useRef({ vista: 0, total: 0, y: 0 });
  const [hayMas, setHayMas] = useState(false);
  const medir = (m: Partial<typeof medidas.current>) => {
    const v = Object.assign(medidas.current, m);
    setHayMas(v.vista > 0 && v.total - v.vista - v.y > 8);
  };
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
  const noAviso = sinAviso || sinConfirmar;
  const conFalla = noAviso || falla;
  useEffect(() => {
    if (conFalla) lista.current?.scrollTo({ y: 0, animated: false });
  }, [conFalla]);

  /** Avisa de la ayuda. Si algún «estoy bien» salió antes, no se rinde hasta que el servidor confirme. */
  function avisarAyuda() {
    const mia = ++vuelta.current;
    const vigente = () => mia === vuelta.current && !estaBien.current;
    const ronda = (pausa: number) => {
      if (!vigente()) return;
      let sinRemedio = false;
      void avisar(
        () =>
          responderActual.current('ayuda').catch((x: unknown) => {
            // El caso ya no existe o la sesión terminó: repetir no lo arregla.
            sinRemedio =
              x instanceof ErrorApi &&
              x.estado >= 400 &&
              x.estado < 500 &&
              ![408, 429].includes(x.estado);
            throw x;
          }),
        () => {
          if (estaBien.current) return;
          contesto.current = true;
          setPaso('ayuda');
        },
      ).then((llego) => {
        if (!vigente()) return;
        setPidiendo(false);
        setSinConfirmar(!llego);
        if (!llego && huboBien.current && !sinRemedio)
          setTimeout(() => ronda(Math.min(pausa * 2, PAUSA_MAXIMA_AYUDA_MS)), pausa);
      });
    };
    ronda(PAUSA_AVISO_MS);
  }

  function pedirAyuda() {
    abrirMarcador(numero);
    toque.current += 1;
    quiere.current = 'ayuda';
    huboAyuda.current = true;
    setFalla(false);
    setSinConfirmar(false);
    setDiciendoBien(false);
    setPidiendo(true);
    avisarAyuda();
  }

  async function estoyBien() {
    const mio = ++toque.current;
    quiere.current = 'bien';
    huboBien.current = true;
    const noSalio = () => {
      if (mio !== toque.current || estaBien.current) return;
      setFalla(true);
      setDiciendoBien(false);
    };
    setDiciendoBien(true);
    setFalla(false);
    // Un servidor que no contesta nunca no deja el botón ocupado.
    const reloj = setTimeout(noSalio, TOPE_AVISO_MS);
    let llego = false;
    try {
      await responder('bien');
      llego = true;
    } catch (x) {
      console.warn('pánico: respuesta', x);
      noSalio();
    }
    clearTimeout(reloj);
    if (estaBien.current) return;
    if (llego && quiereAhora() !== 'ayuda') {
      // Recién aquí se dejan de repetir los avisos de ayuda: si «estoy bien» falla, la ayuda sigue.
      estaBien.current = true;
      contesto.current = true;
      dejarDeAvisar();
      setPaso('bien');
      return;
    }
    // Hay otro «estoy bien» más nuevo en camino: ese decide.
    if (quiereAhora() === 'bien' && mio !== toque.current) return;
    // Este quedó viejo, o falló sin saber si el servidor lo guardó: la ayuda pedida va otra vez, de última.
    if (huboAyuda.current) {
      quiere.current = 'ayuda';
      avisarAyuda();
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
            scrollEventThrottle={50}
            onLayout={(x) => medir({ vista: x.nativeEvent.layout.height })}
            onContentSizeChange={(_, alto) => medir({ total: alto })}
            onScroll={(x) => medir({ y: x.nativeEvent.contentOffset.y })}
          >
            {paso === 'pregunta' ? (
              <>
                {conFalla ? (
                  <Text
                    accessibilityRole="alert"
                    testID="panico-falla"
                    style={{ color: '#C20A1A', fontSize: 15 }}
                  >
                    {noAviso ? t.sinAviso : t.error}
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
                {paso === 'bien' ? t.gracias : sinConfirmar ? t.sinAviso : t.enCamino}
              </Text>
            )}
          </ScrollView>
          {/* Si «Fue sin querer» quedó bajo el pliegue, se dice que está ahí; tocarlo solo baja. */}
          {hayMas && paso === 'pregunta' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.bien}
              testID="panico-hay-mas"
              onPress={() => lista.current?.scrollToEnd({ animated: true })}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                minHeight: 44,
                flexShrink: 0,
              }}
            >
              <Icono nombre="chevron-down" tamano={18} color="#101010" />
              <Text style={{ color: '#101010', fontSize: 15, fontWeight: '600', flexShrink: 1 }}>
                {t.bien}
              </Text>
            </Pressable>
          ) : null}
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
            {llamar}
            {paso === 'pregunta' ? null : (
              <Boton texto={t.cerrar} secundario testID="panico-cerrar" alTocar={alCerrar} />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

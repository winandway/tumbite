import { useState } from 'react';
import { Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Api, ErrorApi, type Idioma, versionAvisoIa } from '@tumbite/compartido';
import { Boton, COLOR, FUENTE, Icono, Text } from '@tumbite/movil';
import { ContenidoDetalleAvisoIa } from './DetalleAvisoIa';
import { IconoDocumentoFeliz } from './IconoDocumentoFeliz';
import { plataformaAviso, textosAvisoIa } from './textosAvisoIa';

/**
 * C-AVISO-IA-UNICO (21 nov 2026) y C-AVISO-IA-AMIGABLE (12 dic 2026, orden de Richard por Gerencia:
 * «el diseño que tenemos para aceptar asusta… una cosa larga de puras letras»). La pantalla del aviso
 * de IA, antes de la primera foto y del permiso de cámara, como la resuelven las apps grandes:
 *  - arriba, la pantalla normal del paso: la marca, una frase corta y positiva y tres renglones;
 *  - abajo, UNA casilla sin marcar, con una línea que dice qué se comparte y con quién, y «Leer más»
 *    que abre el texto completo del dictamen (sin cambiar una palabra) dentro de la app;
 *  - «Siguiente», apagado hasta marcar la casilla, y «Prefiero que lo revise una persona» en las tres
 *    plataformas (decir que no no castiga: sus fotos las revisa una persona).
 * El texto completo NUNCA va en la cara de esta pantalla (candado en logica.test.ts).
 */
export function AvisoIa({
  api,
  idioma,
  alListo,
  plataforma = plataformaAviso(Platform.OS),
  desde = 'aviso',
}: {
  /** «perfil» cuando se abre desde «Dar el permiso» del perfil (el mismo aviso, la misma casilla). */
  desde?: 'aviso' | 'perfil';
  api: Api;
  idioma: Idioma;
  alListo: (acepto: boolean) => void | Promise<unknown>;
  /** Solo para las pruebas: la plataforma real sale de `Platform.OS`. */
  plataforma?: 'ios' | 'android' | 'web';
}) {
  const t = textosAvisoIa(idioma, plataforma);
  const [marcada, setMarcada] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [detalle, setDetalle] = useState(false);
  // Condición del dictamen del 12 dic 2026: como la línea se ve cortada, el primer toque a la casilla
  // (sin haber abierto «Leer más») abre la hoja con la frase completa y NO marca nada; se acepta ahí.
  const [leido, setLeido] = useState(false);
  const tocarCasilla = () => {
    setError('');
    if (!marcada && !leido) setDetalle(true);
    else setMarcada((x) => !x);
  };
  const [error, setError] = useState('');
  // En pantallas bajas (360×568) todo se aprieta para que la casilla y «Siguiente» se vean sin deslizar.
  const baja = useWindowDimensions().height < 700;

  async function contestar(acepto: boolean) {
    if (ocupado) return;
    if (acepto && !marcada) {
      if (leido) setError(t.falta);
      else setDetalle(true);
      return;
    }
    setOcupado(true);
    setError('');
    try {
      await api.pedir('POST', '/datos/conductor/aviso-ia', {
        acepto,
        plataforma,
        desde,
        aviso: versionAvisoIa(plataforma),
      });
      await alListo(acepto);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }

  // «Leer más» se dibuja en el lugar del paso, no en otra ventana (C-NUNCA-EN-BLANCO).
  if (detalle)
    return (
      <ContenidoDetalleAvisoIa
        idioma={idioma}
        plataforma={plataforma}
        alCerrar={() => setDetalle(false)}
        alAceptar={() => {
          setLeido(true);
          setMarcada(true);
          setError('');
          setDetalle(false);
        }}
        alPersona={() => {
          setDetalle(false);
          void contestar(false);
        }}
      />
    );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} testID="aviso-ia">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 24, paddingBottom: 8, gap: baja ? 12 : 20 }}
      >
        <View style={{ marginTop: baja ? 0 : 24 }}>
          <IconoDocumentoFeliz lado={baja ? 76 : 112} />
        </View>
        <View style={{ gap: 8 }}>
          <Text
            accessibilityRole="header"
            style={{
              fontFamily: FUENTE.titulo,
              fontSize: baja ? 22 : 26,
              lineHeight: baja ? 27 : 32,
              textAlign: 'center',
            }}
          >
            {t.titulo}
          </Text>
          <Text
            style={{ fontSize: 16, lineHeight: 23, color: COLOR.textoSuave, textAlign: 'center' }}
            testID="aviso-ia-subtitulo"
          >
            {t.subtitulo}
          </Text>
        </View>
        <View style={{ gap: baja ? 8 : 14, paddingHorizontal: 4 }}>
          {t.puntos.map((p, i) => (
            <View key={p} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: COLOR.superficie,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icono
                  nombre={
                    i === 0 ? 'document-text-outline' : i === 1 ? 'happy-outline' : 'people-outline'
                  }
                  tamano={19}
                  color={COLOR.texto}
                />
              </View>
              <Text style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>{p}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
      {/* Abajo y fijo, como en las apps grandes: la casilla chica, «Siguiente» y la salida. */}
      <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: 8, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: marcada }}
            accessibilityLabel={t.casillaCorta}
            hitSlop={10}
            onPress={tocarCasilla}
            testID="aviso-ia-casilla"
            style={{
              width: 18,
              height: 18,
              borderRadius: 4,
              borderWidth: 2,
              borderColor: marcada ? COLOR.exito : '#6B7078',
              backgroundColor: marcada ? COLOR.exito : '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
              marginTop: 1,
            }}
          >
            {marcada ? <Icono nombre="checkmark" tamano={12} color="#FFFFFF" /> : null}
          </Pressable>
          {/* Pedido de Richard (12 dic 2026): la línea llega hasta «las fotos…» y sigue en «Leer más»,
              en letra chica y discreta. La casilla vale por el texto completo, que está a un toque. */}
          <Text style={{ flex: 1, fontSize: 12, lineHeight: 17, color: COLOR.textoTenue }}>
            <Text
              onPress={tocarCasilla}
              testID="aviso-ia-linea"
              style={{ fontSize: 12, lineHeight: 17, color: COLOR.textoTenue }}
            >
              {t.casillaVisible}{' '}
            </Text>
            <Text
              accessibilityRole="link"
              onPress={() => setDetalle(true)}
              testID="aviso-ia-leer-mas"
              style={{
                fontSize: 12,
                lineHeight: 17,
                fontWeight: '700',
                color: COLOR.textoSuave,
                textDecorationLine: 'underline',
              }}
            >
              {t.leerMas}
            </Text>
          </Text>
        </View>
        <View style={{ gap: 4 }}>
          <View
            // Apagado hasta marcar la casilla (no se acepta por omisión).
            style={{ opacity: marcada ? 1 : 0.45 }}
            accessibilityState={{ disabled: !marcada }}
            testID={marcada ? 'aviso-ia-boton-listo' : 'aviso-ia-boton-apagado'}
          >
            <Boton
              texto={t.siguiente}
              alTocar={() => void contestar(true)}
              cargando={ocupado}
              testID="aviso-ia-aceptar"
            />
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => void contestar(false)}
            disabled={ocupado}
            testID="aviso-ia-solo-persona"
            style={{ paddingVertical: baja ? 8 : 12, alignItems: 'center' }}
          >
            <Text style={{ fontSize: 15, fontWeight: '600', color: COLOR.textoSuave }}>
              {t.personaCorta}
            </Text>
          </Pressable>
        </View>
        {error ? (
          <Text accessibilityRole="alert" style={{ color: COLOR.error, textAlign: 'center' }}>
            {error}
          </Text>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

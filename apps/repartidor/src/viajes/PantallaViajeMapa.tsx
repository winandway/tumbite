import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ANCHO_MAXIMO_DRIVER,
  COLOR_TEXTO_DE_FONDO,
  DK,
  FUENTE,
  Icono,
  type NombreIcono,
  Text,
} from '@tumbite/movil';
import type { Maniobra } from './navegacionLogica';
import type { TextosMapaViaje } from './textosMapa';

/**
 * C-VIAJE-MAPA-COMPLETO (20 dic 2026, Richard; todos los países, Driver): las piezas de la pantalla
 * del viaje con el mapa a pantalla completa, como Uber Driver: el letrero negro de arriba (la próxima
 * vuelta y a dónde va), los botones redondos sobre el mapa, la hoja corta de abajo y la pantalla del
 * código con teclas grandes. Aquí no hay reglas del viaje: solo cómo se ve.
 */

const SOMBRA = {
  shadowColor: '#000',
  shadowOpacity: 0.22,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 8,
} as const;

const ICONO_MANIOBRA: Record<Maniobra['tipo'], NombreIcono> = {
  derecha: 'arrow-redo',
  izquierda: 'arrow-undo',
  recto: 'arrow-up',
  llegada: 'location',
};

/** El letrero negro de arriba: la próxima vuelta en grande y, debajo, a dónde va. */
export function LetreroViaje({
  maniobra,
  distancia,
  titulo,
  rotulo,
  lugar,
  calle,
  alMedir,
}: {
  /** La vuelta que sigue, o null si no hay línea por las calles (se muestra solo a dónde va). */
  maniobra: Maniobra['tipo'] | null;
  /** «250 m» hasta la vuelta, o lo que falta para llegar. */
  distancia: string | null;
  titulo: string;
  /** «Recoger en» / «Llevar a»; vacío cuando `lugar` ya lo dice («Recoger: San Félix · El Roble»). */
  rotulo: string;
  lugar: string;
  /** La calle, debajo, cuando `lugar` es el sector. */
  calle?: string | null;
  alMedir: (alto: number) => void;
}) {
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' }}
    >
      <View
        testID="viaje-letrero"
        accessible
        accessibilityRole="summary"
        accessibilityLabel={`${distancia ? `${distancia}. ` : ''}${titulo}. ${rotulo} ${lugar}`}
        onLayout={(ev) => alMedir(Math.round(ev.nativeEvent.layout.height) + 8)}
        style={{
          marginTop: 8,
          marginHorizontal: 12,
          alignSelf: 'stretch',
          maxWidth: ANCHO_MAXIMO_DRIVER - 24,
          backgroundColor: DK.negro,
          borderRadius: 18,
          paddingVertical: 12,
          paddingHorizontal: 14,
          ...SOMBRA,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icono nombre={ICONO_MANIOBRA[maniobra ?? 'llegada']} tamano={38} color={DK.blanco} />
          <View style={{ flex: 1 }}>
            {distancia ? (
              <Text
                testID="viaje-letrero-distancia"
                style={{
                  color: DK.blanco,
                  fontFamily: FUENTE.titulo,
                  fontSize: 28,
                  lineHeight: 32,
                }}
              >
                {distancia}
              </Text>
            ) : null}
            <Text
              testID="viaje-letrero-titulo"
              numberOfLines={2}
              style={{
                color: DK.blanco,
                fontFamily: FUENTE.tituloMedio,
                fontSize: 17,
                lineHeight: 22,
              }}
            >
              {titulo}
            </Text>
          </View>
        </View>
        <View
          style={{
            marginTop: 9,
            paddingTop: 8,
            borderTopWidth: 1,
            borderTopColor: 'rgba(255,255,255,0.16)',
            flexDirection: 'row',
            gap: 6,
          }}
        >
          {rotulo ? <Text style={{ color: '#C9CCD1', fontSize: 13.5 }}>{rotulo}</Text> : null}
          <View style={{ flex: 1 }}>
            <Text
              testID="viaje-letrero-lugar"
              numberOfLines={1}
              style={{ color: DK.blanco, fontFamily: FUENTE.textoFuerte, fontSize: 13.5 }}
            >
              {lugar}
            </Text>
            {calle ? (
              <Text numberOfLines={1} style={{ color: '#C9CCD1', fontSize: 12.5 }}>
                {calle}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * C-LOGO-DEL-MAPA-A-LA-VISTA: el mapa pinta su logo abajo a la izquierda, pegado a la hoja. Lo que vaya
 * en esa esquina sube esto, para no taparlo (lo piden las condiciones del mapa de Google).
 */
export const HUECO_LOGO_MAPA = 34;

/** Botón redondo blanco sobre el mapa (seguridad, centrar). 48 de lado: se toca sin mirar. */
export function BotonRedondoMapa({
  icono,
  etiqueta,
  alTocar,
  testID,
}: {
  icono: NombreIcono;
  etiqueta: string;
  alTocar: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      testID={testID}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: pressed ? '#F1F2F4' : DK.blanco,
        alignItems: 'center',
        justifyContent: 'center',
        ...SOMBRA,
      })}
    >
      <Icono nombre={icono} tamano={24} color={DK.negro} />
    </Pressable>
  );
}

/** «Navegar»: la píldora negra que abre Google Maps, Waze o Apple Maps con el punto. */
export function BotonNavegarMapa({ texto, alTocar }: { texto: string; alTocar: () => void }) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={texto}
      testID="viaje-navegar"
      style={({ pressed }) => ({
        height: 48,
        borderRadius: 24,
        paddingLeft: 14,
        paddingRight: 18,
        backgroundColor: pressed ? '#2A2A2A' : DK.negro,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        ...SOMBRA,
      })}
    >
      <Icono nombre="navigate" tamano={20} color={DK.blanco} />
      <Text
        numberOfLines={1}
        style={{ color: DK.blanco, fontFamily: FUENTE.tituloMedio, fontSize: 15, flexShrink: 1 }}
      >
        {texto}
      </Text>
    </Pressable>
  );
}

/** Botón redondo gris de la hoja (mensajes, llamar), con su globo de no leídos. */
export function BotonHojaViaje({
  icono,
  etiqueta,
  alTocar,
  globo = 0,
  testID,
}: {
  icono: NombreIcono;
  etiqueta: string;
  alTocar: () => void;
  globo?: number;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={globo > 0 ? `${etiqueta} (${globo})` : etiqueta}
      testID={testID}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 46,
        height: 46,
        borderRadius: 23,
        backgroundColor: pressed ? '#E4E6E9' : '#F1F2F4',
        alignItems: 'center',
        justifyContent: 'center',
      })}
    >
      <Icono nombre={icono} tamano={22} color={DK.negro} />
      {globo > 0 ? (
        <View
          style={{
            position: 'absolute',
            right: -2,
            top: -2,
            minWidth: 18,
            height: 18,
            borderRadius: 9,
            paddingHorizontal: 4,
            backgroundColor: DK.rojo,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: DK.blanco, fontFamily: FUENTE.titulo, fontSize: 11 }}>
            {globo > 9 ? '9+' : globo}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * La hoja de abajo. Corta: la rayita, el resumen (tiempo, a quién lleva, cuánto cobra) y la acción. Abierta: todos los detalles, desplazables. La acción queda siempre pegada
 * abajo. En tableta, centrada.
 */
export function HojaViaje({
  abierta,
  alAlternar,
  etiquetaAlternar,
  resumen,
  accion,
  children,
  alMedir,
}: {
  abierta: boolean;
  alAlternar: () => void;
  etiquetaAlternar: string;
  resumen: ReactNode;
  accion: ReactNode;
  children: ReactNode;
  alMedir: (alto: number) => void;
}) {
  const abajo = useSafeAreaInsets().bottom;
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        top: abierta ? 56 : undefined,
        alignItems: 'center',
        justifyContent: 'flex-end',
      }}
    >
      <View
        testID="viaje-hoja"
        onLayout={(ev) => alMedir(Math.round(ev.nativeEvent.layout.height))}
        style={{
          width: '100%',
          maxWidth: ANCHO_MAXIMO_DRIVER,
          flex: abierta ? 1 : undefined,
          backgroundColor: DK.blanco,
          borderTopLeftRadius: 22,
          borderTopRightRadius: 22,
          paddingHorizontal: 16,
          paddingBottom: Math.max(abajo, 12),
          shadowColor: '#000',
          shadowOpacity: 0.16,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: -4 },
          elevation: 14,
        }}
      >
        <Pressable
          onPress={alAlternar}
          accessibilityRole="button"
          accessibilityLabel={etiquetaAlternar}
          accessibilityState={{ expanded: abierta }}
          testID="viaje-hoja-asa"
          hitSlop={10}
          style={{ alignItems: 'center', paddingTop: 8, paddingBottom: 6, gap: 4 }}
        >
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: '#D5D8DC' }} />
          <Text style={{ color: DK.gris, fontFamily: FUENTE.textoFuerte, fontSize: 12.5 }}>
            {etiquetaAlternar}
          </Text>
        </Pressable>
        {resumen}
        <ScrollView
          testID="viaje-detalles"
          style={abierta ? { flex: 1 } : { height: 0 }}
          contentContainerStyle={{ gap: 12, paddingTop: 10, paddingBottom: 12 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={abierta}
        >
          {children}
        </ScrollView>
        {accion}
      </View>
    </View>
  );
}

/** La letra de cada número del código (el monto a cobrar nunca va más chico: C-PRECIO-PROTAGONISTA). */
export const LETRA_CODIGO = 32;

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'borrar'] as const;

/**
 * La pantalla del código, entera y con teclas grandes propias (el teclado del teléfono ya no tapa la
 * espera, el mapa ni el deslizador). Las cuatro casillas muestran lo escrito. En la web la casilla
 * también recibe el teclado de la computadora.
 */
export function PantallaCodigo({
  titulo,
  ayuda,
  valor,
  alCambiar,
  error,
  intentos,
  espera,
  testIDEntrada,
  etiquetaEntrada,
  alCerrar,
  accion,
  t,
  testID = 'codigo-a-la-vista',
}: {
  titulo: string;
  ayuda?: string;
  valor: string;
  alCambiar: (v: string) => void;
  error?: string | null;
  intentos?: string | null;
  /** «Espera gratis 1:45», si corre la espera. */
  espera?: string | null;
  testIDEntrada: string;
  etiquetaEntrada: string;
  alCerrar: () => void;
  /** El deslizador de «iniciar» o «entregar», cuando ya están los cuatro números. */
  accion: ReactNode;
  t: TextosMapaViaje;
  testID?: string;
}) {
  const margenes = useSafeAreaInsets();
  const limpio = (v: string) => v.replace(/\D/g, '').slice(0, 4);
  return (
    <View
      testID={testID}
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        backgroundColor: DK.blanco,
        alignItems: 'center',
      }}
    >
      <View
        style={{
          flex: 1,
          width: '100%',
          maxWidth: ANCHO_MAXIMO_DRIVER,
          paddingHorizontal: 20,
          paddingTop: 10,
          paddingBottom: Math.max(margenes.bottom, 14),
        }}
      >
        <Pressable
          onPress={alCerrar}
          accessibilityRole="button"
          accessibilityLabel={t.volverAlMapa}
          testID="codigo-cerrar"
          hitSlop={8}
          style={{
            alignSelf: 'flex-start',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            minHeight: 44,
          }}
        >
          <Icono nombre="chevron-back" tamano={22} color={DK.negro} />
          <Text
            style={{
              fontFamily: FUENTE.tituloMedio,
              fontSize: 15,
              color: DK.negro,
              flexShrink: 1,
            }}
          >
            {t.volverAlMapa}
          </Text>
        </Pressable>
        <Text
          accessibilityRole="header"
          testID={`${testID}-titulo`}
          style={{
            fontFamily: FUENTE.titulo,
            fontSize: 24,
            lineHeight: 30,
            color: DK.negro,
            marginTop: 6,
          }}
        >
          {titulo}
        </Text>
        {ayuda ? (
          <Text style={{ color: DK.gris, fontSize: 14.5, lineHeight: 20, marginTop: 4 }}>
            {ayuda}
          </Text>
        ) : null}
        <View style={{ marginTop: 18, alignItems: 'center' }}>
          <View>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              {[0, 1, 2, 3].map((i) => (
                <View
                  key={i}
                  style={{
                    width: 60,
                    flexShrink: 1,
                    height: 70,
                    borderRadius: 14,
                    borderWidth: 2,
                    borderColor: error ? DK.rojo : i === valor.length ? DK.negro : DK.borde,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    style={{ fontFamily: FUENTE.titulo, fontSize: LETRA_CODIGO, color: DK.negro }}
                  >
                    {valor.charAt(i)}
                  </Text>
                </View>
              ))}
            </View>
            {/* La casilla real, encima y transparente: en la web recibe el teclado; en el teléfono
                no abre el teclado del sistema (se escribe con las teclas de abajo). */}
            <TextInput
              placeholderTextColor={COLOR_TEXTO_DE_FONDO}
              testID={testIDEntrada}
              value={valor}
              onChangeText={(v) => alCambiar(limpio(v))}
              keyboardType="number-pad"
              maxLength={4}
              editable={Platform.OS === 'web'}
              showSoftInputOnFocus={false}
              pointerEvents={Platform.OS === 'web' ? 'auto' : 'none'}
              accessibilityLabel={etiquetaEntrada}
              caretHidden
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: 0,
                bottom: 0,
                opacity: 0,
                color: 'transparent',
                fontSize: 24,
              }}
            />
          </View>
        </View>
        <View style={{ minHeight: 44, marginTop: 10, alignItems: 'center', gap: 2 }}>
          {error ? (
            <Text
              accessibilityRole="alert"
              testID={`${testID}-error`}
              style={{
                color: DK.rojoOscuro,
                fontFamily: FUENTE.textoNegrita,
                fontSize: 14,
                textAlign: 'center',
              }}
            >
              {error}
            </Text>
          ) : null}
          {intentos ? (
            <Text
              testID={`${testID}-intentos`}
              style={{
                color: error ? DK.rojoOscuro : DK.gris,
                fontFamily: FUENTE.textoFuerte,
                fontSize: 13,
              }}
            >
              {intentos}
            </Text>
          ) : null}
          {espera ? (
            <Text testID="codigo-espera" style={{ color: DK.gris, fontSize: 13 }}>
              {espera}
            </Text>
          ) : null}
        </View>
        <View style={{ flex: 1, minHeight: 8 }} />
        {accion}
        <View
          style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10, marginHorizontal: -5 }}
        >
          {TECLAS.map((k) => (
            <View key={k || 'vacia'} style={{ width: '33.333%', padding: 5 }}>
              {k === '' ? null : (
                <Pressable
                  onPress={() =>
                    alCambiar(k === 'borrar' ? valor.slice(0, -1) : limpio(`${valor}${k}`))
                  }
                  accessibilityRole="button"
                  accessibilityLabel={k === 'borrar' ? t.borrar : t.digito(k)}
                  testID={`tecla-${k}`}
                  style={({ pressed }) => ({
                    height: 58,
                    borderRadius: 14,
                    backgroundColor: k === 'borrar' ? DK.blanco : pressed ? '#E4E6E9' : '#F1F2F4',
                    alignItems: 'center',
                    justifyContent: 'center',
                  })}
                >
                  {k === 'borrar' ? (
                    <Icono nombre="backspace-outline" tamano={28} color={DK.negro} />
                  ) : (
                    <Text style={{ fontFamily: FUENTE.tituloMedio, fontSize: 26, color: DK.negro }}>
                      {k}
                    </Text>
                  )}
                </Pressable>
              )}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

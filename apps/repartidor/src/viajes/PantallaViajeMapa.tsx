import { useColoresViaje } from './coloresViaje';
import { useMemo, useState, type ReactNode } from 'react';
import { PanResponder, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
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

/**
 * El letrero negro de arriba. C-LETRERO-COMPACTO (21 dic 2026, Richard tras manejar con la app: «el
 * banner negro… ocupa mucho espacio»; le gustó el de Google Maps, de dos renglones): cuánto falta y a
 * dónde va en un renglón, y la dirección en otro. Nada más: el mapa es lo que manda. Los minutos que
 * faltan van aquí arriba («¿por qué el tiempo no queda por acá?»), no en la hoja de abajo.
 */
export const ALTO_MAXIMO_LETRERO = 84;

export function LetreroViaje({
  maniobra,
  tiempo,
  distancia,
  titulo,
  rotulo,
  lugar,
  calle,
  alMedir,
}: {
  /** La vuelta que sigue, o null si no hay línea por las calles (se muestra solo a dónde va). */
  maniobra: Maniobra['tipo'] | null;
  /** «7 min» que faltan para llegar, cuando se sabe: va en grande y la distancia a su lado. */
  tiempo?: string | null;
  /** «250 m» hasta la vuelta, o lo que falta para llegar. */
  distancia: string | null;
  titulo: string;
  /** «Recoger en» / «Llevar a»; vacío cuando `lugar` ya lo dice («Recoger: San Félix · El Roble»). */
  rotulo: string;
  lugar: string;
  /** La calle, cuando `lugar` es el sector: va en el mismo renglón, después del sector. */
  calle?: string | null;
  alMedir: (alto: number) => void;
}) {
  const colores = useColoresViaje();
  const abajo = [rotulo, lugar, calle]
    .filter(Boolean)
    .join(' · ')
    .replace(/^(.*?:) · /, '$1 ');
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' }}
    >
      <View
        testID="viaje-letrero"
        accessible
        accessibilityRole="summary"
        accessibilityLabel={`${tiempo ? `${tiempo}. ` : ''}${distancia ? `${distancia}. ` : ''}${titulo}. ${abajo}`}
        onLayout={(ev) => alMedir(Math.round(ev.nativeEvent.layout.height) + 8)}
        style={{
          marginTop: 8,
          marginHorizontal: 12,
          alignSelf: 'stretch',
          maxWidth: ANCHO_MAXIMO_DRIVER - 24,
          maxHeight: ALTO_MAXIMO_LETRERO,
          backgroundColor: colores?.letrero ?? DK.negro,
          borderRadius: 16,
          paddingVertical: 9,
          paddingHorizontal: 14,
          ...SOMBRA,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icono nombre={ICONO_MANIOBRA[maniobra ?? 'llegada']} tamano={24} color={DK.blanco} />
          {tiempo ? (
            <Text
              testID="viaje-letrero-tiempo"
              style={{
                color: DK.blanco,
                fontFamily: FUENTE.titulo,
                fontSize: 22,
                lineHeight: 28,
              }}
            >
              {tiempo}
            </Text>
          ) : null}
          {distancia ? (
            <Text
              testID="viaje-letrero-distancia"
              style={
                tiempo
                  ? {
                      color: colores?.detalle ?? '#C9CCD1',
                      fontFamily: FUENTE.textoFuerte,
                      fontSize: 15,
                      lineHeight: 28,
                    }
                  : { color: DK.blanco, fontFamily: FUENTE.titulo, fontSize: 22, lineHeight: 28 }
              }
            >
              {distancia}
            </Text>
          ) : null}
          <Text
            testID="viaje-letrero-titulo"
            numberOfLines={1}
            style={{
              flex: 1,
              color: DK.blanco,
              fontFamily: FUENTE.tituloMedio,
              fontSize: 15.5,
              lineHeight: 28,
            }}
          >
            {titulo}
          </Text>
        </View>
        {abajo ? (
          <Text
            testID="viaje-letrero-lugar"
            numberOfLines={1}
            style={{
              color: colores?.detalle ?? '#C9CCD1',
              fontSize: 13.5,
              lineHeight: 19,
              marginTop: 1,
            }}
          >
            {abajo}
          </Text>
        ) : null}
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
  globo = 0,
  testID,
}: {
  icono: NombreIcono;
  etiqueta: string;
  alTocar: () => void;
  /** Lo que no ha leído (el chat): un número rojo en la esquina. */
  globo?: number;
  testID?: string;
}) {
  const colores = useColoresViaje();
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={globo > 0 ? `${etiqueta} (${globo})` : etiqueta}
      testID={testID}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: pressed ? (colores?.puntero ?? '#F1F2F4') : (colores?.boton ?? DK.blanco),
        alignItems: 'center',
        justifyContent: 'center',
        ...SOMBRA,
      })}
    >
      <Icono nombre={icono} tamano={24} color={colores ? DK.blanco : DK.negro} />
      {globo > 0 ? (
        <View
          style={{
            position: 'absolute',
            right: -2,
            top: -2,
            minWidth: 20,
            height: 20,
            borderRadius: 10,
            paddingHorizontal: 5,
            backgroundColor: DK.rojo,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: DK.blanco, fontSize: 12, fontWeight: '800' }}>
            {globo > 9 ? '9+' : globo}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** «Navegar»: la píldora negra que abre Google Maps, Waze o Apple Maps con el punto. */
export function BotonNavegarMapa({ texto, alTocar }: { texto: string; alTocar: () => void }) {
  const colores = useColoresViaje();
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
        backgroundColor: pressed ? (colores?.puntero ?? '#2A2A2A') : (colores?.boton ?? DK.negro),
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
/** Cuánto hay que arrastrar el asa para que cuente (puntos de pantalla). */
const PUNTOS_DE_DEDO = 24;

export function HojaViaje({
  abierta,
  altoMaximo,
  alAlternar,
  etiquetaAlternar,
  resumen,
  accion,
  children,
  alMedir,
}: {
  abierta: boolean;
  /** C-ESCUDO-LIBRE: el tope de la hoja corta; lo que no cabe del resumen se desliza. */
  altoMaximo?: number;
  alAlternar: () => void;
  etiquetaAlternar: string;
  resumen: ReactNode;
  accion: ReactNode;
  children: ReactNode;
  alMedir: (alto: number) => void;
}) {
  const abajo = useSafeAreaInsets().bottom;
  const relleno = Math.max(abajo, 12);
  // C-ESCUDO-LIBRE: el asa y el botón de la acción, con su alto real, caben siempre enteros.
  const [altoAsa, setAltoAsa] = useState(0);
  const [altoAccion, setAltoAccion] = useState(0);
  const tope =
    altoMaximo == null ? undefined : Math.max(altoMaximo, altoAsa + altoAccion + relleno);
  // C-HOJA-SE-DESLIZA (21 dic 2026, Richard: «eso se puede ocultar con el dedo deslizándolo hacia
  // abajo o subiéndolo»): el asa también se arrastra; hacia arriba abre los detalles, hacia abajo
  // vuelve al mapa. El toque sigue funcionando.
  const arrastre = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          Math.abs(g.dy) > 10 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderRelease: (_e, g) => {
          if ((g.dy < -PUNTOS_DE_DEDO && !abierta) || (g.dy > PUNTOS_DE_DEDO && abierta))
            alAlternar();
        },
      }),
    [abierta, alAlternar],
  );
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
          maxHeight: abierta ? undefined : tope,
          backgroundColor: DK.blanco,
          borderTopLeftRadius: 22,
          borderTopRightRadius: 22,
          paddingHorizontal: 16,
          paddingBottom: relleno,
          shadowColor: '#000',
          shadowOpacity: 0.16,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: -4 },
          elevation: 14,
        }}
      >
        <View
          {...arrastre.panHandlers}
          onLayout={(ev) => setAltoAsa(Math.ceil(ev.nativeEvent.layout.height))}
        >
          <Pressable
            onPress={alAlternar}
            accessibilityRole="button"
            accessibilityLabel={etiquetaAlternar}
            accessibilityState={{ expanded: abierta }}
            testID="viaje-hoja-asa"
            hitSlop={10}
            style={{ alignItems: 'center', paddingTop: 7, paddingBottom: 4, gap: 2 }}
          >
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: '#D5D8DC' }} />
            <Text style={{ color: DK.gris, fontFamily: FUENTE.textoFuerte, fontSize: 12 }}>
              {etiquetaAlternar}
            </Text>
          </Pressable>
        </View>
        {/* Los 4 de margen y relleno se anulan: dejan sitio al globo rojo, que sobresale del botón. */}
        <ScrollView
          testID="viaje-resumen"
          scrollEnabled={!abierta}
          bounces={false}
          style={{ flexGrow: 0, flexShrink: abierta ? 0 : 1, marginHorizontal: -4, marginTop: -4 }}
          contentContainerStyle={{ paddingHorizontal: 4, paddingTop: 4 }}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          {resumen}
        </ScrollView>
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
        {/* Fuera de lo que se desliza: siempre a la vista. */}
        <View
          testID="viaje-accion"
          style={{ flexShrink: 0 }}
          onLayout={(ev) => setAltoAccion(Math.ceil(ev.nativeEvent.layout.height))}
        >
          {accion}
        </View>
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

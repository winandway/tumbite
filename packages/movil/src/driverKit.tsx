import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Platform,
  PanResponder,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Icono, Text, type NombreIcono } from './diseno';
import { useReducirMovimiento } from './movimiento';
import { FUENTE } from './tokens';
import { vibrarLigero } from './vibrarLigero';

/**
 * C-REDISENO-DRIVER (24 nov 2026, borrador aprobado por Richard; todos los países). Las piezas ÚNICAS
 * del rediseño de Divoox Driver, calcadas del borrador (progreso/rediseno-driver): el mapa a pantalla
 * completa con una hoja blanca abajo, botones redondos que flotan sobre el mapa, la píldora negra de
 * lo ganado hoy, la oferta con su etiqueta de servicio (envíos en azul petróleo), la barra de tres
 * pasos del viaje, las filas de la cuenta y la barra de abajo de cuatro lugares.
 *
 * Colores Divoox (rojo #F20D20, acento #C20A1A, negro #101010, gris #666B73) y el verde de lo ganado.
 * Poppins en titulares y cifras, Montserrat en el texto. Sin franjas de color, sin degradados, sin
 * emojis. En tableta el contenido no se estira: `AnchoDriver` lo deja en una columna de 600 px.
 */
export const DK = {
  rojo: '#F20D20',
  rojoOscuro: '#C20A1A',
  negro: '#101010',
  gris: '#666B73',
  gris2: '#9A9EA5',
  borde: '#E2E4E8',
  bordeOscuro: '#2A2A2A',
  fondo: '#F6F6F6',
  verde: '#0D7A3A',
  verdeSuave: '#E6F2EA',
  ambar: '#8A5A00',
  ambarSuave: '#FFF4DC',
  petroleo: '#1F4D69',
  petroleoSuave: '#E5EEF3',
  petroleoBorde: '#C5D6E0',
  blanco: '#FFFFFF',
} as const;

/** Ancho máximo del contenido en tableta (nada estirado de borde a borde). */
export const ANCHO_MAXIMO_DRIVER = 600;

const titulo = (tamano: number, peso: '600' | '700' = '600') => ({
  fontFamily: peso === '700' ? FUENTE.titulo : FUENTE.tituloMedio,
  fontSize: tamano,
  color: DK.negro,
});

/** Columna centrada: en el celular ocupa todo; en tableta se queda en 600 px. */
export function AnchoDriver({
  children,
  estilo,
}: {
  children: ReactNode;
  estilo?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ width: '100%', maxWidth: ANCHO_MAXIMO_DRIVER, alignSelf: 'center' }, estilo]}>
      {children}
    </View>
  );
}

/**
 * La hoja blanca de abajo, sobre el mapa: esquinas de 20, sombra suave, la rayita para arrastrar y lo
 * de adentro desplazable si no cabe. En tableta, centrada y con su ancho máximo.
 *
 * C-INICIO-MAPA-PROTAGONISTA (14 dic 2026, Richard por Gerencia; como Uber Driver y DiDi): con
 * `altoPlegado` la hoja nace PLEGADA a ese alto (el mapa queda a la vista) y se sube arrastrando la
 * rayita hacia arriba o tocándola («Ver más»); hacia abajo, o otro toque, se vuelve a plegar. Lo de
 * adentro se desplaza igual en los dos estados: nada queda fuera de alcance.
 */
export function HojaDriver({
  children,
  testID,
  altoMaximo = '62%',
  altoPlegado,
  textosAsa,
  alCambiar,
}: {
  children: ReactNode;
  testID?: string;
  /** Avisa cuando la hoja se sube o se pliega (el Inicio esconde los botones de encima al subirla). */
  alCambiar?: (abierta: boolean) => void;
  altoMaximo?: `${number}%` | number;
  /** Alto de la hoja plegada (px). Sin él, la hoja no se pliega. */
  altoPlegado?: number;
  /** Lo que lee el lector de pantalla en la rayita: [plegada, abierta]. */
  textosAsa?: readonly [string, string];
}) {
  const [abierta, setAbiertaEstado] = useState(false);
  const avisar = useRef(alCambiar);
  useEffect(() => {
    avisar.current = alCambiar;
  });
  const setAbierta = (v: boolean | ((a: boolean) => boolean)) =>
    setAbiertaEstado((a) => {
      const nueva = typeof v === 'function' ? v(a) : v;
      if (nueva !== a) avisar.current?.(nueva);
      return nueva;
    });
  const plegable = altoPlegado != null;
  const plegada = plegable && !abierta;
  const [arrastre] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderRelease: (_e, g) => {
        if (g.dy < -24) setAbierta(true);
        else if (g.dy > 24) setAbierta(false);
      },
    }),
  );
  const rayita = (
    <View
      style={{
        width: 40,
        height: 4,
        borderRadius: 4,
        backgroundColor: '#D5D8DC',
        alignSelf: 'center',
      }}
    />
  );
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: DK.blanco,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        width: '100%',
        maxWidth: ANCHO_MAXIMO_DRIVER,
        alignSelf: 'center',
        maxHeight: plegada ? altoPlegado : altoMaximo,
        shadowColor: '#000',
        shadowOpacity: 0.12,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: -4 },
        elevation: 12,
      }}
    >
      {plegable ? (
        <Pressable
          {...arrastre.panHandlers}
          onPress={() => setAbierta((a) => !a)}
          accessibilityRole="button"
          accessibilityLabel={textosAsa ? textosAsa[abierta ? 1 : 0] : undefined}
          accessibilityState={{ expanded: abierta }}
          testID={testID ? `${testID}-asa` : undefined}
          hitSlop={{ top: 6, bottom: 6, left: 40, right: 40 }}
          style={{ paddingTop: 10, paddingBottom: 8, alignSelf: 'stretch' }}
        >
          {rayita}
        </Pressable>
      ) : (
        <View style={{ marginTop: 10, marginBottom: 8 }}>{rayita}</View>
      )}
      <ScrollView
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 18, gap: 12 }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </View>
  );
}

/** Botón redondo blanco de 44 que flota sobre el mapa (escudo, modo destino, navegar). */
export function BotonRedondoDriver({
  icono,
  etiqueta,
  alTocar,
  testID,
  tamano = 44,
  color = DK.negro,
}: {
  icono: NombreIcono;
  etiqueta: string;
  alTocar: () => void;
  testID?: string;
  /** C-INICIO-MAPA-PROTAGONISTA: los del Inicio miden 48 y van en azul. */
  tamano?: number;
  color?: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      testID={testID}
      hitSlop={4}
      style={({ pressed }) => ({
        width: tamano,
        height: tamano,
        borderRadius: tamano / 2,
        backgroundColor: DK.blanco,
        borderWidth: 1,
        borderColor: DK.borde,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOpacity: 0.12,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
        elevation: 4,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Icono nombre={icono} tamano={tamano > 44 ? 24 : 22} color={color} />
    </Pressable>
  );
}

/** La píldora negra de lo ganado hoy, arriba al centro del mapa. Un toque lleva a Ganancias. */
export function PildoraGanancias({
  monto,
  hoy,
  alTocar,
  testID = 'pildora-ganancias',
}: {
  monto: string;
  hoy: string;
  alTocar: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={`${monto} ${hoy}`}
      testID={testID}
      style={{
        backgroundColor: DK.negro,
        borderRadius: 999,
        paddingHorizontal: 18,
        paddingVertical: 9,
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 6,
        flexShrink: 1,
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
        elevation: 4,
      }}
    >
      <Text style={{ ...titulo(17), color: DK.blanco }}>{monto}</Text>
      <Text
        style={{ fontFamily: FUENTE.textoMedio, fontSize: 12, color: '#C9CBCF', flexShrink: 1 }}
      >
        {hoy}
      </Text>
    </Pressable>
  );
}

/** Fila flotante de arriba: izquierda, centro y derecha, respetando la isla y los bordes curvos. */
export function FlotanteDriver({
  izquierda,
  centro,
  derecha,
}: {
  izquierda?: ReactNode;
  centro?: ReactNode;
  derecha?: ReactNode;
}) {
  return (
    <View
      pointerEvents="box-none"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 12,
        paddingTop: 14,
        width: '100%',
        maxWidth: ANCHO_MAXIMO_DRIVER,
        alignSelf: 'center',
      }}
    >
      <View style={{ width: 44 }}>{izquierda}</View>
      <View style={{ flex: 1, alignItems: 'center' }} pointerEvents="box-none">
        {centro}
      </View>
      <View style={{ width: 44 }}>{derecha}</View>
    </View>
  );
}

export type VarianteBotonDriver = 'rojo' | 'negro' | 'petroleo' | 'borde' | 'texto';

/** Botón del rediseño: 52 de alto, esquina 12, Poppins 600. «rojo» solo para conectarse. */
export function BotonDriver({
  texto,
  alTocar,
  variante = 'negro',
  icono,
  deshabilitado,
  testID,
  grande,
}: {
  texto: string;
  alTocar: () => void;
  variante?: VarianteBotonDriver;
  icono?: NombreIcono;
  deshabilitado?: boolean;
  testID?: string;
  /** C-ACEPTAR-SIEMPRE-VISIBLE: el «Aceptar» de una oferta, más alto y con letra más grande (pulgar). */
  grande?: boolean;
}) {
  const fondo = deshabilitado
    ? '#E4E6E9'
    : variante === 'rojo'
      ? DK.rojo
      : variante === 'negro'
        ? DK.negro
        : variante === 'petroleo'
          ? DK.petroleo
          : DK.blanco;
  const tinta = deshabilitado
    ? '#8A8E94'
    : variante === 'borde'
      ? DK.negro
      : variante === 'texto'
        ? DK.gris
        : DK.blanco;
  return (
    <Pressable
      onPress={alTocar}
      disabled={deshabilitado}
      accessibilityRole="button"
      accessibilityLabel={texto}
      accessibilityState={{ disabled: Boolean(deshabilitado) }}
      testID={testID}
      style={({ pressed }) => ({
        minHeight: variante === 'texto' ? 40 : grande ? 60 : 52,
        borderRadius: grande ? 14 : 12,
        backgroundColor:
          pressed && variante === 'rojo' ? DK.rojoOscuro : variante === 'texto' ? undefined : fondo,
        borderWidth: variante === 'borde' ? 1 : 0,
        borderColor: DK.bordeOscuro,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 16,
        opacity: pressed && variante !== 'rojo' ? 0.85 : 1,
      })}
    >
      {icono ? <Icono nombre={icono} tamano={18} color={tinta} /> : null}
      <Text
        style={{
          fontFamily: FUENTE.tituloMedio,
          fontSize: variante === 'texto' ? 14.5 : grande ? 18.5 : 16.5,
          color: tinta,
          textAlign: 'center',
          flexShrink: 1,
        }}
      >
        {texto}
      </Text>
    </Pressable>
  );
}

/** El punto del estado: gris desconectado; verde que late conectado. */
function PuntoEstado({ vivo }: { vivo: boolean }) {
  const reducir = useReducirMovimiento();
  const [pulso] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!vivo || reducir) return;
    const bucle = Animated.loop(
      Animated.timing(pulso, {
        toValue: 1,
        duration: 1600,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    bucle.start();
    return () => bucle.stop();
  }, [vivo, reducir, pulso]);
  return (
    <View
      testID="driver-estado-punto"
      style={{ width: 10, height: 10, alignItems: 'center', justifyContent: 'center' }}
    >
      {vivo && !reducir ? (
        <Animated.View
          style={{
            position: 'absolute',
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: DI.verde,
            opacity: pulso.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
            transform: [
              { scale: pulso.interpolate({ inputRange: [0, 1], outputRange: [1, 2.8] }) },
            ],
          }}
        />
      ) : null}
      <View
        style={{
          width: 10,
          height: 10,
          borderRadius: 5,
          backgroundColor: vivo ? DI.verde : DI.gris,
        }}
      />
    </View>
  );
}

/**
 * El estado arriba de la hoja: el punto (verde con su halo conectado, gris desconectado), «Conectado» o
 * «Desconectado», el detalle debajo y, a la derecha, lo de hoy (tiempo en línea y viajes). C-INICIO-MAPA-
 * PROTAGONISTA: los colores de la propuesta final; desconectado, ni un verde (C-DESCONECTADO-TODO-GRIS).
 */
export function EstadoConexionDriver({
  conectado,
  titulo: tituloEstado,
  detalle,
  derecha,
  breve,
}: {
  conectado: boolean;
  /** Ya no cambia el dibujo (el detalle va entero); se acepta por compatibilidad. */
  buscando?: boolean;
  titulo: string;
  detalle?: string;
  /** Lo de hoy, a la derecha (una o dos líneas cortas). */
  derecha?: readonly string[];
  /** Poca altura (celular chico con letra grande): sin el detalle, para que quepa el deslizador. */
  breve?: boolean;
}) {
  return (
    <View
      testID={conectado ? 'driver-estado-conectado' : 'driver-estado-desconectado'}
      // Lo de hoy va a la derecha; si no cabe (pantalla chica o letra grande) pasa debajo, nunca
      // parte el título en dos.
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: 10,
        rowGap: 4,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          flexGrow: 1,
          flexShrink: 1,
          flexBasis: 190,
          minWidth: 0,
        }}
      >
        <PuntoEstado vivo={conectado} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            accessibilityRole="header"
            numberOfLines={2}
            style={{
              fontFamily: FUENTE.tituloMedio,
              fontSize: 17,
              lineHeight: 22,
              color: conectado ? DI.azul : DI.grisTexto,
              flexShrink: 1,
            }}
          >
            {tituloEstado}
          </Text>
          {/* Entero, nunca cortado con «…»; con poca altura se omite. */}
          {detalle && !breve ? (
            <Text style={{ color: DI.grisTexto, fontSize: 12, lineHeight: 17, flexShrink: 1 }}>
              {detalle}
            </Text>
          ) : null}
        </View>
      </View>
      {derecha?.length ? (
        <View
          testID="driver-estado-hoy"
          style={{ alignItems: 'flex-start', flexShrink: 0, paddingLeft: 20 }}
        >
          {derecha.map((l) => (
            <Text
              key={l}
              numberOfLines={1}
              style={{
                fontFamily: FUENTE.textoMedio,
                fontSize: 12,
                lineHeight: 17,
                color: DI.grisTexto,
              }}
            >
              {l}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Chip con borde oscuro (modo destino, qué ofertas recibo). */
export function ChipDriver({
  texto,
  icono,
  alTocar,
  testID,
}: {
  texto: string;
  icono?: NombreIcono;
  alTocar: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={texto}
      testID={testID}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        borderWidth: 1,
        borderColor: DK.bordeOscuro,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: DK.blanco,
      }}
    >
      {icono ? <Icono nombre={icono} tamano={17} color={DK.negro} /> : null}
      <Text
        style={{ fontFamily: FUENTE.textoFuerte, fontSize: 13, color: DK.negro, flexShrink: 1 }}
      >
        {texto}
      </Text>
    </Pressable>
  );
}

/**
 * La barra de activación del registro, sobre el mapa: «Activa tu cuenta», cuántos pasos van listos,
 * la barra verde y lo que falta. Un toque lleva a los papeles.
 */
export function BarraActivacionDriver({
  titulo: tituloBarra,
  cuenta,
  avance,
  falta,
  alTocar,
}: {
  titulo: string;
  cuenta?: string;
  /** De 0 a 1. */
  avance: number;
  falta: string;
  alTocar: () => void;
}) {
  const ancho = `${Math.round(Math.max(0.04, Math.min(1, avance)) * 100)}%` as const;
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={`${tituloBarra}. ${cuenta ?? ''} ${falta}`}
      testID="barra-activacion"
      style={{
        backgroundColor: DK.blanco,
        borderWidth: 1,
        borderColor: DK.bordeOscuro,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        shadowColor: '#000',
        shadowOpacity: 0.12,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 3 },
        elevation: 5,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <Text style={{ ...titulo(15), flexShrink: 1 }}>{tituloBarra}</Text>
        {cuenta ? (
          <Text style={{ fontFamily: FUENTE.textoNegrita, fontSize: 12.5, color: DK.verde }}>
            {cuenta}
          </Text>
        ) : null}
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(avance * 100) }}
        style={{
          height: 6,
          borderRadius: 6,
          backgroundColor: '#E8EAED',
          marginTop: 9,
          marginBottom: 7,
          overflow: 'hidden',
        }}
      >
        <View style={{ width: ancho, height: 6, borderRadius: 6, backgroundColor: DK.verde }} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={{ color: DK.gris, fontSize: 12.5, flex: 1 }}>{falta}</Text>
        <Icono nombre="chevron-forward" tamano={18} color={DK.gris} />
      </View>
    </Pressable>
  );
}

export type TipoServicioDriver = 'viaje' | 'envio' | 'comida' | 'fijo' | 'flex';

const ICONO_TIPO = new Map<TipoServicioDriver, NombreIcono>([
  ['viaje', 'car-outline'],
  ['envio', 'cube-outline'],
  ['comida', 'bag-handle-outline'],
  ['fijo', 'repeat-outline'],
  ['flex', 'cube-outline'],
]);

/** La etiqueta del servicio en la oferta y en el viaje: envíos y Flex en azul petróleo. */
export function EtiquetaServicioDriver({
  tipo,
  texto,
  icono,
  sobreMapa,
  testID = 'etiqueta-servicio',
}: {
  tipo: TipoServicioDriver;
  texto: string;
  icono?: NombreIcono;
  sobreMapa?: boolean;
  testID?: string;
}) {
  const petroleo = tipo === 'envio' || tipo === 'flex';
  const fijo = tipo === 'fijo';
  return (
    <View
      testID={testID}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        alignSelf: 'flex-start',
        flexShrink: 1,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        backgroundColor: petroleo ? DK.petroleoSuave : fijo || sobreMapa ? DK.blanco : DK.fondo,
        borderColor: petroleo ? DK.petroleoBorde : fijo ? DK.bordeOscuro : DK.borde,
      }}
    >
      <Icono
        nombre={icono ?? ICONO_TIPO.get(tipo) ?? 'car-outline'}
        tamano={17}
        color={petroleo ? DK.petroleo : DK.negro}
      />
      <Text
        style={{
          fontFamily: FUENTE.textoNegrita,
          fontSize: 13,
          color: petroleo ? DK.petroleo : DK.negro,
          flexShrink: 1,
        }}
      >
        {texto}
      </Text>
    </View>
  );
}

/** El reloj de la oferta («30 s») y la barra que se vacía. En los últimos 10 s, en rojo. */
export function RelojOfertaDriver({ quedan, segundos }: { quedan: number; segundos: string }) {
  const urgente = quedan <= 10;
  return (
    <View
      accessibilityRole="timer"
      accessibilityLabel={`${quedan} ${segundos}`}
      style={{
        backgroundColor: urgente ? DK.rojo : DK.fondo,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 6,
      }}
    >
      <Text
        style={{
          fontFamily: FUENTE.textoNegrita,
          fontSize: 14,
          color: urgente ? DK.blanco : DK.negro,
          fontVariant: ['tabular-nums'],
        }}
      >
        {`${quedan}${segundos}`}
      </Text>
    </View>
  );
}

export function CuentaAtrasDriver({ quedan, total }: { quedan: number; total: number }) {
  return (
    <View
      testID="cuenta-atras"
      style={{ height: 4, borderRadius: 4, backgroundColor: '#E8EAED', overflow: 'hidden' }}
    >
      <View
        style={{
          width: `${Math.min(100, Math.max(0, Math.round((quedan / Math.max(1, total)) * 100)))}%`,
          height: 4,
          backgroundColor: quedan <= 10 ? DK.rojo : DK.negro,
        }}
      />
    </View>
  );
}

/** Tres datos en cajitas grises: hasta recoger, de recorrido y en total. */
export function DatosTresDriver({ datos }: { datos: { valor: string; nombre: string }[] }) {
  return (
    <View testID="datos-tres" style={{ flexDirection: 'row', gap: 8 }}>
      {datos.map((d) => (
        <View
          key={d.nombre}
          style={{
            flex: 1,
            minWidth: 0,
            backgroundColor: DK.fondo,
            borderRadius: 10,
            paddingVertical: 9,
            paddingHorizontal: 4,
            alignItems: 'center',
          }}
        >
          <Text style={{ ...titulo(15.5) }}>{d.valor}</Text>
          <Text style={{ fontSize: 11.5, color: DK.gris, textAlign: 'center' }}>{d.nombre}</Text>
        </View>
      ))}
    </View>
  );
}

/** Recoger → llevar, con el punto, la línea y el cuadrito del destino (y las paradas en medio). */
export function RutaDriver({
  puntos,
}: {
  puntos: { etiqueta: string; lugar: string; testID?: string }[];
}) {
  return (
    <View testID="ruta-driver">
      {puntos.map((p, i) => {
        const ultimo = i === puntos.length - 1;
        return (
          <View key={`${p.etiqueta}-${i}`} style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ width: 18, alignItems: 'center', paddingTop: 5 }}>
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: ultimo ? 2 : 5,
                  backgroundColor: DK.negro,
                }}
              />
              {ultimo ? null : (
                <View
                  style={{
                    flex: 1,
                    width: 2,
                    minHeight: 22,
                    backgroundColor: '#CFD3D8',
                    marginVertical: 3,
                  }}
                />
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0, paddingBottom: ultimo ? 0 : 10 }}>
              <Text style={{ fontSize: 12, color: DK.gris }}>{p.etiqueta}</Text>
              <Text
                testID={p.testID}
                style={{ fontFamily: FUENTE.textoFuerte, fontSize: 14.5, color: DK.negro }}
              >
                {p.lugar}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Una línea con ícono gris (quién es, calificación, bolsa térmica, cliente de confianza). */
export function LineaInfoDriver({
  icono,
  texto,
  testID,
}: {
  icono: NombreIcono;
  texto: string;
  testID?: string;
}) {
  return (
    <View testID={testID} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Icono nombre={icono} tamano={18} color={DK.gris} />
      <Text style={{ fontSize: 13.5, color: '#33363B', flex: 1 }}>{texto}</Text>
    </View>
  );
}

/** «Rechazar» con su equis, gris y centrado. */
export function RechazarDriver({
  texto,
  alTocar,
  testID,
}: {
  texto: string;
  alTocar: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={texto}
      testID={testID}
      style={{
        minHeight: 40,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
      }}
    >
      {/* C-ACEPTAR-CENTRO-VERDE: «Rechazar» es texto gris pequeño, al final de la tarjeta. */}
      <Text
        style={{ fontFamily: FUENTE.textoMedio, fontSize: 13, color: DI.grisSuave, flexShrink: 1 }}
      >
        {texto}
      </Text>
    </Pressable>
  );
}

/** La barra de tres pasos del viaje: hechos en verde, el de ahora en negro, lo que falta en gris. */
export function BarraPasosDriver({ paso, total = 3 }: { paso: number; total?: number }) {
  return (
    <View
      testID="barra-pasos"
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: total, now: paso + 1 }}
      style={{ flexDirection: 'row', gap: 6 }}
    >
      {Array.from({ length: total }, (_, k) => (
        <View
          key={k}
          style={{
            flex: 1,
            height: 4,
            borderRadius: 4,
            backgroundColor: k < paso ? DK.verde : k === paso ? DK.negro : '#E3E5E8',
          }}
        />
      ))}
    </View>
  );
}

/** Navegar, Llamar y Mensaje: tres botones con borde fino. */
export function AccionesViajeDriver({
  acciones,
}: {
  acciones: { icono: NombreIcono; texto: string; alTocar: () => void; testID?: string }[];
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {acciones.map((a) => (
        <Pressable
          key={a.texto}
          onPress={a.alTocar}
          accessibilityRole="button"
          accessibilityLabel={a.texto}
          testID={a.testID}
          style={{
            flex: 1,
            minWidth: 0,
            borderWidth: 1,
            borderColor: DK.borde,
            borderRadius: 12,
            paddingVertical: 10,
            paddingHorizontal: 4,
            alignItems: 'center',
            gap: 4,
          }}
        >
          <Icono nombre={a.icono} tamano={22} color={DK.negro} />
          <Text style={{ fontFamily: FUENTE.textoFuerte, fontSize: 12, color: DK.negro }}>
            {a.texto}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Título de un paso del viaje (Poppins 19). */
export function TituloPasoDriver({ texto, testID }: { texto: string; testID?: string }) {
  return (
    <Text testID={testID} accessibilityRole="header" style={{ ...titulo(19), lineHeight: 24 }}>
      {texto}
    </Text>
  );
}

/** Cabecera blanca de las pantallas con barra (Ganancias, Avisos, Cuenta…): título y volver. */
export function CabeceraDriverPantalla({
  titulo: tituloPantalla,
  volver,
  textoVolver,
  derecha,
}: {
  titulo: string;
  volver?: () => void;
  textoVolver?: string;
  derecha?: ReactNode;
}) {
  return (
    <View
      style={{
        backgroundColor: DK.blanco,
        borderBottomWidth: 1,
        borderBottomColor: DK.borde,
      }}
    >
      <AnchoDriver
        estilo={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 16,
          paddingTop: 14,
          paddingBottom: 12,
        }}
      >
        {volver ? (
          <Pressable
            onPress={volver}
            accessibilityRole="button"
            accessibilityLabel={textoVolver ?? 'Volver'}
            testID="cabecera-volver"
            hitSlop={8}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              alignItems: 'center',
              justifyContent: 'center',
              marginLeft: -8,
            }}
          >
            <Icono nombre="chevron-back" tamano={22} color={DK.negro} />
          </Pressable>
        ) : null}
        <Text
          accessibilityRole="header"
          testID="cabecera-titulo"
          style={{ ...titulo(21, '700'), flex: 1 }}
        >
          {tituloPantalla}
        </Text>
        {derecha}
      </AnchoDriver>
    </View>
  );
}

/** Dos pestañas grises (Ganancias | Billetera). */
export function SegmentadoDriver<T extends string>({
  opciones,
  activa,
  alElegir,
}: {
  opciones: { clave: T; texto: string }[];
  activa: T;
  alElegir: (c: T) => void;
}) {
  return (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: 'row', backgroundColor: '#E8EAED', borderRadius: 10, padding: 3 }}
    >
      {opciones.map((o) => {
        const esta = o.clave === activa;
        return (
          <Pressable
            key={o.clave}
            onPress={() => alElegir(o.clave)}
            accessibilityRole="tab"
            accessibilityState={{ selected: esta }}
            testID={`segmento-${o.clave}`}
            style={{
              flex: 1,
              paddingVertical: 9,
              borderRadius: 8,
              alignItems: 'center',
              backgroundColor: esta ? DK.blanco : undefined,
              shadowColor: '#000',
              shadowOpacity: esta ? 0.1 : 0,
              shadowRadius: 3,
              shadowOffset: { width: 0, height: 1 },
              elevation: esta ? 1 : 0,
            }}
          >
            <Text
              style={{
                fontFamily: FUENTE.textoFuerte,
                fontSize: 14,
                color: esta ? DK.negro : DK.gris,
              }}
            >
              {o.texto}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Bloque blanco con borde claro y esquina 14 (sin sombra ni franjas). */
export function BloqueDriver({
  children,
  titulo: tituloBloque,
  testID,
  estilo,
}: {
  children: ReactNode;
  titulo?: string;
  testID?: string;
  estilo?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      testID={testID}
      style={[
        {
          backgroundColor: DK.blanco,
          borderWidth: 1,
          borderColor: DK.borde,
          borderRadius: 14,
          paddingHorizontal: 14,
          paddingVertical: 12,
        },
        estilo,
      ]}
    >
      {tituloBloque ? (
        <Text style={{ fontFamily: FUENTE.textoFuerte, fontSize: 12.5, color: DK.gris }}>
          {tituloBloque}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** Fila de la cuenta: ícono en círculo gris, título, detalle y lo de la derecha (o la flechita). */
export function FilaDriver({
  icono,
  titulo: tituloFila,
  detalle,
  derecha,
  alTocar,
  primera,
  colorIcono,
  testID,
}: {
  icono: NombreIcono;
  titulo: string;
  detalle?: string;
  derecha?: ReactNode;
  alTocar?: () => void;
  primera?: boolean;
  colorIcono?: string;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      disabled={!alTocar}
      accessibilityRole={alTocar ? 'button' : undefined}
      accessibilityLabel={detalle ? `${tituloFila}. ${detalle}` : tituloFila}
      testID={testID}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
        borderTopWidth: primera ? 0 : 1,
        borderTopColor: '#EEF0F2',
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: 19,
          backgroundColor: DK.fondo,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icono nombre={icono} tamano={20} color={colorIcono ?? DK.negro} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: FUENTE.textoFuerte, fontSize: 14.5, color: DK.negro }}>
          {tituloFila}
        </Text>
        {detalle ? <Text style={{ color: DK.gris, fontSize: 12.5 }}>{detalle}</Text> : null}
      </View>
      {derecha ??
        (alTocar ? <Icono nombre="chevron-forward" tamano={18} color={DK.gris2} /> : null)}
    </Pressable>
  );
}

/** Lista blanca de filas (la cuenta). */
export function ListaDriver({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: DK.blanco,
        borderWidth: 1,
        borderColor: DK.borde,
        borderRadius: 14,
        paddingHorizontal: 14,
      }}
    >
      {children}
    </View>
  );
}

/** Estado de un papel: aprobado (verde), vence pronto (ámbar), en revisión (gris), subir (borde). */
export function EstadoPapelDriver({
  texto,
  tono,
}: {
  texto: string;
  tono: 'ok' | 'ambar' | 'gris' | 'falta';
}) {
  const fondo =
    tono === 'ok'
      ? DK.verdeSuave
      : tono === 'ambar'
        ? DK.ambarSuave
        : tono === 'gris'
          ? '#ECEEF1'
          : DK.blanco;
  const tinta =
    tono === 'ok' ? DK.verde : tono === 'ambar' ? DK.ambar : tono === 'gris' ? DK.gris : DK.negro;
  return (
    <View
      style={{
        backgroundColor: fondo,
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderWidth: tono === 'falta' ? 1 : 0,
        borderColor: DK.bordeOscuro,
      }}
    >
      <Text style={{ fontFamily: FUENTE.textoNegrita, fontSize: 12, color: tinta }}>{texto}</Text>
    </View>
  );
}

/** La cabecera de la cuenta: avatar gris, nombre y su calificación, nivel y aceptación. */
export function PerfilCabeceraDriver({
  nombre,
  datos,
}: {
  nombre: string;
  datos: { fuerte: string; texto?: string }[];
}) {
  return (
    <View style={{ backgroundColor: DK.blanco, borderBottomWidth: 1, borderBottomColor: DK.borde }}>
      <AnchoDriver
        estilo={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          paddingHorizontal: 16,
          paddingTop: 20,
          paddingBottom: 16,
        }}
      >
        <View
          style={{
            width: 62,
            height: 62,
            borderRadius: 31,
            backgroundColor: '#E3E5E8',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icono nombre="person-outline" tamano={34} color={DK.gris} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" style={{ ...titulo(20, '700') }}>
            {nombre}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
            {datos.map((d) => (
              <Text key={`${d.fuerte}${d.texto ?? ''}`} style={{ fontSize: 13, color: DK.gris }}>
                <Text style={{ fontFamily: FUENTE.textoNegrita, fontSize: 13, color: DK.negro }}>
                  {d.fuerte}
                </Text>
                {d.texto ? ` ${d.texto}` : ''}
              </Text>
            ))}
          </View>
        </View>
      </AnchoDriver>
    </View>
  );
}

/** La cifra grande del rediseño (verde para lo ganado). */
export function CifraDriver({
  texto,
  verde,
  tamano = 32,
  testID,
}: {
  texto: string;
  verde?: boolean;
  tamano?: number;
  testID?: string;
}) {
  return (
    <Text
      testID={testID}
      style={{
        fontFamily: FUENTE.titulo,
        fontSize: tamano,
        lineHeight: Math.round(tamano * 1.15),
        color: verde ? DK.verde : DK.negro,
      }}
    >
      {texto}
    </Text>
  );
}

/** ¿Pantalla ancha (tableta)? Para pasar a dos columnas donde conviene. */
export function useEsTableta(): boolean {
  const { width } = useWindowDimensions();
  return width >= 768;
}

/**
 * C-CODIGO-A-LA-VISTA (24 nov 2026, Gerencia tras una prueba real; todos los países). Al llegar, si el
 * viaje pide código, y al entregar un envío o una comida con código: un aviso grande «Pídele el código
 * al pasajero» con la casilla de 4 dígitos dentro, arriba de la pantalla (sin bajar). Si se equivoca,
 * dice cuántos intentos le quedan (lo manda el servidor). Las reglas del código siguen en el servidor.
 */
export function CodigoALaVistaDriver({
  titulo: tituloAviso,
  ayuda,
  intentos,
  error,
  children,
  testID = 'codigo-a-la-vista',
}: {
  titulo: string;
  ayuda?: string;
  /** «Te quedan 2 intentos» (o null si el servidor no lo cuenta). */
  intentos?: string | null;
  /** Lo que respondió el servidor si el código no sirvió. */
  error?: string | null;
  /** La casilla de 4 dígitos. */
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      accessibilityRole="summary"
      style={{
        borderWidth: 1.5,
        borderColor: error ? DK.rojo : DK.negro,
        borderRadius: 14,
        padding: 14,
        gap: 10,
        backgroundColor: DK.blanco,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icono nombre="keypad-outline" tamano={24} color={DK.negro} />
        <Text
          accessibilityRole="header"
          testID={`${testID}-titulo`}
          style={{ ...titulo(20, '700'), flex: 1, lineHeight: 26 }}
        >
          {tituloAviso}
        </Text>
      </View>
      {ayuda ? (
        <Text style={{ color: DK.gris, fontSize: 13.5, lineHeight: 19 }}>{ayuda}</Text>
      ) : null}
      {children}
      {error ? (
        <Text
          accessibilityRole="alert"
          testID={`${testID}-error`}
          style={{ color: DK.rojoOscuro, fontFamily: FUENTE.textoNegrita, fontSize: 14 }}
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
    </View>
  );
}

/**
 * C-INICIO-MAPA-PROTAGONISTA y C-DESCONECTADO-TODO-GRIS (14 dic 2026, diseño elegido por Richard: «Ese
 * me gusta más, de hecho, está más llamativo»; como Uber Driver, DiDi Conductor y Bolt Driver). Los
 * colores del Inicio y de la oferta, calcados de la propuesta final. Desconectado, NADA es verde: todo
 * pasa a gris (la píldora, la racha, «Grupo», el punto, la meta, el deslizador y el mapa).
 */
export const DI = {
  azul: '#1d3c5a',
  verde: '#16a34a',
  verdeVivo: '#22c55e',
  verdeCanto: '#15803d',
  verdeHundido: '#1fb455',
  verdeClaro: '#4ade80',
  ambar: '#f59e0b',
  gris: '#9aa5b1',
  grisPildora: '#5b6672',
  grisCifra: '#d5dbe2',
  grisTexto: '#5b6b7c',
  grisSuave: '#7a8896',
  grisBarra: '#e6ebf0',
  grisDeslizador: '#e3e7ec',
  grisPerilla: '#4b5866',
  velo: 'rgba(120,130,142,0.38)',
} as const;

/**
 * C-ACEPTAR-CENTRO-VERDE (14 dic 2026, Richard por Gerencia) — todos los países. «Aceptar» de cada oferta:
 * verde vivo #22c55e, letras negras en negrita y borde azul de 2 px. Sus palabras: «que esté como salido
 * y cuando lo toca se hunda… acolchonado»: en reposo, un canto de 4 px verde oscuro abajo lo hace ver en
 * relieve; al presionar baja 3 px, el canto desaparece y se oscurece un poco (80 ms), con una vibración
 * corta y ligera del celular.
 */
/**
 * C-GANANCIA-EN-VERDE (15 dic 2026, Richard por Gerencia: «números de ganancia SIEMPRE en verde, nunca
 * rojo, sobre tarjeta de fondo verde suave tipo billetera; solo gastos y pérdidas en rojo»). La tarjeta
 * que va detrás de «Ganas $X» en las ofertas de Driver. La cifra va en verde (`C.exito`).
 */
export const GANANCIA_TARJETA = { fondo: '#E8F7EE', borde: '#BBE5C8' } as const;

export function TarjetaGananciaDriver({
  children,
  testID,
}: {
  children: React.ReactNode;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: GANANCIA_TARJETA.fondo,
        borderColor: GANANCIA_TARJETA.borde,
        borderWidth: 1,
        borderRadius: 16,
        paddingVertical: 10,
        paddingHorizontal: 14,
        alignSelf: 'stretch',
        alignItems: 'center',
      }}
    >
      {children}
    </View>
  );
}

export function BotonAceptarDriver({
  texto,
  alTocar,
  testID = 'oferta-aceptar',
}: {
  texto: string;
  alTocar: () => void;
  testID?: string;
}) {
  const [hundido, setHundido] = useState(false);
  const [y] = useState(() => new Animated.Value(0));
  const mover = (abajo: boolean) => {
    setHundido(abajo);
    Animated.timing(y, {
      toValue: abajo ? 3 : 0,
      duration: 80,
      easing: Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };
  return (
    <View style={{ paddingBottom: 4 }}>
      {/* El canto: asoma 4 px por debajo del botón; al hundirlo, desaparece. */}
      <View
        pointerEvents="none"
        testID={`${testID}-canto`}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 4,
          bottom: 0,
          borderRadius: 18,
          backgroundColor: DI.verdeCanto,
          opacity: hundido ? 0 : 1,
        }}
      />
      <Pressable
        onPressIn={() => {
          mover(true);
          vibrarLigero();
        }}
        onPressOut={() => mover(false)}
        onPress={alTocar}
        accessibilityRole="button"
        accessibilityLabel={texto}
        testID={testID}
        // En la web, sin el marco de foco del navegador: el botón ya lleva su borde azul.
        style={Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : undefined}
      >
        <Animated.View
          style={{
            minHeight: 64,
            borderRadius: 18,
            borderWidth: 2,
            borderColor: DI.azul,
            backgroundColor: hundido ? DI.verdeHundido : DI.verdeVivo,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 16,
            paddingVertical: 10,
            transform: [{ translateY: y }],
            shadowColor: DI.verde,
            shadowOpacity: hundido ? 0.2 : 0.4,
            shadowRadius: hundido ? 8 : 18,
            shadowOffset: { width: 0, height: hundido ? 3 : 8 },
            elevation: hundido ? 2 : 6,
          }}
        >
          <Text
            numberOfLines={2}
            style={{
              fontFamily: FUENTE.titulo,
              fontWeight: '700',
              fontSize: 20,
              lineHeight: 26,
              color: '#000000',
              textAlign: 'center',
              flexShrink: 1,
            }}
          >
            {texto}
          </Text>
        </Animated.View>
      </Pressable>
    </View>
  );
}

/**
 * La píldora azul de lo de hoy, arriba al centro del mapa: «HOY» y la cifra en verde, con su ojo para
 * ocultarla (como Uber Driver). Un toque en la cifra lleva a Ganancias. Desconectado, gris (C-DESCONECTADO-
 * TODO-GRIS).
 */
export function PildoraHoyDriver({
  etiqueta,
  monto,
  oculto,
  etiquetaOjo,
  alAlternarOculto,
  alTocar,
  apagado,
  testID = 'pildora-ganancias',
}: {
  etiqueta: string;
  monto: string;
  oculto: boolean;
  /** Lo que lee el lector de pantalla en el ojo: [mostrar, ocultar]. */
  etiquetaOjo: readonly [string, string];
  alAlternarOculto: () => void;
  alTocar: () => void;
  apagado: boolean;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: apagado ? DI.grisPildora : DI.azul,
        borderRadius: 24,
        paddingLeft: 16,
        paddingRight: 4,
        paddingVertical: 6,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        flexShrink: 1,
        shadowColor: apagado ? '#000' : DI.azul,
        shadowOpacity: apagado ? 0.2 : 0.4,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 5,
      }}
    >
      <Pressable
        onPress={alTocar}
        accessibilityRole="button"
        accessibilityLabel={`${etiqueta}: ${oculto ? etiquetaOjo[0] : monto}`}
        testID={`${testID}-cifra`}
        // Nunca se aplasta: lo de hoy se lee entero aunque la fila de arriba sea angosta.
        style={{ flexShrink: 1, minWidth: 72 }}
      >
        <Text
          numberOfLines={1}
          style={{
            fontFamily: FUENTE.textoMedio,
            fontSize: 10,
            letterSpacing: 0.3,
            color: 'rgba(255,255,255,0.75)',
          }}
        >
          {etiqueta}
        </Text>
        <Text
          numberOfLines={1}
          style={{
            fontFamily: FUENTE.titulo,
            fontSize: 20,
            lineHeight: 24,
            color: apagado ? DI.grisCifra : DI.verdeClaro,
            flexShrink: 1,
          }}
        >
          {oculto ? '••••' : monto}
        </Text>
      </Pressable>
      <Pressable
        onPress={alAlternarOculto}
        accessibilityRole="button"
        accessibilityLabel={oculto ? etiquetaOjo[0] : etiquetaOjo[1]}
        testID={`${testID}-ojo`}
        hitSlop={8}
        style={{ padding: 6 }}
      >
        <Icono
          nombre={oculto ? 'eye-off-outline' : 'eye-outline'}
          tamano={18}
          color="rgba(255,255,255,0.75)"
        />
      </Pressable>
    </View>
  );
}

/** La racha de días seguidos con trabajo terminado (C-RACHA-CONDUCTOR): llamita y «5 días». */
export function ChipRachaDriver({
  texto,
  etiqueta,
  apagado,
  testID = 'inicio-racha',
}: {
  texto: string;
  etiqueta: string;
  apagado: boolean;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={etiqueta}
      style={{
        height: 40,
        borderRadius: 20,
        backgroundColor: DK.blanco,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingLeft: 9,
        paddingRight: 12,
        shadowColor: DI.azul,
        shadowOpacity: 0.2,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
        elevation: 3,
        flexShrink: 1,
      }}
    >
      <Icono nombre="flame" tamano={18} color={apagado ? DI.gris : DI.ambar} />
      <Text
        numberOfLines={1}
        style={{ fontFamily: FUENTE.tituloMedio, fontSize: 13, color: DI.azul, flexShrink: 1 }}
      >
        {texto}
      </Text>
    </View>
  );
}

/**
 * «Grupo» sobre el mapa: el grupo de WhatsApp de los conductores de su ciudad (C-GRUPO-ZONA-DRIVER).
 * Verde con el ícono de WhatsApp; desconectado, gris.
 */
export function BotonGrupoDriver({
  texto,
  etiqueta,
  alTocar,
  apagado,
  testID = 'inicio-grupo-zona',
}: {
  texto: string;
  etiqueta: string;
  alTocar: () => void;
  apagado: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="link"
      accessibilityLabel={etiqueta}
      testID={testID}
      hitSlop={4}
      style={({ pressed }) => ({
        height: 40,
        borderRadius: 20,
        backgroundColor: apagado ? DI.gris : DI.verde,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingLeft: 10,
        paddingRight: 14,
        opacity: pressed ? 0.85 : 1,
        shadowColor: apagado ? '#000' : DI.verde,
        shadowOpacity: apagado ? 0.15 : 0.4,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 3 },
        elevation: 4,
      })}
    >
      <Icono nombre="logo-whatsapp" tamano={20} color={DK.blanco} />
      <Text
        numberOfLines={1}
        style={{ fontFamily: FUENTE.tituloMedio, fontSize: 13, color: DK.blanco, flexShrink: 1 }}
      >
        {texto}
      </Text>
    </Pressable>
  );
}

/**
 * La meta del día (como la meta de ganancias de Uber Driver): «Meta de hoy», «$24.50 de $60» y su
 * barra. Sin meta, «Ponte una meta» abre la hoja para elegirla. Desconectado, la cifra y la barra en
 * gris (C-DESCONECTADO-TODO-GRIS).
 */
export function MetaDelDiaDriver({
  etiqueta,
  lleva,
  de,
  meta,
  avance,
  sinMeta,
  apagado,
  alTocar,
  testID = 'meta-del-dia',
}: {
  etiqueta: string;
  lleva: string;
  /** «de» / «of». */
  de: string;
  meta: string | null;
  avance: number;
  /** El texto del enlace cuando todavía no hay meta. */
  sinMeta: string;
  apagado: boolean;
  alTocar: () => void;
  testID?: string;
}) {
  const color = apagado ? DI.grisTexto : DI.verde;
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={meta ? `${etiqueta}: ${lleva} ${de} ${meta}` : sinMeta}
      testID={testID}
      style={{ gap: 6 }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text
          numberOfLines={1}
          style={{
            fontFamily: FUENTE.textoMedio,
            fontSize: 12,
            color: DI.grisTexto,
            flexShrink: 1,
          }}
        >
          {etiqueta}
        </Text>
        {meta ? (
          <Text
            numberOfLines={1}
            style={{
              fontFamily: FUENTE.textoMedio,
              fontSize: 12,
              color: DI.grisTexto,
              flexShrink: 1,
            }}
          >
            <Text testID={`${testID}-lleva`} style={{ fontFamily: FUENTE.titulo, color }}>
              {lleva}
            </Text>{' '}
            {de} {meta}
          </Text>
        ) : (
          <Text
            numberOfLines={1}
            style={{
              fontFamily: FUENTE.tituloMedio,
              fontSize: 12,
              color: DI.azul,
              textDecorationLine: 'underline',
              flexShrink: 1,
            }}
          >
            {sinMeta}
          </Text>
        )}
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(avance * 100) }}
        style={{ height: 6, borderRadius: 3, backgroundColor: DI.grisBarra, overflow: 'hidden' }}
      >
        <View
          testID={`${testID}-barra`}
          style={{
            width: `${Math.round(Math.min(1, Math.max(0, avance)) * 100)}%`,
            height: 6,
            borderRadius: 3,
            backgroundColor: apagado ? DI.gris : DI.verde,
          }}
        />
      </View>
    </Pressable>
  );
}

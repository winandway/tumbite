import type { ReactNode } from 'react';
import { Image, Pressable, View, type ImageStyle } from 'react-native';
import {
  type AcuerdoDeCamion,
  type CamionPublico,
  type Idioma,
  MARCA_ROTC,
  MARCA_VERIFICADO,
  PASOS_CAMION,
  type PasoCamion,
  conHora,
  diasParaElViaje,
  formatearMonto,
  numeroDePaso,
  textoCuandoPaga,
} from '@tumbite/compartido';
import { BarraQueLate, COLOR, Icono, LETRA, RADIO, Text, useFotoPrivada } from '@tumbite/movil';
import c350 from '../../assets/inicio-nuevo/carga-350.png';
import cava from '../../assets/inicio-nuevo/carga-cava.png';
import mudanza from '../../assets/inicio-nuevo/carga-mudanza.png';
import pickup from '../../assets/inicio-nuevo/carga-pickup.png';
import refrigerado from '../../assets/inicio-nuevo/carga-refrigerado.png';
import van from '../../assets/inicio-nuevo/carga-van.png';
import { hoyEn } from './logica';
import {
  cargaConPeso,
  diaLargo,
  diaTitulo,
  hoyDelTelefono,
  nombreDePaso,
  textosCamiones,
} from './textos';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela, visible desde cualquier país. Las piezas que
 * comparten las pantallas de Camiones del cliente: la foto del aviso, la marca de verificado, el estado
 * de conexión, la franja verde de cinco pasos y el resumen del acuerdo.
 *
 * C-CAMIONES-DISENO-APROBADO: su forma, su orden y sus colores son los de la demostración que aprobó
 * Richard (docs/disenos/camiones-demo). La única diferencia permitida es la foto real del camión.
 */
const DIBUJO: Readonly<Record<string, number>> = {
  pickup,
  pickup_doble: pickup,
  van,
  camion_350: c350,
  camion_cerrado: cava,
  camion_refrigerado: refrigerado,
  camion_mudanza: mudanza,
};

/** La foto que publicó el conductor; si no publicó, el dibujo de su tipo de camión. */
export function FotoCamion({
  camion,
  estilo,
}: {
  camion: Pick<CamionPublico, 'foto' | 'carroceria' | 'nombre'>;
  estilo: ImageStyle;
}) {
  const foto = useFotoPrivada(camion.foto || null);
  const dibujo = new Map(Object.entries(DIBUJO)).get(camion.carroceria) ?? c350;
  return (
    <View
      style={[
        {
          backgroundColor: COLOR.superficie,
          borderRadius: RADIO.m,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        },
        estilo,
      ]}
    >
      <Image
        source={foto ? { uri: foto } : dibujo}
        accessibilityLabel={camion.nombre}
        style={foto ? { width: '100%', height: '100%' } : { width: '78%', height: '78%' }}
        resizeMode={foto ? 'cover' : 'contain'}
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

/** La píldora «Conectado» (verde, con su punto) o «Desconectado» (gris). Los dos se pueden contratar. */
export function EstadoConexion({ conectado, idioma }: { conectado: boolean; idioma: Idioma }) {
  const t = textosCamiones(idioma);
  return (
    <View
      testID={conectado ? 'camiones-conectado' : 'camiones-desconectado'}
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        borderRadius: RADIO.pildora,
        paddingVertical: 5,
        paddingHorizontal: 11,
        backgroundColor: conectado ? COLOR.exitoSuave : COLOR.superficieFuerte,
      }}
    >
      {conectado ? (
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: COLOR.exitoVivo }} />
      ) : null}
      <Text
        style={[
          LETRA.pequeno,
          {
            fontWeight: '700',
            color: conectado ? COLOR.exito : COLOR.textoSuave,
            flexShrink: 1,
          },
        ]}
      >
        {conectado ? t.conectado : t.desconectado}
      </Text>
    </View>
  );
}

/** C-CAMIONES-ROTC: «ROTC verificado», solo cuando el servidor lo dice. Sin él no se pinta nada. */
export function MarcaRotc({ idioma }: { idioma: Idioma }) {
  return (
    <View
      testID="camiones-rotc"
      style={{
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
        backgroundColor: COLOR.exitoSuave,
        borderWidth: 1,
        borderColor: COLOR.exitoBorde,
        borderRadius: RADIO.m,
        paddingVertical: 10,
        paddingHorizontal: 12,
      }}
    >
      <Icono nombre="checkmark-circle-outline" tamano={20} color={COLOR.exito} />
      <Text style={[LETRA.secundario, { fontWeight: '700', color: COLOR.exito, flex: 1 }]}>
        {idioma === 'en' ? MARCA_ROTC.en : MARCA_ROTC.es}
      </Text>
    </View>
  );
}

/** La marca corta («Verificado por Divoox») o el bloque entero de la ficha. */
export function MarcaVerificado({ idioma, entera }: { idioma: Idioma; entera?: boolean }) {
  const m = idioma === 'en' ? MARCA_VERIFICADO.en : MARCA_VERIFICADO.es;
  if (!entera)
    return (
      <View
        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}
        testID="camiones-verificado"
      >
        <Icono nombre="shield-checkmark-outline" tamano={14} color={COLOR.exito} />
        <Text style={[LETRA.pequeno, { fontWeight: '700', color: COLOR.exito, flexShrink: 1 }]}>
          {m.corto}
        </Text>
      </View>
    );
  return (
    <View
      testID="camiones-verificado"
      style={{
        flexDirection: 'row',
        gap: 10,
        alignItems: 'flex-start',
        backgroundColor: COLOR.exitoSuave,
        borderWidth: 1,
        borderColor: COLOR.exitoBorde,
        borderRadius: RADIO.m,
        paddingVertical: 10,
        paddingHorizontal: 12,
      }}
    >
      <Icono nombre="shield-checkmark-outline" tamano={22} color={COLOR.exito} />
      <View style={{ flex: 1 }}>
        <Text style={[LETRA.secundario, { fontWeight: '700', color: COLOR.exito }]}>
          {m.titulo}
        </Text>
        <Text style={[LETRA.pequeno, { color: COLOR.texto }]}>{m.cuerpo}</Text>
      </View>
    </View>
  );
}

/** Las estrellas del conductor y cuántos fletes lleva. Sin ninguno todavía, no dice nada. */
export function Reputacion({
  camion,
  idioma,
}: {
  camion: Pick<CamionPublico, 'estrellas' | 'viajes'>;
  idioma: Idioma;
}) {
  const t = textosCamiones(idioma);
  if (camion.estrellas == null && !camion.viajes) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {camion.estrellas == null ? null : <Icono nombre="star" tamano={13} color={COLOR.texto} />}
      <Text style={[LETRA.pequeno, { flexShrink: 1 }]}>
        {[camion.estrellas?.toFixed(1), t.viajes(camion.viajes)].filter(Boolean).join(' · ')}
      </Text>
    </View>
  );
}

/** Las estrellas de un conductor y de cuántas calificaciones salen. Sin ninguna, no dice nada. */
export function Estrellas({
  promedio,
  cuantas,
  idioma,
}: {
  promedio: number | null | undefined;
  cuantas: number | undefined;
  idioma: Idioma;
}) {
  if (promedio == null || !cuantas) return null;
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}
      testID="camiones-estrellas"
    >
      <Icono nombre="star" tamano={13} color={COLOR.texto} />
      <Text style={[LETRA.pequeno, { flexShrink: 1 }]}>
        {`${promedio.toFixed(1)} · ${textosCamiones(idioma).calificaciones(cuantas)}`}
      </Text>
    </View>
  );
}

/**
 * La franja verde de cinco pasos (Contratado, Carga recogida, En viaje, Entregado, Pagado) con sus
 * cinco nombres debajo. Lo cumplido va en verde; el paso de ahora late; pagado, las cinco quietas.
 */
export function FranjaPasos({ paso, idioma }: { paso: PasoCamion; idioma: Idioma }) {
  const actual = numeroDePaso(paso);
  return (
    <View
      testID="camiones-franja"
      accessibilityRole="progressbar"
      accessibilityLabel={`${nombreDePaso(idioma, paso)}, ${actual} / ${PASOS_CAMION.length}`}
      accessibilityValue={{ min: 1, max: PASOS_CAMION.length, now: actual }}
      style={{ flexDirection: 'row', gap: 4 }}
    >
      {PASOS_CAMION.map((p, i) => {
        const barra = {
          height: 8,
          borderRadius: 4,
          backgroundColor: i < actual ? COLOR.exito : COLOR.superficieFuerte,
        };
        const id = `camiones-franja-${p}${i < actual ? '-hecho' : ''}`;
        return (
          <View key={p} style={{ flex: 1, minWidth: 0, gap: 5 }}>
            {i === actual - 1 && paso !== 'pagado' ? (
              <BarraQueLate testID={id} estilo={barra} />
            ) : (
              <View testID={id} style={barra} />
            )}
            <Text
              maxFontSizeMultiplier={1.1}
              style={{
                fontSize: 9.5,
                lineHeight: 12,
                fontWeight: '600',
                textAlign: 'center',
                color: i < actual ? COLOR.exito : COLOR.textoSuave,
              }}
            >
              {nombreDePaso(idioma, p)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** «Faltan 2 días para el viaje · lunes 28 de diciembre», en verde. Solo antes de recoger. */
export function DiasQueFaltan({
  dia,
  hora,
  idioma,
  zonaHoraria,
}: {
  dia: string;
  hora?: string | null;
  idioma: Idioma;
  /** La de la ciudad de recogida, si se sabe: desde otro país «hoy» puede ser otro día. */
  zonaHoraria?: string;
}) {
  const t = textosCamiones(idioma);
  return (
    <Text
      testID="camiones-dias"
      style={{ fontSize: 13, lineHeight: 18, fontWeight: '700', color: COLOR.exito }}
    >
      {[
        t.faltan(diasParaElViaje(dia, hoyEn(zonaHoraria) ?? hoyDelTelefono())),
        conHora(diaLargo(dia, idioma), hora, idioma === 'en' ? 'en' : 'es'),
      ]
        .filter(Boolean)
        .join(' · ')}
    </Text>
  );
}

/** El aviso verde con su visto («Listo, les avisamos a 3 camiones de El Vigía»). */
export function AvisoVerde({ texto, testID }: { texto: string; testID?: string }) {
  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: COLOR.exitoSuave,
        borderRadius: RADIO.m,
        padding: 12,
      }}
    >
      <Icono nombre="checkmark" tamano={22} color={COLOR.exito} />
      <Text
        style={{ flex: 1, fontSize: 14.5, lineHeight: 20, fontWeight: '700', color: COLOR.exito }}
      >
        {texto}
      </Text>
    </View>
  );
}

const LINEA = {
  flexDirection: 'row',
  justifyContent: 'space-between',
  gap: 12,
} as const;

/** Renglones «nombre a la izquierda, dato a la derecha», separados por una línea fina. */
export function Renglones({
  filas,
  suelta,
  testID,
}: {
  /** Con `toque`, la fila entera se toca y lleva su palabra subrayada («Cambiar»). */
  filas: readonly (readonly [
    nombre: string,
    dato: string,
    testID?: string,
    toque?: { texto: string; alTocar: () => void; testID: string },
  ])[];
  /** Dentro de otra tarjeta (la del acuerdo): sin borde propio. */
  suelta?: boolean;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      style={
        suelta
          ? undefined
          : {
              borderWidth: 1,
              borderColor: COLOR.borde,
              borderRadius: RADIO.l,
              backgroundColor: COLOR.blanco,
            }
      }
    >
      {filas.map(([nombre, dato, id, toque], i) => {
        const estilo = [
          // Con la letra grande, el dato que no cabe junto a su nombre baja entero a otro renglón.
          LINEA,
          { flexWrap: 'wrap', rowGap: 0 } as const,
          suelta ? { paddingVertical: 7 } : { paddingVertical: 11, paddingHorizontal: 14 },
          i ? { borderTopWidth: 1, borderTopColor: COLOR.borde } : null,
        ];
        const dentro = (
          <>
            <Text style={LETRA.secundario}>{nombre}</Text>
            <Text
              selectable={!toque}
              testID={id}
              style={{
                flex: 1,
                minWidth: '35%',
                fontSize: 14,
                lineHeight: 20,
                fontWeight: '700',
                textAlign: 'right',
                color: COLOR.texto,
              }}
            >
              {dato}
            </Text>
          </>
        );
        return toque ? (
          <Pressable
            key={nombre}
            onPress={toque.alTocar}
            accessibilityRole="button"
            accessibilityLabel={`${nombre}: ${dato}. ${toque.texto}`}
            testID={toque.testID}
            style={[estilo, { minHeight: 44 }]}
          >
            {dentro}
            <Text style={[LETRA.secundario, { textDecorationLine: 'underline' }]}>
              {toque.texto}
            </Text>
          </Pressable>
        ) : (
          <View key={nombre} style={estilo}>
            {dentro}
          </View>
        );
      })}
    </View>
  );
}

/** Lo que dice un acuerdo: qué se lleva, la ruta, el día del viaje y el precio. */
export function ResumenAcuerdo({
  acuerdo: a,
  idioma,
  suelto,
}: {
  acuerdo: Pick<
    AcuerdoDeCamion,
    'queLleva' | 'recoger' | 'entregar' | 'dia' | 'hora' | 'precio' | 'moneda' | 'cuandoPaga'
  >;
  idioma: Idioma;
  suelto?: boolean;
}) {
  const t = textosCamiones(idioma);
  return (
    <Renglones
      suelta={suelto}
      filas={[
        [t.queSeLleva, cargaConPeso(a, idioma)],
        [t.ruta, t.deA(a.recoger, a.entregar)],
        [t.diaDelViaje, diaTitulo(a.dia, idioma, a.hora)],
        [t.precio, formatearMonto(a.precio, a.moneda, idioma), 'camiones-acuerdo-precio'],
        [t.cuandoPagas, textoCuandoPaga(a, idioma), 'camiones-acuerdo-cuando'],
      ]}
    />
  );
}

/** «Recoger en» con su punto y «Entregar en» con su cuadro rojo, en una tarjeta. */
export function Ruta({
  recoger,
  entregar,
  idioma,
}: {
  recoger: string;
  entregar: string;
  idioma: Idioma;
}) {
  const t = textosCamiones(idioma);
  return (
    <View
      testID="camiones-ruta"
      style={{ borderWidth: 1, borderColor: COLOR.borde, borderRadius: RADIO.l }}
    >
      {(
        [
          [t.recoger, recoger, false],
          [t.entregar, entregar, true],
        ] as const
      ).map(([nombre, lugar, fin]) => (
        <View
          key={nombre}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingVertical: 12,
            paddingHorizontal: 14,
            borderTopWidth: fin ? 1 : 0,
            borderTopColor: COLOR.borde,
          }}
        >
          <View
            style={{
              width: 12,
              height: 12,
              borderWidth: 3,
              borderRadius: fin ? 3 : 6,
              borderColor: fin ? COLOR.marca : COLOR.texto,
              backgroundColor: fin ? COLOR.marca : COLOR.blanco,
            }}
          />
          <View style={{ flex: 1 }}>
            <Text style={[LETRA.pequeno, { fontWeight: '600' }]}>{nombre}</Text>
            <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '700', color: COLOR.texto }}>
              {lugar}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** El conductor: su inicial en un círculo negro, su nombre y una línea; a la derecha, el chat. */
export function TarjetaConductor({
  nombre,
  detalle,
  extra,
  alChat,
  etiquetaChat,
}: {
  nombre: string;
  detalle: string;
  extra?: ReactNode;
  alChat?: () => void;
  etiquetaChat?: string;
}) {
  return (
    <View
      testID="camiones-conductor"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderWidth: 1,
        borderColor: COLOR.borde,
        borderRadius: RADIO.l,
        paddingVertical: 12,
        paddingHorizontal: 14,
      }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: COLOR.texto,
        }}
      >
        <Text style={[LETRA.tarjeta, { color: COLOR.blanco }]}>
          {nombre.charAt(0).toUpperCase()}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={LETRA.cuerpoFuerte}>{nombre}</Text>
        <Text style={LETRA.secundario}>{detalle}</Text>
        {extra}
      </View>
      {alChat ? (
        <Pressable
          onPress={alChat}
          accessibilityRole="button"
          accessibilityLabel={etiquetaChat}
          testID="camiones-viva-chat"
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: COLOR.superficie,
          }}
        >
          <Icono nombre="chatbubble-outline" tamano={22} color={COLOR.texto} />
        </Pressable>
      ) : null}
    </View>
  );
}

import { Image, View, type ImageStyle } from 'react-native';
import {
  type AcuerdoDeCamion,
  type CamionPublico,
  type Idioma,
  MARCA_VERIFICADO,
  PASOS_CAMION,
  type PasoCamion,
  diasParaElViaje,
  formatearMonto,
  numeroDePaso,
} from '@tumbite/compartido';
import { COLOR, Icono, LETRA, RADIO, Text, useFotoPrivada } from '@tumbite/movil';
import c350 from '../../assets/inicio-nuevo/carga-350.png';
import cava from '../../assets/inicio-nuevo/carga-cava.png';
import mudanza from '../../assets/inicio-nuevo/carga-mudanza.png';
import pickup from '../../assets/inicio-nuevo/carga-pickup.png';
import refrigerado from '../../assets/inicio-nuevo/carga-refrigerado.png';
import van from '../../assets/inicio-nuevo/carga-van.png';
import { diaLargo, hoyDelTelefono, nombreDePaso, textosCamiones } from './textos';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela, visible desde cualquier país. Las piezas que
 * comparten las pantallas de Camiones del cliente: la foto del aviso, la marca de verificado, el estado
 * de conexión, la franja verde de cinco pasos y el resumen del acuerdo.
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

/** «Conectado» en verde o «Desconectado» en gris. Los dos se pueden contratar. */
export function EstadoConexion({ conectado, idioma }: { conectado: boolean; idioma: Idioma }) {
  const t = textosCamiones(idioma);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View
        style={{
          width: 8,
          height: 8,
          borderRadius: 4,
          backgroundColor: conectado ? COLOR.exitoVivo : COLOR.iconoApagado,
        }}
      />
      <Text
        style={[
          LETRA.pequeno,
          { color: conectado ? COLOR.exito : COLOR.textoSuave, flexShrink: 1 },
        ]}
      >
        {conectado ? t.conectado : t.desconectado}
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
        style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
        testID="camiones-verificado"
      >
        <Icono nombre="shield-checkmark" tamano={14} color={COLOR.exito} />
        <Text style={[LETRA.pequeno, { color: COLOR.exito, flexShrink: 1 }]}>{m.corto}</Text>
      </View>
    );
  return (
    <View
      testID="camiones-verificado"
      style={{
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
        backgroundColor: COLOR.exitoSuave,
        borderRadius: RADIO.m,
        padding: 12,
      }}
    >
      <Icono nombre="shield-checkmark" tamano={22} color={COLOR.exito} />
      <View style={{ flex: 1 }}>
        <Text style={[LETRA.tarjeta, { color: COLOR.exito }]}>{m.titulo}</Text>
        <Text style={[LETRA.pequeno, { color: COLOR.exito }]}>{m.cuerpo}</Text>
      </View>
    </View>
  );
}

/** Las estrellas del conductor y cuántos fletes lleva; sin calificaciones todavía, «Nuevo en Divoox». */
export function Reputacion({
  camion,
  idioma,
}: {
  camion: Pick<CamionPublico, 'estrellas' | 'viajes'>;
  idioma: Idioma;
}) {
  const t = textosCamiones(idioma);
  if (camion.estrellas == null)
    return (
      <Text style={LETRA.pequeno}>
        {camion.viajes > 0 ? t.viajes(camion.viajes) : t.nuevoEnDivoox}
      </Text>
    );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icono nombre="star" tamano={13} color={COLOR.texto} />
      <Text style={[LETRA.pequeno, { flexShrink: 1 }]}>
        {`${camion.estrellas.toFixed(1)} · ${t.viajes(camion.viajes)}`}
      </Text>
    </View>
  );
}

/**
 * La franja verde de cinco pasos: Contratado, Carga recogida, En viaje, Entregado, Pagado. Lo cumplido
 * va en verde; el paso de ahora, con su nombre debajo. Antes de recoger dice cuántos días faltan.
 */
export function FranjaPasos({
  paso,
  dia,
  idioma,
}: {
  paso: PasoCamion;
  dia: string;
  idioma: Idioma;
}) {
  const t = textosCamiones(idioma);
  const actual = numeroDePaso(paso);
  return (
    <View
      testID="camiones-franja"
      accessibilityRole="progressbar"
      accessibilityLabel={`${nombreDePaso(idioma, paso)}, ${actual} / ${PASOS_CAMION.length}`}
      accessibilityValue={{ min: 1, max: PASOS_CAMION.length, now: actual }}
      style={{ gap: 8 }}
    >
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {PASOS_CAMION.map((p, i) => (
          <View
            key={p}
            testID={`camiones-franja-${p}${i < actual ? '-hecho' : ''}`}
            style={{
              flex: 1,
              height: 8,
              borderRadius: 4,
              backgroundColor: i < actual ? COLOR.exito : COLOR.superficieFuerte,
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={[LETRA.tarjeta, { color: COLOR.exito, flexShrink: 1 }]}>
          {nombreDePaso(idioma, paso)}
        </Text>
        {paso === 'contratado' ? (
          <Text style={[LETRA.secundario, { flexShrink: 1, textAlign: 'right' }]}>
            {t.faltan(diasParaElViaje(dia, hoyDelTelefono()))}
          </Text>
        ) : (
          <Text style={LETRA.secundario}>{`${actual} / ${PASOS_CAMION.length}`}</Text>
        )}
      </View>
    </View>
  );
}

/** Lo que dice un acuerdo: qué se lleva, de dónde a dónde, qué día y el precio. */
export function ResumenAcuerdo({
  acuerdo,
  idioma,
}: {
  acuerdo: Pick<
    AcuerdoDeCamion,
    'queLleva' | 'recoger' | 'entregar' | 'dia' | 'precio' | 'moneda' | 'adelanto' | 'camion'
  >;
  idioma: Idioma;
}) {
  const t = textosCamiones(idioma);
  return (
    <View style={{ gap: 8 }}>
      <Text style={LETRA.cuerpoFuerte}>{acuerdo.queLleva}</Text>
      <Ruta recoger={acuerdo.recoger} entregar={acuerdo.entregar} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icono nombre="calendar-outline" tamano={16} color={COLOR.textoSuave} />
        <Text style={[LETRA.secundario, { flex: 1 }]}>{diaLargo(acuerdo.dia, idioma)}</Text>
      </View>
      {acuerdo.camion ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icono nombre="bus-outline" tamano={16} color={COLOR.textoSuave} />
          <Text style={[LETRA.secundario, { flex: 1 }]}>{acuerdo.camion}</Text>
        </View>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          borderTopWidth: 1,
          borderTopColor: COLOR.borde,
          paddingTop: 8,
        }}
      >
        <Text style={[LETRA.secundario, { flex: 1 }]}>{t.precio}</Text>
        <Text style={LETRA.cifra} testID="camiones-acuerdo-precio">
          {formatearMonto(acuerdo.precio, acuerdo.moneda, idioma)}
        </Text>
      </View>
      {acuerdo.adelanto > 0 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={[LETRA.secundario, { flex: 1 }]}>{t.adelanto}</Text>
          <Text style={LETRA.cuerpoFuerte}>
            {formatearMonto(acuerdo.adelanto, acuerdo.moneda, idioma)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** De dónde a dónde, con sus dos puntos. */
export function Ruta({ recoger, entregar }: { recoger: string; entregar: string }) {
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icono nombre="ellipse-outline" tamano={14} color={COLOR.textoSuave} />
        <Text style={[LETRA.secundario, { flex: 1 }]}>{recoger}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icono nombre="location-outline" tamano={14} color={COLOR.textoSuave} />
        <Text style={[LETRA.secundario, { flex: 1 }]}>{entregar}</Text>
      </View>
    </View>
  );
}

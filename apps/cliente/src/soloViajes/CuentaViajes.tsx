import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ErrorApi, enIdioma } from '@tumbite/compartido';
import {
  AjusteMapa,
  Boton,
  C,
  FilaGrupoZona,
  MenuCuenta,
  RUTA_AJUSTES_SIN_MENU,
  MisCasos,
  PersonasBloqueadas,
  PreferenciaSms,
  RedesSociales,
  ReportarProblema,
  TEXTOS_MOVIL,
  TarjetaRegaloCuenta,
  Text,
  URL_SERVIDOR,
  VersionInstalada,
  abrirPanel,
  capturasConCamara,
  e,
  selectorDeCapturas,
  useSesion,
} from '@tumbite/movil';
import { ANCHO_MAX, Encabezado } from '../comida/piezas';
import { conCuenta } from '../ConCuenta';
import { TEXTOS_FIJOS } from '../viajes/textosFijos';
import { BarraViajes } from './BarraViajes';
import { textosViajes } from './textos';
import { CodigoDeViaje } from '../viajes/CodigoDeViaje';

/** C-CAMARA-EN-TODA-SUBIDA: la cámara del teléfono, para la pieza común «Tomar foto». */
const CAMARA = {
  pedirPermiso: () => ImagePicker.requestCameraPermissionsAsync(),
  tomar: () => ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 }),
};

type Tarjeta = { id: string; marca: string; ultimos4: string; vence: string };

/**
 * C-IPHONE-SOLO-VIAJES: «Mi cuenta» de la variante «viajes». Lo mismo que la cuenta de siempre para
 * quien viaja (viajes fijos, conductores de confianza, tarjetas guardadas, datos, ayuda, ajustes y
 * cerrar sesión), sin pedidos de comida, Plus, tarjetas de regalo, referidos ni paquetes.
 */
function CuentaViajes() {
  const { api, idioma, usuario, salir } = useSesion();
  const tm = enIdioma(TEXTOS_MOVIL, idioma);
  const tv = textosViajes(idioma);
  const t = tv.cuenta;
  const tf = enIdioma(TEXTOS_FIJOS, idioma);
  const [tarjetas, setTarjetas] = useState<Tarjeta[] | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [error, setError] = useState('');

  const cargar = useCallback(() => {
    api
      .pedir<{ tarjetas: Tarjeta[] }>('GET', '/datos/mis-tarjetas')
      .then((r) => setTarjetas(r.tarjetas))
      .catch(() => setTarjetas([]));
  }, [api]);
  useEffect(cargar, [cargar]);

  async function quitar(id: string) {
    setError('');
    try {
      await api.pedir('POST', `/datos/mis-tarjetas/${id}/quitar`, {});
      setConfirmar(null);
      setMenu(null);
      cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#F6F6F6' }} edges={['top', 'left', 'right']}>
      <Encabezado
        titulo={t.titulo}
        alVolver={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        etiquetaVolver={textosViajes(idioma).volver}
      />
      <ScrollView
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 32,
          width: '100%',
          maxWidth: ANCHO_MAX,
          alignSelf: 'center',
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={{ fontWeight: '700' }}>{usuario?.nombre}</Text>
        <Text style={{ color: '#666B73', marginBottom: 16 }}>{usuario?.correo}</Text>
        {/* C-REGALO-TODAS: la tarjeta regalo también en Mi cuenta. */}
        <View style={{ marginBottom: 16 }}>
          <TarjetaRegaloCuenta quien="pasajero" />
        </View>
        {/* C-GRUPOS-POR-PUBLICO: el grupo de CLIENTES de su zona, siempre a mano. */}
        <FilaGrupoZona rol="cliente" />
        {error ? (
          <Text style={[e.error, { marginBottom: 8 }]} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}

        {/* C-VIAJES-FIJOS y C-CONDUCTOR-CONFIANZA: en la cuenta, como «Saved places» de Uber. */}
        {(
          [
            // El detalle es el de la variante: el general habla también de entregas, que aquí no van.
            ['/fixed-rides', tf.fijos, tv.fijos[1], 'ir-viajes-fijos'],
            [
              '/trusted-drivers',
              tf.conductores,
              tf.entradaConfianzaDetalle,
              'ir-conductores-confianza',
            ],
          ] as const
        ).map(([ruta, titulo, detalle, id]) => (
          <Pressable
            key={ruta}
            onPress={() => router.push(ruta)}
            accessibilityRole="link"
            accessibilityLabel={`${titulo}. ${detalle}`}
            testID={id}
            style={[
              e.tarjeta,
              {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700' }}>{titulo}</Text>
              <Text style={{ color: '#666B73', fontSize: 13 }}>{detalle}</Text>
            </View>
            <Text style={{ fontWeight: '700' }}>›</Text>
          </Pressable>
        ))}

        {/* El título sale con su contenido: nunca un título solo mientras carga. */}
        {tarjetas ? <Text style={estilos.subtitulo}>{t.tarjetas}</Text> : null}
        {tarjetas?.length === 0 ? <Text style={e.tarjeta}>{t.sinTarjetas}</Text> : null}
        {tarjetas?.map((x) => (
          <View key={x.id} style={e.tarjeta}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, fontWeight: '700' }}>
                {x.marca.toUpperCase()} •••• {x.ultimos4}{' '}
                <Text style={{ fontWeight: '400', color: '#666B73' }}>
                  {t.vence} {x.vence}
                </Text>
              </Text>
              {/* Quitar la tarjeta va escondido en los tres puntos y con confirmación. */}
              <Pressable
                onPress={() => setMenu(menu === x.id ? null : x.id)}
                accessibilityRole="button"
                accessibilityLabel={t.opciones}
                hitSlop={8}
                style={{ padding: 8 }}
              >
                <Text style={{ fontSize: 22 }}>⋮</Text>
              </Pressable>
            </View>
            {menu === x.id && confirmar !== x.id ? (
              <Text style={[e.enlace, { color: C.primario }]} onPress={() => setConfirmar(x.id)}>
                {t.quitar}
              </Text>
            ) : null}
            {confirmar === x.id ? (
              <View>
                <Text style={{ marginVertical: 8 }}>{t.seguro}</Text>
                <Boton texto={t.si} alTocar={() => void quitar(x.id)} />
                <Text style={e.enlace} onPress={() => setConfirmar(null)}>
                  {t.no}
                </Text>
              </View>
            ) : null}
          </View>
        ))}

        <Text style={estilos.subtitulo}>{t.datos}</Text>
        <Boton
          texto={t.editarDatos}
          alTocar={() => void abrirPanel(api, URL_SERVIDOR, RUTA_AJUSTES_SIN_MENU, idioma)}
          secundario
        />

        <Text style={estilos.subtitulo}>{t.ayuda}</Text>
        <ReportarProblema />
        {/* C-AYUDA-EN-LA-APP: los casos y su chat con Soporte, sin salir a la web. */}
        <MisCasos
          elegirCapturas={capturasConCamara(
            selectorDeCapturas(
              ImagePicker.launchImageLibraryAsync,
              ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
            ),
            CAMARA,
            idioma,
          )}
        />

        {/* C-SMS-CONSENTIMIENTO: aceptar o retirar los SMS desde la cuenta. */}
        <View style={{ marginTop: 20 }}>
          <PreferenciaSms />
        </View>
        {/* C-MAPA-DIA-NOCHE: colores del mapa (automático, claro u oscuro). */}
        {/* C-VIAJE-SIN-PIN: el código de viaje es opcional y viene apagado. */}
        <View style={{ marginTop: 20 }}>
          <CodigoDeViaje />
        </View>
        <View style={{ marginTop: 20 }}>
          <AjusteMapa />
        </View>
        {/* C-MODERACION: a quién bloqueó y «Desbloquear». */}
        <View style={{ marginTop: 20 }}>
          <PersonasBloqueadas />
        </View>
        {/* C-REDES-SOCIALES: «Síguenos en redes», al final y antes de «Cerrar sesión». */}
        <View style={{ marginTop: 20 }}>
          <RedesSociales />
        </View>
        <View style={{ marginTop: 20, gap: 8 }}>
          <Boton texto={tm.salir} alTocar={() => void salir()} secundario />
          <MenuCuenta soloAjustes />
        </View>
        {/* C-VERSION-VISIBLE: versión y compilación instaladas, para soporte. */}
        <VersionInstalada />
      </ScrollView>
      <BarraViajes idioma={idioma} activa="cuenta" />
    </SafeAreaView>
  );
}

const estilos = {
  subtitulo: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: C.secundario,
    marginTop: 16,
    marginBottom: 8,
  },
};

export default conCuenta(CuentaViajes);

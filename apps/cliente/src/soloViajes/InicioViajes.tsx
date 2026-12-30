import { useCallback, useMemo, useRef } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MS_CERCA_PORTADA, cercaDe, textosCerca } from '@tumbite/compartido';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import {
  AvisoActivarAvisos,
  AvisoCorreo,
  C,
  COLOR,
  Icono,
  type NombreIcono,
  SelectorIdioma,
  TarjetaRegaloCuenta,
  Text,
  useSesion,
} from '@tumbite/movil';
import { BarraDeArribaClara } from '../BarraDeArribaClara';
import logoOscuro from '../../assets/inicio-nuevo/logo-oscuro.png';
import heroeCarro from '../../assets/inicio-nuevo/heroe-carro.webp';
import { CercaInicio } from '../cerca/CercaInicio';
import { useCerca } from '../cerca/useCerca';
import { EntrarViajes } from './EntrarViajes';
import { RepetirUltimoViaje } from '../inicio/RepetirUltimoViaje';
import { useAvisos } from '../inicio/useAvisos';
import { useServicios } from '../inicio/useServicios';
import { IMG_VIAJE } from '../viajes/recursosViaje';
import { useVolverAlViaje } from '../viajes/useVolverAlViaje';
import { SERVICIOS_QUE_PINTA } from '../variante';
import { AVISO_OTRO_SERVICIO } from '../viajes/rutaDelViaje';
import { BarraViajes } from './BarraViajes';
import { servicioEnZona } from './servicioEnZona';
import { usePuntoConocido } from './usePuntoConocido';
import { textosViajes } from './textos';

const ANCHO = 640;
const SOMBRA = {
  shadowColor: '#101010',
  shadowOpacity: 0.1,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 3,
} as const;

/** Los servicios que pinta esta compilación: nunca uno que no declare. */
const DECLARADOS = SERVICIOS_QUE_PINTA ?? ['moto', 'carro'];

/**
 * C-IPHONE-SOLO-VIAJES (11 dic 2026, Richard por Gerencia): el inicio de la variante «viajes». Arriba
 * la portada de la marca con la campana y el idioma; debajo, Moto y Carro en grande. Los dos abren
 * SIEMPRE la pantalla de viaje, donde se elige la recogida. Si en la zona de la persona no hay ese
 * servicio, el botón lo dice aquí (`servicioEnZona`). Nada de «próximamente» ni de servicios que esta compilación no declara.
 */
export function InicioViajes() {
  const { api, idioma, usuario, cambiarIdioma } = useSesion();
  const t = textosViajes(idioma);
  // C-VOLVER-AL-VIAJE: con un viaje en curso, al abrir la app se vuelve a ese viaje.
  useVolverAlViaje(api, Boolean(usuario));
  // El catálogo llega ya filtrado por lo que la app declara (C-APP-DECLARA-LO-QUE-PINTA). Se pinta lo
  // declarado que el catálogo conoce; mientras carga, lo declarado.
  const { punto, listo } = usePuntoConocido();
  const catalogo = useServicios(api, punto);
  // C-CERCA-ANTES-DE-PEDIR: en unos cuántos minutos llega una moto o un carro, antes de pedir.
  const libres = useCerca(punto, { cadaMs: MS_CERCA_PORTADA });
  const minutosDe = (id: string) => {
    const c = libres.datos ? cercaDe(libres.datos, id === 'carro' ? 'carro' : 'moto') : null;
    return c?.abierto ? c.minutos : null;
  };
  const sabemosDonde = listo && Boolean(punto || (usuario && catalogo?.zona));
  const { aviso } = useLocalSearchParams<{ aviso?: string }>();
  const servicios = useMemo(() => {
    const conocidos = catalogo ? new Set(catalogo.servicios.map((s) => s.id)) : null;
    return DECLARADOS.filter((id) => !conocidos || conocidos.has(id));
  }, [catalogo]);
  const campana = useAvisos(api, null, Boolean(usuario));
  // C-CAMPANA-SE-VACIA: al volver al inicio se vuelve a leer la campana.
  const recargar = campana.recargar;
  const primeraVez = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (primeraVez.current) {
        primeraVez.current = false;
        return;
      }
      void recargar();
    }, [recargar]),
  );
  const pendientes = campana.datos?.sinLeer ?? 0;
  const aViaje = (servicio: string) => router.push({ pathname: '/ride', params: { servicio } });
  const filas: { clave: string; icono: NombreIcono; textos: string[]; ruta: string }[] = [
    { clave: 'mis-viajes', icono: 'time-outline', textos: t.misViajes, ruta: '/rides' },
    { clave: 'viajes-fijos', icono: 'repeat-outline', textos: t.fijos, ruta: '/fixed-rides' },
    {
      clave: 'conductores-confianza',
      icono: 'shield-checkmark-outline',
      textos: t.confianza,
      ruta: '/trusted-drivers',
    },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} edges={['left', 'right']}>
      <BarraDeArribaClara />
      <ScrollView
        testID="portada-viajes"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 28 }}
      >
        <View style={{ backgroundColor: '#1A0607' }}>
          <SafeAreaView edges={['top']} style={{ backgroundColor: '#3A0A0E' }} />
          <View style={e.ancho}>
            <View style={e.portada} testID="inicio-portada">
              <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
                <Defs>
                  <LinearGradient id="fondoViajes" x1="0" y1="0" x2="0.6" y2="1">
                    <Stop offset="0" stopColor="#3A0A0E" />
                    <Stop offset="0.55" stopColor="#1A0607" />
                    <Stop offset="1" stopColor="#101010" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100" height="100" fill="url(#fondoViajes)" />
              </Svg>
              <View style={e.imagenPortada} pointerEvents="none">
                <Image
                  source={heroeCarro}
                  style={{ width: '100%', height: '100%' }}
                  resizeMode="contain"
                  accessibilityIgnoresInvertColors
                />
              </View>
              <View style={e.cabeza}>
                <Image
                  source={logoOscuro}
                  style={{ width: 122, height: 30 }}
                  resizeMode="contain"
                  accessibilityRole="image"
                  accessibilityLabel="Divoox"
                  testID="inicio-logo"
                />
                <View style={{ flex: 1 }} />
                <Pressable
                  onPress={() => router.push('/notifications')}
                  accessibilityRole="button"
                  accessibilityLabel={pendientes ? `${t.campana} (${pendientes})` : t.campana}
                  hitSlop={6}
                  style={e.campana}
                  testID="inicio-campana"
                >
                  <Icono nombre="notifications-outline" tamano={20} color="#FFFFFF" />
                  {pendientes > 0 ? <View testID="campana-punto" style={e.punto} /> : null}
                </Pressable>
                <SelectorIdioma idioma={idioma} cambiar={cambiarIdioma} />
              </View>
              <View style={e.cuerpo}>
                <Text style={e.titular} maxFontSizeMultiplier={1.2} accessibilityRole="header">
                  {t.titular}
                </Text>
                <Text style={e.bajada} maxFontSizeMultiplier={1.3}>
                  {t.bajada}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View style={e.ancho}>
          {aviso === AVISO_OTRO_SERVICIO ? (
            <View style={e.aviso} testID="aviso-otro-servicio" accessibilityRole="alert">
              <Text style={e.filaTitulo}>{t.otroServicio.titulo}</Text>
              <Text style={e.filaDetalle}>{t.otroServicio.detalle}</Text>
            </View>
          ) : null}
          <View style={e.servicios} testID="servicios-inicio">
            {servicios.map((id) => {
              const [nombre, detalle] = id === 'carro' ? t.servicios.carro : t.servicios.moto;
              const estado = servicioEnZona(catalogo, id, sabemosDonde);
              const sin = estado === 'en_pausa' ? t.enPausa : t.sinServicio;
              const boton = estado === 'abierto' ? t.pedir(nombre) : sin.boton;
              const minutos = estado === 'abierto' ? minutosDe(id) : null;
              const debajo =
                minutos != null
                  ? textosCerca(idioma).aMinutos(minutos)
                  : estado === 'abierto'
                    ? detalle
                    : sin.detalle;
              return (
                <Pressable
                  key={id}
                  onPress={() => aViaje(id)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    estado === 'abierto' ? `${boton}. ${debajo}` : `${nombre}. ${boton}. ${debajo}`
                  }
                  testID={`servicio-${id}`}
                  style={({ pressed }) => [
                    e.servicio,
                    SOMBRA,
                    pressed && { transform: [{ scale: 0.98 }] },
                  ]}
                >
                  <Image
                    source={id === 'carro' ? IMG_VIAJE.carros.estandar : IMG_VIAJE.moto}
                    style={{ width: 112, height: 72 }}
                    resizeMode="contain"
                    accessibilityIgnoresInvertColors
                  />
                  <Text style={e.servicioNombre} maxFontSizeMultiplier={1.3}>
                    {nombre}
                  </Text>
                  <Text
                    style={[e.servicioDetalle, minutos != null && e.servicioMinutos]}
                    maxFontSizeMultiplier={1.3}
                  >
                    {debajo}
                  </Text>
                  <View
                    style={[e.servicioBoton, estado !== 'abierto' && e.servicioBotonSin]}
                    testID={`servicio-${id}-${estado}`}
                  >
                    <Text
                      style={[
                        e.servicioBotonTexto,
                        estado !== 'abierto' && { color: C.secundario, textAlign: 'center' },
                      ]}
                      maxFontSizeMultiplier={1.2}
                    >
                      {boton}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <CercaInicio cerca={libres} punto={punto} conTarjetas={false} />
          <View style={{ paddingHorizontal: 16 }}>
            {/* C-AVISOS-PARA-TODOS: sin avisos no se entera de que su conductor llegó. */}
            <AvisoActivarAvisos app="cliente" estilo={{ marginTop: 14 }} />
          </View>
          {usuario ? <AvisoCorreo /> : <EntrarViajes idioma={idioma} />}
          {/* C-REGALO-TODAS: la tarjeta regalo, si tiene o le toca regalo para sus viajes. */}
          {usuario ? (
            <View style={{ marginTop: 14 }}>
              <TarjetaRegaloCuenta quien="pasajero" />
            </View>
          ) : null}
          {/* C-MISMA-RUTA: el último viaje, para pedirlo otra vez de un toque. */}
          <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
            <RepetirUltimoViaje />
          </View>

          <Text style={e.subtitulo} accessibilityRole="header">
            {t.tambien}
          </Text>
          <View style={[e.lista, SOMBRA]}>
            {filas.map((f, i) => (
              <Pressable
                key={f.clave}
                onPress={() => router.push(f.ruta as never)}
                accessibilityRole="button"
                accessibilityLabel={`${f.textos[0]}. ${f.textos[1]}`}
                testID={`ir-${f.clave}`}
                style={[e.fila, i > 0 && e.filaLinea]}
              >
                <View style={e.filaIcono}>
                  <Icono nombre={f.icono} tamano={20} color={C.secundario} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={e.filaTitulo}>{f.textos[0]}</Text>
                  <Text style={e.filaDetalle}>{f.textos[1]}</Text>
                </View>
                <Icono nombre="chevron-forward" tamano={18} color={COLOR.textoSuave} />
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
      <BarraViajes idioma={idioma} activa="inicio" />
    </SafeAreaView>
  );
}

const e = StyleSheet.create({
  ancho: { width: '100%', maxWidth: ANCHO, alignSelf: 'center' },
  portada: { minHeight: 214, overflow: 'hidden', paddingBottom: 22 },
  imagenPortada: { position: 'absolute', right: -18, bottom: 0, width: '52%', height: '74%' },
  cabeza: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  campana: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  punto: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: C.primario,
    borderWidth: 1.5,
    borderColor: '#1A0607',
  },
  cuerpo: { paddingHorizontal: 16, paddingTop: 30, width: '54%' },
  titular: { color: '#FFFFFF', fontSize: 30, lineHeight: 36, fontWeight: '700' },
  bajada: { color: '#E6D9DA', fontSize: 14, lineHeight: 20, marginTop: 8 },
  servicios: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, marginTop: 16 },
  servicio: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#ECEDEF',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 12,
  },
  servicioNombre: { fontSize: 20, fontWeight: '700', color: C.secundario, marginTop: 8 },
  servicioDetalle: { fontSize: 13, color: COLOR.textoSuave, textAlign: 'center', marginTop: 2 },
  servicioMinutos: { color: C.exito, fontWeight: '700' },
  servicioBoton: {
    alignSelf: 'stretch',
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: C.primario,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    paddingHorizontal: 8,
  },
  servicioBotonSin: { backgroundColor: '#F4F5F7', borderWidth: 1, borderColor: '#D6D8DC' },
  aviso: {
    marginHorizontal: 16,
    marginTop: 16,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D6D8DC',
    backgroundColor: '#FFFFFF',
  },
  servicioBotonTexto: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  subtitulo: {
    fontSize: 18,
    fontWeight: '700',
    color: C.secundario,
    marginTop: 22,
    marginBottom: 10,
    paddingHorizontal: 16,
  },
  lista: {
    marginHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#ECEDEF',
  },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 64 },
  filaLinea: { borderTopWidth: 1, borderTopColor: '#F0F1F3' },
  filaIcono: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F4F5F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filaTitulo: { fontWeight: '700', color: C.secundario, fontSize: 15 },
  filaDetalle: { color: COLOR.textoSuave, fontSize: 13, marginTop: 1 },
});

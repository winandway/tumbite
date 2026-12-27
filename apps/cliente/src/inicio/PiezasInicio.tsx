import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import {
  type BannerInicio,
  ErrorApi,
  type Idioma,
  type ServicioCatalogo,
} from '@tumbite/compartido';
import { C, COLOR, Icono, SelectorIdioma, Text } from '@tumbite/movil';
import { HojaAbajo } from './HojaAbajo';
import { IMG_NUEVO } from './recursosNuevo';
import { textosInicioNuevo } from './textosNuevo';

const SOMBRA = {
  shadowColor: '#101010',
  shadowOpacity: 0.1,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 3,
} as const;

/**
 * C-INICIO-NUEVO (borrador aprobado, 17 nov 2026): la portada de arriba. Fondo oscuro degradado,
 * logo para fondo oscuro, campana, selector de idioma estilo Amazon, titular e imagen. El banner sale
 * del administrador de banners (o del respaldo local) y cambia cada vez que se abre la app.
 */
export function PortadaRotativa({
  idioma,
  cambiarIdioma,
  banner,
  pendientes,
  alCampana,
  alTocar,
}: {
  idioma: Idioma;
  cambiarIdioma: (i: Idioma) => void;
  /** null mientras se elige (llega la ciudad): la portada sale sin titular ni imagen. */
  banner: BannerInicio | null;
  pendientes: number;
  alCampana: () => void;
  alTocar: (b: BannerInicio) => void;
}) {
  const t = textosInicioNuevo(idioma);
  const fuente = !banner
    ? null
    : banner.imagen
      ? { uri: banner.imagen }
      : banner.local
        ? IMG_NUEVO.heroes[banner.local]
        : null;
  const foto = Boolean(banner?.imagen);
  return (
    <View style={p.portada} testID="inicio-portada">
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="g" x1="0" y1="0" x2="0.6" y2="1">
            <Stop offset="0" stopColor="#3A0A0E" />
            <Stop offset="0.55" stopColor="#1A0607" />
            <Stop offset="1" stopColor="#101010" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#g)" />
      </Svg>
      {/* C-PORTADA-FUNDIDA (18 nov 2026): la imagen ocupa la mitad derecha a sangre, de arriba abajo,
          y se desvanece hacia la izquierda en el degradado, como la tarjeta de promociones. Así
          también una foto del administrador de banners con su propio fondo se integra. */}
      <View style={p.imagenPortada} pointerEvents="none" testID="portada-imagen">
        {fuente ? (
          <Image
            source={fuente}
            style={foto ? p.fotoPortada : p.dibujoPortada}
            resizeMode={foto ? 'cover' : 'contain'}
            accessibilityIgnoresInvertColors
          />
        ) : null}
        <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id="fundido" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#1C0708" stopOpacity={1} />
              <Stop offset="0.3" stopColor="#1C0708" stopOpacity={foto ? 0.85 : 0} />
              <Stop offset="0.65" stopColor="#1C0708" stopOpacity={foto ? 0.35 : 0} />
              <Stop offset="1" stopColor="#1C0708" stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id="fundidoAbajo" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#120506" stopOpacity={foto ? 0.7 : 0} />
              <Stop offset="0.3" stopColor="#120506" stopOpacity={0} />
              <Stop offset="0.7" stopColor="#120506" stopOpacity={0} />
              <Stop offset="1" stopColor="#120506" stopOpacity={foto ? 0.85 : 0} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#fundido)" />
          <Rect x="0" y="0" width="100" height="100" fill="url(#fundidoAbajo)" />
        </Svg>
      </View>
      <View style={p.cabeza}>
        <Image
          source={IMG_NUEVO.logoOscuro}
          style={{ width: 122, height: 30 }}
          resizeMode="contain"
          accessibilityRole="image"
          accessibilityLabel="Divoox"
          testID="inicio-logo"
        />
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={alCampana}
          accessibilityRole="button"
          accessibilityLabel={pendientes ? `${t.campana} (${pendientes})` : t.campana}
          hitSlop={6}
          style={p.campana}
        >
          <Icono nombre="notifications-outline" tamano={20} color="#FFFFFF" />
          {pendientes > 0 ? <View testID="campana-punto" style={p.punto} /> : null}
        </Pressable>
        <SelectorIdioma idioma={idioma} cambiar={cambiarIdioma} />
      </View>
      {banner ? (
        <Pressable
          onPress={() => alTocar(banner)}
          accessibilityRole="button"
          accessibilityLabel={banner.titulo}
          testID={`portada-${banner.id}`}
          style={p.cuerpo}
        >
          {/* C-BANNER-SIN-CORTES: el titular nunca se corta; ocupa los renglones que necesite. */}
          <Text style={p.titular} maxFontSizeMultiplier={1.2}>
            {banner.titulo}
          </Text>
        </Pressable>
      ) : (
        <View style={p.cuerpo} testID="portada-eligiendo" />
      )}
    </View>
  );
}

/** «Entregar en / Ubicación actual», montada sobre la portada (sombra suave). */
export function TarjetaEntregarEn({
  idioma,
  direccion,
  alTocar,
}: {
  idioma: Idioma;
  direccion: string;
  alTocar: () => void;
}) {
  const t = textosInicioNuevo(idioma);
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={`${t.entregarEn}: ${direccion}`}
      testID="inicio-direccion"
      style={[p.entregar, SOMBRA]}
    >
      <Icono nombre="location-outline" tamano={22} color={C.acento} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 12, color: COLOR.textoSuave, fontWeight: '600' }}>
          {t.entregarEn}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text
            numberOfLines={1}
            style={{ fontSize: 16, fontWeight: '700', color: C.secundario, flexShrink: 1 }}
          >
            {direccion}
          </Text>
          <Icono nombre="chevron-down" tamano={14} color={C.secundario} />
        </View>
      </View>
    </Pressable>
  );
}

/** Un cuadro de la cuadrícula: dibujo, nombre en un renglón y, si lo lleva, su apellido entre paréntesis. */
function Cuadro({
  testID,
  etiqueta,
  nombre,
  sub,
  alTocar,
  abierto,
  children,
}: {
  testID: string;
  etiqueta: string;
  nombre: string;
  sub: string;
  alTocar: () => void;
  /** Solo «Más servicios»: si sus filas están desplegadas (lo lee el lector de pantalla). */
  abierto?: boolean;
  children: ReactNode;
}) {
  // La web no achica la letra sola: con una palabra larga («Conductores») la partía por la mitad.
  const palabraLarga = Platform.OS === 'web' && nombre.split(' ').some((x) => x.length > 10);
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={abierto === undefined ? undefined : { expanded: abierto }}
      testID={testID}
      style={({ pressed }) => [p.serv, SOMBRA, pressed && { transform: [{ scale: 0.96 }] }]}
    >
      {children}
      {/* C-OCHO-ICONOS-SIEMPRE: los ocho nombres en UN renglón, como el borrador, también con
          la letra grande del sistema en un teléfono de 360: el teléfono achica la letra para
          que quepa (nunca puntos suspensivos). La web no sabe achicarla: ahí, antes que
          cortar, deja un segundo renglón. */}
      <Text
        numberOfLines={Platform.OS === 'web' ? 2 : 1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        maxFontSizeMultiplier={1.15}
        style={palabraLarga ? p.servNombreLargo : p.servNombre}
      >
        {nombre}
      </Text>
      {sub ? (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          maxFontSizeMultiplier={1.15}
          style={palabraLarga ? p.servSubLargo : p.servSub}
        >
          {sub}
        </Text>
      ) : null}
    </Pressable>
  );
}

const DIBUJO = { height: 40, width: 58 } as const;

/**
 * Ocho servicios en cuatro columnas, tarjetas pequeñas con sombra suave. C-CAMIONES-CLASIFICADOS
 * (26 dic 2026, dictado por Richard): «Más servicios» ya no sube una hoja; la cuadrícula crece hacia
 * abajo en la misma pantalla con más filas de cuadros iguales, y tocarlo otra vez las recoge.
 */
export function CuadriculaServicios({
  idioma,
  lista,
  ordenado,
  alTocar,
  mas,
}: {
  idioma: Idioma;
  lista: ServicioCatalogo[];
  ordenado: boolean;
  alTocar: (s: ServicioCatalogo) => void;
  mas: { abierto: boolean; items: ItemMas[] };
}) {
  const t = textosInicioNuevo(idioma);
  return (
    <View testID="servicios-inicio" style={{ paddingHorizontal: 16, paddingTop: 14 }}>
      {ordenado ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
          <Icono nombre="swap-horizontal" tamano={16} color={COLOR.textoSuave} />
          <Text style={{ color: COLOR.textoSuave, fontSize: 13, flexShrink: 1 }} testID="orden-uso">
            {t.ordenUso}
          </Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {lista.map((s) => {
          const [nombre, sub] = t.servicios[s.id] ?? [s.nombre, ''];
          return (
            <Cuadro
              key={s.id}
              testID={`servicio-${s.id}`}
              etiqueta={sub ? `${nombre} ${sub}` : nombre}
              nombre={nombre}
              sub={sub}
              alTocar={() => alTocar(s)}
              abierto={s.id === 'mas' ? mas.abierto : undefined}
            >
              {s.id === 'mas' ? (
                <View style={p.mas}>
                  {['#F20D20', '#101010', '#D6D8DC', '#C20A1A'].map((c) => (
                    <View key={c} style={[p.masCuadro, { backgroundColor: c }]} />
                  ))}
                </View>
              ) : (
                <Image
                  source={IMG_NUEVO.servicios[s.id] ?? IMG_NUEVO.servicios.comida}
                  style={DIBUJO}
                  resizeMode="contain"
                  accessibilityIgnoresInvertColors
                />
              )}
            </Cuadro>
          );
        })}
      </View>
      {mas.abierto ? (
        <View
          testID="mas-servicios-filas"
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}
        >
          {mas.items.map((x) => (
            <Cuadro
              key={x.clave}
              testID={`mas-${x.clave}`}
              etiqueta={x.texto}
              nombre={x.nombre[0]}
              sub={x.nombre[1]}
              alTocar={x.alTocar}
            >
              <Image
                source={x.imagen}
                style={DIBUJO}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
              />
            </Cuadro>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Carrusel de promociones que pasa solo (cada 4 segundos), con sus puntos. */
export function CarruselPromos({
  idioma,
  promos,
  alTocar,
}: {
  idioma: Idioma;
  promos: BannerInicio[];
  alTocar: (b: BannerInicio) => void;
}) {
  const t = textosInicioNuevo(idioma);
  const ancho = Math.min(useWindowDimensions().width, 640) - 32;
  const [actual, setActual] = useState(0);
  const lista = useRef<ScrollView>(null);
  const tocando = useRef(false);
  useEffect(() => {
    if (promos.length < 2) return;
    const r = setInterval(() => {
      if (tocando.current) return;
      setActual((a) => {
        const n = (a + 1) % promos.length;
        lista.current?.scrollTo({ x: n * ancho, animated: true });
        return n;
      });
    }, 4_000);
    return () => clearInterval(r);
  }, [promos.length, ancho]);
  if (!promos.length) return null;
  const alSoltar = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    tocando.current = false;
    setActual(Math.round(e.nativeEvent.contentOffset.x / ancho));
  };
  return (
    <View style={{ marginTop: 16 }} testID="inicio-promos">
      <ScrollView
        ref={lista}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={() => (tocando.current = true)}
        onMomentumScrollEnd={alSoltar}
        style={{ marginHorizontal: 16, borderRadius: 16 }}
      >
        {promos.map((b) => (
          <Pressable
            key={b.id}
            onPress={() => alTocar(b)}
            accessibilityRole="button"
            accessibilityLabel={[b.texto, b.titulo, b.codigo].filter(Boolean).join('. ')}
            style={[p.promo, { width: ancho }]}
          >
            {/* La caja manda: una imagen de la app trae su propio tamaño y, puesta sola, se sale de la tarjeta. */}
            <View style={b.dibujo && !b.imagen ? p.promoDibujo : p.promoFoto}>
              <Image
                source={
                  b.imagen
                    ? { uri: b.imagen }
                    : b.dibujo
                      ? IMG_NUEVO.dibujosDeBanner[b.dibujo]
                      : IMG_NUEVO.ofertaSinFoto
                }
                style={p.promoImagen}
                resizeMode={b.dibujo && !b.imagen ? 'contain' : 'cover'}
                accessibilityIgnoresInvertColors
              />
            </View>
            {/* C-BANNER-SIN-CORTES: título y texto completos; la tarjeta crece si hace falta. */}
            <Text style={p.promoEtiqueta} maxFontSizeMultiplier={1.2}>
              {b.texto || t.ofertaDelDia}
            </Text>
            <Text style={p.promoTitulo} maxFontSizeMultiplier={1.2}>
              {b.titulo}
            </Text>
            {b.codigo ? (
              <View style={p.promoCodigo}>
                <Text style={{ fontWeight: '700', fontSize: 12, color: C.secundario }}>
                  {`${t.codigo}: ${b.codigo}`}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
      {promos.length > 1 ? (
        <View style={p.puntos}>
          {promos.map((b, i) => (
            <View
              key={b.id}
              style={[p.puntoPromo, i === actual && { width: 16, backgroundColor: C.secundario }]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * C-OCHO-ICONOS-SIEMPRE (18 nov 2026): tocar un servicio que todavía no abre en la zona no lleva a
 * una pantalla vacía ni a un error: abre esta hoja amable con «Avísame cuando llegue» y «Volver». El
 * interés se guarda SOLO al tocar el botón; después la hoja confirma en verde.
 */
export function HojaAunNoHay({
  idioma,
  servicio,
  cerrar,
  avisar,
  conCuenta,
  crearCuenta,
}: {
  idioma: Idioma;
  servicio: string | null;
  cerrar: () => void;
  avisar: (servicio: string) => Promise<unknown>;
  /** «Avísame» solo existe con la cuenta iniciada; sin cuenta se ofrece crearla. */
  conCuenta: boolean;
  crearCuenta: () => void;
}) {
  const t = textosInicioNuevo(idioma);
  const [paso, setPaso] = useState<'listo' | 'enviando' | 'hecho' | 'error' | 'sin_boton'>('listo');
  // El paso vuelve a empezar con cada servicio: Inicio monta la hoja con `key` del servicio.
  const nombre = servicio
    ? (new Map(Object.entries(t.aunNoHay.nombres)).get(servicio) ?? servicio)
    : '';
  const tocar = () => {
    if (!servicio || paso === 'enviando') return;
    setPaso('enviando');
    avisar(servicio).then(
      () => setPaso('hecho'),
      (e: unknown) => {
        console.warn('avísame: no se pudo guardar', e);
        // El servidor todavía no trae esta pieza (404): el botón se retira sin mostrar un error;
        // la hoja y el aviso «aún no hay» siguen igual.
        setPaso(e instanceof ErrorApi && e.estado === 404 ? 'sin_boton' : 'error');
      },
    );
  };
  return (
    <HojaAbajo
      visible={Boolean(servicio)}
      alCerrar={cerrar}
      titulo={nombre}
      testID="hoja-aun-no-hay"
    >
      <View style={{ paddingHorizontal: 20, paddingBottom: 8, gap: 14 }}>
        <Text
          style={{ fontSize: 18, lineHeight: 24, fontWeight: '700', color: COLOR.texto }}
          testID="aun-no-hay-muy-pronto"
          accessibilityRole="header"
        >
          {t.aunNoHay.muyPronto}
        </Text>
        <Text
          style={{ fontSize: 16, lineHeight: 22, color: C.secundario }}
          testID="aun-no-hay-texto"
        >
          {t.aunNoHay.frase(nombre)}
        </Text>
        {paso === 'hecho' ? (
          <View
            testID="aun-no-hay-listo"
            accessibilityLiveRegion="polite"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              backgroundColor: COLOR.exitoSuave,
              borderRadius: 12,
              padding: 12,
            }}
          >
            <Icono nombre="checkmark-circle" tamano={20} color={COLOR.exito} />
            <Text style={{ flex: 1, color: COLOR.exito, fontWeight: '700', fontSize: 15 }}>
              {t.aunNoHay.listo}
            </Text>
          </View>
        ) : paso === 'sin_boton' ? null : !conCuenta ? (
          <Pressable
            onPress={crearCuenta}
            accessibilityRole="button"
            testID="aun-no-hay-crear-cuenta"
            style={({ pressed }) => [p.botonAviso, pressed && { opacity: 0.85 }]}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 16 }}>
              {t.aunNoHay.crearCuenta}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={tocar}
            accessibilityRole="button"
            accessibilityState={{ busy: paso === 'enviando' }}
            testID="aun-no-hay-avisame"
            style={({ pressed }) => [p.botonAviso, pressed && { opacity: 0.85 }]}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 16 }}>
              {paso === 'enviando' ? t.aunNoHay.enviando : t.aunNoHay.avisame}
            </Text>
          </Pressable>
        )}
        {paso === 'error' ? (
          <Text style={{ color: COLOR.error, fontSize: 14 }} testID="aun-no-hay-error">
            {t.aunNoHay.error}
          </Text>
        ) : null}
        <Pressable
          onPress={cerrar}
          accessibilityRole="button"
          testID="aun-no-hay-volver"
          style={({ pressed }) => [p.botonVolver, pressed && { opacity: 0.7 }]}
        >
          <Text style={{ color: C.secundario, fontWeight: '700', fontSize: 16 }}>
            {t.aunNoHay.volver}
          </Text>
        </Pressable>
      </View>
    </HojaAbajo>
  );
}

/**
 * Un cuadro de «Más servicios»: lo secundario (no repite los servicios de la cuadrícula). `texto` es
 * el nombre entero, para el lector de pantalla; `nombre` es lo que cabe en el cuadro (nombre y apellido).
 */
export type ItemMas = {
  clave: string;
  texto: string;
  nombre: readonly [string, string];
  imagen: number;
  alTocar: () => void;
};

const p = StyleSheet.create({
  botonAviso: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: C.primario,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  botonVolver: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLOR.bordeFuerte,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  portada: { paddingBottom: 40, overflow: 'hidden' },
  cabeza: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  campana: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  punto: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#F20D20',
    borderWidth: 2,
    borderColor: '#3A0A0E',
  },
  cuerpo: {
    justifyContent: 'center',
    paddingLeft: 18,
    paddingRight: 12,
    paddingTop: 6,
    minHeight: 132,
  },
  titular: {
    maxWidth: '56%',
    color: '#FFFFFF',
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '700',
    fontFamily: 'Poppins_700Bold',
  },
  imagenPortada: { position: 'absolute', top: 0, right: 0, bottom: 0, width: '58%' },
  fotoPortada: { width: '100%', height: '100%' },
  dibujoPortada: { position: 'absolute', right: 10, bottom: 36, width: '88%', height: '62%' },
  entregar: {
    marginTop: -28,
    marginHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  serv: {
    flexBasis: '22%',
    flexGrow: 1,
    maxWidth: '24%',
    minHeight: 88,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 4,
  },
  servNombre: {
    fontSize: 11.5,
    lineHeight: 14,
    fontWeight: '700',
    color: C.secundario,
    textAlign: 'center',
  },
  servSub: {
    fontSize: 10,
    fontWeight: '600',
    color: COLOR.textoSuave,
    textAlign: 'center',
  },
  servNombreLargo: {
    fontSize: 10.2,
    lineHeight: 14,
    fontWeight: '700',
    color: C.secundario,
    textAlign: 'center',
  },
  servSubLargo: {
    fontSize: 9,
    fontWeight: '600',
    color: COLOR.textoSuave,
    textAlign: 'center',
  },
  mas: { width: 36, height: 36, flexDirection: 'row', flexWrap: 'wrap', gap: 3, marginBottom: 2 },
  masCuadro: { width: 16.5, height: 16.5, borderRadius: 5 },
  promo: {
    minHeight: 108,
    paddingVertical: 12,
    backgroundColor: '#F20D20',
    borderRadius: 16,
    overflow: 'hidden',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  // La foto empieza donde termina el texto (26 dic 2026): el título blanco se montaba sobre ella y con
  // una foto clara no se leía. La columna del texto nunca pasa de su tope; si pide más, crece la tarjeta.
  promoFoto: { position: 'absolute', left: '58%', right: 0, top: 0, bottom: 0 },
  // C-CAMIONES-CLASIFICADOS: un dibujo recortado (el camión) va entero, a la derecha, sin taparse.
  promoDibujo: { position: 'absolute', left: '58%', right: 8, top: 10, bottom: 10 },
  promoImagen: { width: '100%', height: '100%' },
  promoEtiqueta: { color: '#FFFFFF', fontWeight: '700', fontSize: 13, maxWidth: '55%' },
  promoTitulo: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 19,
    lineHeight: 24,
    maxWidth: '55%',
  },
  promoCodigo: {
    marginTop: 6,
    alignSelf: 'flex-start',
    maxWidth: '55%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  puntos: { flexDirection: 'row', justifyContent: 'center', gap: 4, paddingTop: 8 },
  puntoPromo: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D6D8DC' },
  tituloFila: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  titulo: { fontSize: 20, fontWeight: '700', color: C.secundario, flex: 1 },
});

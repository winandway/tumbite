import { memo, useCallback } from 'react';
import { FlatList, Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import {
  type BannerGrande as Banner,
  type CuadritoInicio,
  type Espacio,
  type FilaInicio,
  type Idioma,
  type SeccionEspacios,
  RUTA_REGISTRO_COMERCIO,
  SECCIONES_ESPACIOS,
  enIdiomaDireccion,
  enlaceCorreoEspacio,
  etiquetaLibre,
  fotoDeComercio,
  textosBannerLibre,
  textosHojaEspacio,
} from '@tumbite/compartido';
import { C, COLOR, Text, URL_SERVIDOR } from '@tumbite/movil';
import { HojaAbajo } from './HojaAbajo';
import { FOTO_ESPACIO } from './recursosEspacios';

/** Ancho del cuadrito (el de la tarjeta de restaurante del diseño aprobado). */
export const ANCHO_CUADRITO = 138;
const VERDE = COLOR.exito;
const GRIS_BOMBILLO = '#B5B9BF';

/** Lo que la hoja necesita para abrirse: el espacio libre y su sección. */
export type EspacioTocado = { espacio: Espacio; seccion: SeccionEspacios };

/**
 * C-INICIO-ESPACIOS-GRATIS: el puntito de la esquina de la foto. Gris = espacio libre (relleno);
 * verde = lo ocupa un comercio real de la ciudad.
 */
function Bombillo({ ocupado }: { ocupado: boolean }) {
  return (
    <View
      testID={ocupado ? 'bombillo-verde' : 'bombillo-gris'}
      accessible={false}
      style={[e.bombillo, { backgroundColor: ocupado ? VERDE : GRIS_BOMBILLO }]}
    />
  );
}

const Cuadrito = memo(function Cuadrito({
  c,
  seccion,
  idioma,
  alTocarReal,
  alTocarLibre,
  foto,
}: {
  c: CuadritoInicio;
  /** Foto del comercio real sin foto propia; `null` = ya salió en el inicio: va su inicial. */
  foto?: string | null;
  seccion: SeccionEspacios;
  idioma: Idioma;
  alTocarReal: (id: string, tipo: string) => void;
  alTocarLibre: (t: EspacioTocado) => void;
}) {
  if (c.tipo === 'real') {
    const r = c.comercio;
    return (
      <Pressable
        onPress={() => alTocarReal(r.id, r.tipo)}
        accessibilityRole="button"
        accessibilityLabel={r.nombre}
        style={e.cuadrito}
        testID={`cuadrito-real-${r.id}`}
      >
        <View>
          {r.imagen || foto !== null ? (
            <Image
              source={r.imagen ? { uri: r.imagen } : FOTO_ESPACIO[foto ?? fotoDeComercio(r)]}
              style={e.foto}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
            />
          ) : (
            <View style={[e.foto, e.inicial]} testID={`inicial-${r.id}`}>
              <Text style={e.inicialTexto}>{r.nombre.trim().charAt(0).toUpperCase()}</Text>
            </View>
          )}
          <Bombillo ocupado />
        </View>
        <View style={e.texto}>
          {/* C-TEXTO-ENTERO: el nombre y el tiempo no se cortan; hasta dos renglones. */}
          <Text numberOfLines={2} textBreakStrategy="simple" style={e.nombre}>
            {r.nombre}
          </Text>
          {r.detalle ? (
            <Text numberOfLines={2} textBreakStrategy="simple" style={e.detalle}>
              {r.detalle}
            </Text>
          ) : null}
        </View>
      </Pressable>
    );
  }
  const x = c.espacio;
  const nombre = idioma === 'en' ? x.en.muestra : x.es.muestra;
  return (
    <Pressable
      onPress={() => alTocarLibre({ espacio: x, seccion })}
      accessibilityRole="button"
      accessibilityLabel={`${nombre}, ${etiquetaLibre(seccion, idioma)}`}
      style={e.cuadrito}
      testID={`cuadrito-libre-${x.id}`}
    >
      <View>
        <Image
          source={FOTO_ESPACIO[x.foto]}
          style={e.foto}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
        <Bombillo ocupado={false} />
      </View>
      <View style={e.texto}>
        <Text numberOfLines={2} textBreakStrategy="simple" style={e.nombre}>
          {nombre}
        </Text>
        <Text numberOfLines={2} textBreakStrategy="simple" style={e.libre}>
          {etiquetaLibre(seccion, idioma)}
        </Text>
      </View>
    </Pressable>
  );
});

/**
 * Una fila de cuadritos que se desliza de lado, con «Ver todos». C-NO-RESPONDE-ANR: lista
 * VIRTUALIZADA (se montan cuatro y el resto al deslizar), nunca las treinta fotos de una vez.
 */
export const FilaEspacios = memo(function FilaEspacios({
  fila,
  idioma,
  verTodosTexto,
  alVerTodos,
  alTocarReal,
  alTocarLibre,
  fotos,
}: {
  fila: FilaInicio;
  /** `fotosDeCuadritos` de todo el inicio (ninguna foto se repite). */
  fotos?: Map<string, string | null>;
  idioma: Idioma;
  verTodosTexto: string;
  alVerTodos: (f: FilaInicio) => void;
  alTocarReal: (id: string, tipo: string) => void;
  alTocarLibre: (t: EspacioTocado) => void;
}) {
  const s = fila.seccion;
  const render = useCallback(
    ({ item }: { item: CuadritoInicio }) => (
      <Cuadrito
        c={item}
        seccion={s}
        idioma={idioma}
        alTocarReal={alTocarReal}
        alTocarLibre={alTocarLibre}
        foto={fotos?.get(item.clave)}
      />
    ),
    [s, idioma, alTocarReal, alTocarLibre, fotos],
  );
  return (
    <View style={{ marginTop: 22 }} testID={`fila-${s.id}`}>
      <View style={e.tituloFila}>
        <Text accessibilityRole="header" style={e.titulo}>
          {idioma === 'en' ? s.titulo.en : s.titulo.es}
        </Text>
        <Pressable
          onPress={() => alVerTodos(fila)}
          accessibilityRole="button"
          accessibilityLabel={`${verTodosTexto.replace(' ›', '')}: ${idioma === 'en' ? s.titulo.en : s.titulo.es}`}
          hitSlop={8}
          testID={`ver-todos-${s.id}`}
        >
          <Text style={{ fontWeight: '700', color: C.secundario }}>{verTodosTexto}</Text>
        </Pressable>
      </View>
      <FlatList
        horizontal
        data={fila.cuadritos}
        keyExtractor={(c) => c.clave}
        renderItem={render}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 2 }}
        ItemSeparatorComponent={Separador}
        getItemLayout={(_, i) => ({
          length: ANCHO_CUADRITO + 10,
          offset: (ANCHO_CUADRITO + 10) * i,
          index: i,
        })}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={3}
        removeClippedSubviews
      />
    </View>
  );
});

const Separador = () => <View style={{ width: 10 }} />;

/**
 * Banner grande entre las filas. Un comercio real con foto va primero (toca y abre su ficha); los de
 * relleno invitan: «Tu pizzería puede estar aquí» y abren la hoja del espacio.
 */
export function BannerGrande({
  idioma,
  banner,
  alTocarReal,
  alTocarLibre,
}: {
  idioma: Idioma;
  banner: Banner;
  alTocarReal: (id: string, tipo: string) => void;
  alTocarLibre: (t: EspacioTocado) => void;
}) {
  const real = banner.tipo === 'real';
  const { titulo, texto } = real
    ? { titulo: banner.comercio.nombre, texto: banner.comercio.detalle ?? '' }
    : textosBannerLibre(banner.espacio, idioma);
  return (
    <Pressable
      onPress={() =>
        banner.tipo === 'real'
          ? alTocarReal(banner.comercio.id, banner.comercio.tipo)
          : alTocarLibre({ espacio: banner.espacio, seccion: SECCIONES_ESPACIOS[0]! })
      }
      accessibilityRole="button"
      accessibilityLabel={`${titulo}, ${texto}`}
      style={e.grande}
      testID={banner.clave}
    >
      <Image
        source={
          banner.tipo === 'real' ? { uri: banner.comercio.imagen! } : FOTO_ESPACIO[banner.foto]
        }
        style={e.grandeFoto}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
      <View style={e.grandeVelo} />
      <View style={e.grandeTexto}>
        <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700' }}>{titulo}</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 13, marginTop: 2 }}>{texto}</Text>
      </View>
      <Bombillo ocupado={real} />
    </Pressable>
  );
}

/**
 * La hoja del espacio libre: foto, «Este espacio está disponible para una pizzería, totalmente
 * gratis», tres puntos y el botón que lleva al registro de comercio (Divoox Merchant). En la sección
 * sin delivery dice el precio anual y el botón escribe al correo de Divoox. No escribe nada en la base.
 */
export function HojaEspacio({
  idioma,
  tocado,
  cerrar,
}: {
  idioma: Idioma;
  tocado: EspacioTocado | null;
  cerrar: () => void;
}) {
  const t = tocado ? textosHojaEspacio(tocado.espacio, tocado.seccion, idioma) : null;
  const abrir = () => {
    if (!tocado) return;
    const url = tocado.seccion.gratis
      ? `${URL_SERVIDOR}${enIdiomaDireccion(RUTA_REGISTRO_COMERCIO, idioma)}`
      : enlaceCorreoEspacio(tocado.espacio, idioma);
    void Linking.openURL(url).catch(() => undefined);
    cerrar();
  };
  return (
    <HojaAbajo visible={Boolean(tocado)} alCerrar={cerrar} testID="hoja-espacio">
      {tocado && t ? (
        <View>
          <View style={e.hojaFoto}>
            <Image
              source={FOTO_ESPACIO[tocado.espacio.foto]}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
            />
            <View style={e.chip}>
              <Text
                style={{
                  fontWeight: '700',
                  fontSize: 12,
                  color: tocado.seccion.gratis ? VERDE : C.secundario,
                }}
              >
                {t.chip}
              </Text>
            </View>
          </View>
          <Text accessibilityRole="header" style={e.hojaTitulo} testID="hoja-espacio-titulo">
            {t.titulo}
          </Text>
          <Text style={e.hojaSub}>{t.sub}</Text>
          <View style={{ marginTop: 12, marginBottom: 16 }}>
            {t.pasos.map((paso, i) => (
              <View key={paso} style={e.paso}>
                <View style={e.pasoNumero}>
                  <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>{i + 1}</Text>
                </View>
                <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: C.secundario }}>
                  {paso}
                </Text>
              </View>
            ))}
          </View>
          <Pressable
            onPress={abrir}
            accessibilityRole="button"
            style={e.boton}
            testID="hoja-espacio-boton"
          >
            <Text
              style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15, textAlign: 'center' }}
            >
              {t.boton}
            </Text>
          </Pressable>
          <Pressable onPress={cerrar} accessibilityRole="button" style={e.boton2}>
            <Text style={{ color: C.secundario, fontWeight: '600', fontSize: 14 }}>
              {t.ahoraNo}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </HojaAbajo>
  );
}

/** «Ver todos» de una fila: todos sus cuadritos en dos columnas, en una lista virtualizada. */
export function HojaFilaCompleta({
  idioma,
  fila,
  cerrar,
  alTocarReal,
  alTocarLibre,
}: {
  idioma: Idioma;
  fila: FilaInicio | null;
  cerrar: () => void;
  alTocarReal: (id: string, tipo: string) => void;
  alTocarLibre: (t: EspacioTocado) => void;
}) {
  const titulo = fila ? (idioma === 'en' ? fila.seccion.titulo.en : fila.seccion.titulo.es) : '';
  return (
    <HojaAbajo
      visible={Boolean(fila)}
      alCerrar={cerrar}
      titulo={titulo}
      testID="hoja-fila-completa"
    >
      {fila ? (
        // Dentro de la hoja ya hay un ScrollView: la cuadrícula va en filas simples (una lista
        // virtualizada dentro de otra rompe en React Native). Son pocas: las de una sola sección.
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
          {fila.cuadritos.map((item) => (
            <Cuadrito
              key={item.clave}
              c={item}
              seccion={fila.seccion}
              idioma={idioma}
              alTocarReal={(id, tipo) => {
                cerrar();
                alTocarReal(id, tipo);
              }}
              alTocarLibre={(x) => {
                cerrar();
                setTimeout(() => alTocarLibre(x), 350);
              }}
            />
          ))}
        </View>
      ) : null}
    </HojaAbajo>
  );
}

const e = StyleSheet.create({
  tituloFila: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  titulo: { fontSize: 20, fontWeight: '700', color: C.secundario, flex: 1 },
  cuadrito: {
    width: ANCHO_CUADRITO,
    borderWidth: 1,
    borderColor: COLOR.borde,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  foto: { width: '100%', height: 92, backgroundColor: COLOR.superficie },
  bombillo: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  texto: { paddingHorizontal: 10, paddingTop: 8, paddingBottom: 10 },
  nombre: { fontWeight: '700', fontSize: 13.5, lineHeight: 17, color: C.secundario },
  detalle: { color: COLOR.textoSuave, fontSize: 12, marginTop: 2 },
  libre: { color: VERDE, fontSize: 12, fontWeight: '600', marginTop: 2 },
  grande: {
    marginTop: 22,
    marginHorizontal: 16,
    height: 190,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: COLOR.superficie,
  },
  inicial: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F2F4' },
  inicialTexto: { fontSize: 34, fontWeight: '700', color: '#666B73' },
  // Con ancho y alto: una imagen local trae su tamaño propio y sin esto se dibuja ampliada.
  grandeFoto: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  grandeVelo: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 76,
    backgroundColor: 'rgba(16,16,16,0.52)',
  },
  grandeTexto: { position: 'absolute', left: 16, right: 16, bottom: 14 },
  hojaFoto: {
    height: 170,
    borderRadius: 16,
    overflow: 'hidden',
    marginTop: 6,
    backgroundColor: COLOR.superficie,
  },
  chip: {
    position: 'absolute',
    left: 12,
    top: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  hojaTitulo: {
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '700',
    color: C.secundario,
    marginTop: 16,
  },
  hojaSub: { color: COLOR.textoSuave, fontSize: 14, lineHeight: 20, marginTop: 6 },
  paso: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginTop: 12 },
  pasoNumero: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: C.secundario,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boton: {
    minHeight: 52,
    borderRadius: 999,
    backgroundColor: C.primario,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  boton2: {
    minHeight: 48,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLOR.bordeOscuro,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
});

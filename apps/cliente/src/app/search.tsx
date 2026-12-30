import { useEffect, useRef, useState } from 'react';
import { FlatList, Image, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  ETIQUETAS_DIETA,
  type EtiquetaDieta,
  nombreEtiquetaDieta,
  type Restaurante,
  formatearMonto,
  guardarBusquedas,
  leerBusquedas,
  llaveBusquedas,
  quitarBusqueda,
  sumarBusqueda,
  categoriaRestaurante,
} from '@tumbite/compartido';
import { C, almacenTelefono, urlFoto, useSesion, Text } from '@tumbite/movil';
import { ANCHO_MAX, Estado, Flecha, Pildora, sombra } from '../comida/piezas';
import { textosComida } from '../comida/textos';
import { useRestaurantes } from '../comida/useRestaurantes';
import { IMG, fotoDeRelleno } from '../inicio/recursos';
import { textosInicio } from '../inicio/textos';

type Plato = {
  id: string;
  nombre: string;
  precioCentavos: number;
  imagen: string | null;
  restauranteId: string;
  restauranteNombre: string;
  moneda?: string;
  abiertoAhora: boolean;
  etiquetas?: EtiquetaDieta[];
};
type Resultado = {
  zona: { id: string; nombre: string } | null;
  restaurantes: Restaurante[];
  platos: Plato[];
};
/** Espera antes de preguntar al servidor mientras la persona escribe. */
export const ESPERA_BUSQUEDA_MS = 300;

/**
 * Buscador real (como en los grandes): pantalla propia, se escribe arriba y los resultados llegan
 * mientras se escribe, en dos pestañas: Restaurantes y Platos. Todo sale del servidor
 * (GET /datos/buscar) y solo de la ciudad de la persona. C-FILTROS-DIETA: debajo, las marcas de
 * dieta (vegetariano, vegano…) filtran con o sin texto, como en DoorDash y Uber Eats.
 */
export default function Buscar() {
  const { api, idioma, usuario } = useSesion();
  const t = textosInicio(idioma);
  const tc = textosComida(idioma);
  const [q, setQ] = useState('');
  const [pestana, setPestana] = useState<'restaurantes' | 'platos'>('restaurantes');
  const [res, setRes] = useState<Resultado | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [dieta, setDieta] = useState<EtiquetaDieta | null>(null);
  const catalogo = useRestaurantes(api, null);
  const punto = catalogo.punto;
  const ultimo = useRef(0);
  // C-BUSQUEDAS-RECIENTES: las últimas búsquedas de esta cuenta, guardadas en el teléfono.
  const llave = llaveBusquedas(usuario?.id);
  const [recientes, setRecientes] = useState<string[]>([]);
  useEffect(() => {
    let vivo = true;
    void leerBusquedas(almacenTelefono, llave).then((l) => vivo && setRecientes(l));
    return () => {
      vivo = false;
    };
  }, [llave]);
  const cambiarRecientes = (l: string[]) => {
    setRecientes(l);
    void guardarBusquedas(almacenTelefono, llave, l);
  };
  // Cuenta como búsqueda lo que la persona confirma: tocar un resultado o la tecla «buscar».
  const recordar = () => {
    if (q.trim().length >= 2) cambiarRecientes(sumarBusqueda(recientes, q));
  };

  const texto = q.trim();
  const conTexto = texto.length >= 2;
  const activa = conTexto || dieta !== null;
  useEffect(() => {
    if (!activa) return;
    const n = ++ultimo.current;
    const id = setTimeout(() => {
      setBuscando(true);
      const ubi = punto ? `&lat=${punto.lat}&lng=${punto.lng}` : '';
      const marca = dieta ? `&dieta=${dieta}` : '';
      void api
        .pedir<Resultado>(
          'GET',
          `/datos/buscar?q=${encodeURIComponent(conTexto ? texto : '')}${marca}${ubi}`,
        )
        .then((r) => {
          // Solo la última búsqueda manda: una respuesta vieja nunca pisa a la nueva.
          if (n !== ultimo.current) return;
          setRes(r);
          if (dieta || (!r.restaurantes.length && r.platos.length)) setPestana('platos');
        })
        .catch((e: unknown) => console.warn('buscar: falló', e))
        .finally(() => {
          if (n === ultimo.current) setBuscando(false);
        });
    }, ESPERA_BUSQUEDA_MS);
    return () => clearTimeout(id);
  }, [texto, conTexto, activa, dieta, api, punto]);
  // Con menos de dos letras no hay búsqueda: lo que había se deja de mostrar.
  const resultado = activa ? res : null;

  const abierto = (r: Restaurante) => r.abiertoAhora ?? r.abierto;
  const cabecera = (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 4 }}>
        <Flecha
          alTocar={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          etiqueta={tc.volver}
        />
        <View
          style={[
            {
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: '#fff',
              borderRadius: 999,
              paddingHorizontal: 14,
              gap: 8,
            },
            sombra,
          ]}
        >
          <Image
            source={IMG.iconoLupa}
            style={{ width: 18, height: 18 }}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
          <TextInput
            value={q}
            autoCorrect={false}
            onChangeText={setQ}
            autoFocus
            placeholder={t.buscarPista}
            accessibilityLabel={t.buscarTitulo}
            placeholderTextColor="#8A8A8A"
            returnKeyType="search"
            onSubmitEditing={recordar}
            style={[
              { flex: 1, paddingVertical: 11, fontSize: 15, color: C.secundario },
              // En la web, sin el recuadro azul del navegador dentro de la cajita redonda.
              Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
            ]}
          />
          {q ? (
            <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="×">
              <Text style={{ fontSize: 18, color: '#6B7078' }}>×</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        accessibilityLabel={t.filtrosDieta}
        contentContainerStyle={{ gap: 8, paddingTop: 12 }}
      >
        {ETIQUETAS_DIETA.map((m) => (
          <Pildora
            key={m}
            texto={nombreEtiquetaDieta(m, idioma)}
            activa={dieta === m}
            alTocar={() => setDieta(dieta === m ? null : m)}
          />
        ))}
      </ScrollView>
      {!texto && !dieta && recientes.length ? (
        <View style={{ paddingTop: 16 }} accessibilityLabel={t.recientesTitulo}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 4,
              gap: 8,
            }}
          >
            <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario, flexShrink: 1 }}>
              {t.recientesTitulo}
            </Text>
            <Pressable onPress={() => cambiarRecientes([])} accessibilityRole="button" hitSlop={8}>
              <Text style={{ color: C.primario, fontWeight: '600' }}>{t.recientesBorrarTodo}</Text>
            </Pressable>
          </View>
          {recientes.map((r) => (
            <View
              key={r}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderBottomWidth: 1,
                borderBottomColor: '#E6E8EC',
              }}
            >
              <Pressable
                onPress={() => setQ(r)}
                accessibilityRole="button"
                accessibilityLabel={r}
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  paddingVertical: 12,
                }}
              >
                <Text style={{ color: '#6B7078', fontSize: 16 }}>↺</Text>
                <Text
                  style={{ color: C.secundario, fontSize: 15, flexShrink: 1 }}
                  numberOfLines={1}
                >
                  {r}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => cambiarRecientes(quitarBusqueda(recientes, r))}
                accessibilityRole="button"
                accessibilityLabel={t.recientesQuitar.replace('{q}', r)}
                hitSlop={8}
                style={{ paddingHorizontal: 6, paddingVertical: 12 }}
              >
                <Text style={{ fontSize: 18, color: '#6B7078' }}>×</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 14 }}>
        <Pildora
          texto={`${t.pestanaRestaurantes}${resultado ? ` (${resultado.restaurantes.length})` : ''}`}
          activa={pestana === 'restaurantes'}
          alTocar={() => setPestana('restaurantes')}
          rol="tab"
        />
        <Pildora
          texto={`${t.pestanaPlatos}${resultado ? ` (${resultado.platos.length})` : ''}`}
          activa={pestana === 'platos'}
          alTocar={() => setPestana('platos')}
          rol="tab"
        />
      </View>
      {buscando && activa ? (
        <Text style={{ color: '#666B73', marginBottom: 8 }}>{t.buscando}</Text>
      ) : null}
      {texto.length > 0 && !conTexto && !dieta ? (
        <Text style={{ color: '#666B73' }}>{t.escribeMas}</Text>
      ) : null}
      {resultado && !resultado.zona ? (
        <Text style={{ color: '#666B73' }}>{t.fueraCiudadBusqueda}</Text>
      ) : null}
    </View>
  );
  const vacio =
    resultado &&
    resultado.zona &&
    !buscando &&
    !(pestana === 'restaurantes' ? resultado.restaurantes : resultado.platos).length ? (
      <Text style={{ color: '#666B73', marginTop: 12 }}>
        {t.sinResultadosBusqueda.replace(
          '{q}',
          [conTexto ? texto : '', dieta ? nombreEtiquetaDieta(dieta, idioma) : '']
            .filter(Boolean)
            .join(' · '),
        )}
      </Text>
    ) : null;

  const tarjeta = (pressed: boolean) => [
    {
      flexDirection: 'row' as const,
      backgroundColor: '#fff',
      borderRadius: 18,
      padding: 10,
      gap: 12,
      marginBottom: 12,
      // C-CERRADO-LEGIBLE: cerrado se atenúa la foto, no el texto.
      opacity: pressed ? 0.85 : 1,
    },
    sombra,
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#F6F6F6' }} edges={['top', 'left', 'right']}>
      {pestana === 'restaurantes' ? (
        <FlatList
          data={resultado?.restaurantes ?? []}
          keyExtractor={(r) => r.id}
          ListHeaderComponent={cabecera}
          ListEmptyComponent={vacio}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: 24,
            width: '100%',
            maxWidth: ANCHO_MAX,
            alignSelf: 'center',
          }}
          renderItem={({ item: r }) => (
            <Pressable
              onPress={() => {
                recordar();
                router.push(`/restaurant/${r.id}`);
              }}
              accessibilityRole="button"
              accessibilityLabel={r.nombre}
              style={({ pressed }) => tarjeta(pressed)}
            >
              <Image
                source={
                  urlFoto(r.imagen, 'tarjeta')
                    ? { uri: urlFoto(r.imagen, 'tarjeta') ?? undefined }
                    : fotoDeRelleno(r.categoria)
                }
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 14,
                  backgroundColor: '#EEEFF1',
                  opacity: abierto(r) ? 1 : 0.55,
                }}
                accessibilityIgnoresInvertColors
              />
              <View style={{ flex: 1, justifyContent: 'space-between' }}>
                <Text
                  style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}
                  numberOfLines={1}
                >
                  {r.nombre}
                </Text>
                <Text style={{ color: '#666B73', fontSize: 13 }} numberOfLines={1}>
                  {categoriaRestaurante(r.categoria, idioma)}
                </Text>
                <Estado abierto={abierto(r)} texto={abierto(r) ? tc.abierto : tc.cerrado} />
              </View>
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          data={resultado?.platos ?? []}
          keyExtractor={(p) => p.id}
          ListHeaderComponent={cabecera}
          ListEmptyComponent={vacio}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: 24,
            width: '100%',
            maxWidth: ANCHO_MAX,
            alignSelf: 'center',
          }}
          renderItem={({ item: p }) => (
            <Pressable
              onPress={() => {
                recordar();
                router.push(`/restaurant/${p.restauranteId}`);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${p.nombre} · ${p.restauranteNombre}`}
              style={({ pressed }) => tarjeta(pressed)}
            >
              <Image
                source={
                  urlFoto(p.imagen, 'miniatura')
                    ? { uri: urlFoto(p.imagen, 'miniatura') ?? undefined }
                    : fotoDeRelleno('')
                }
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 14,
                  backgroundColor: '#EEEFF1',
                  opacity: p.abiertoAhora ? 1 : 0.55,
                }}
                accessibilityIgnoresInvertColors
              />
              <View style={{ flex: 1, justifyContent: 'space-between' }}>
                <Text
                  style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}
                  numberOfLines={1}
                >
                  {p.nombre}
                </Text>
                <Text style={{ color: '#666B73', fontSize: 13 }} numberOfLines={1}>
                  {[
                    p.restauranteNombre,
                    ...(p.etiquetas ?? []).map((m) => nombreEtiquetaDieta(m, idioma)),
                  ].join(' · ')}
                </Text>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 6,
                  }}
                >
                  <Text style={{ fontWeight: '700', color: C.secundario }}>
                    {formatearMonto(p.precioCentavos, p.moneda ?? 'USD', idioma)}
                  </Text>
                  <Estado
                    abierto={p.abiertoAhora}
                    texto={p.abiertoAhora ? tc.abierto : tc.cerrado}
                  />
                </View>
              </View>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

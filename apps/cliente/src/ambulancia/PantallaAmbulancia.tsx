import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  AVISO_EMERGENCIA,
  type AmbulanciaPublica,
  TEXTOS_AMBULANCIA,
  celularDeAmbulancia,
  enIdioma,
  enlaceLlamar,
} from '@tumbite/compartido';
import { Boton, Campo, ESPACIO, LETRA, MARGEN, Text, useColores, useSesion } from '@tumbite/movil';
import { ANCHO_MAX, Encabezado, Tarjeta } from '../comida/piezas';
import { miUbicacion } from '../ubicacion';
import { TEXTOS_FIJOS } from '../viajes/textosFijos';

type Lista = {
  zona: { id: string; nombre: string } | null;
  abierto: boolean;
  ambulancias: AmbulanciaPublica[];
};

/**
 * C-AMBULANCIA (17 dic 2026, orden de Richard por Gerencia). «Ambulancia»: las ambulancias privadas de
 * la zona. Se puede llamar al dueño sin cuenta; mandar la ubicación pide cuenta. El precio lo acuerdan
 * por teléfono: aquí no hay tarifas ni cobro. La línea del 911/171 va siempre arriba.
 */
export function PantallaAmbulancia() {
  const { api, idioma, usuario } = useSesion();
  const t = enIdioma(TEXTOS_AMBULANCIA, idioma);
  const fijos = enIdioma(TEXTOS_FIJOS, idioma);
  const col = useColores();
  const [lista, setLista] = useState<Lista | null>(null);
  const [punto, setPunto] = useState<{ lat: number; lng: number } | null>(null);
  const [telefono, setTelefono] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [enviando, setEnviando] = useState('');
  const [enviado, setEnviado] = useState('');

  const cargar = useCallback(
    () =>
      miUbicacion()
        .catch(() => null)
        .then((p) => {
          setPunto(p);
          const q = p ? `?lat=${p.lat}&lng=${p.lng}` : '';
          return api.pedir<Lista>('GET', `/datos/ambulancias${q}`).catch(() => null);
        })
        .then((r) => setLista(r ?? { zona: null, abierto: false, ambulancias: [] })),
    [api],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function enviar(a: AmbulanciaPublica) {
    setMensaje('');
    if (!usuario) return setMensaje(t.entra);
    if (!punto) return setMensaje(t.ubicacion);
    if (!celularDeAmbulancia(telefono)) return setMensaje(t.telefono);
    setEnviando(a.id);
    try {
      await api.pedir('POST', `/datos/ambulancias/${a.id}/solicitud`, {
        lat: punto.lat,
        lng: punto.lng,
        telefono,
      });
      setEnviado(a.id);
      setMensaje(t.enviada);
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : t.limite);
    } finally {
      setEnviando('');
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: col.fondo }} edges={['top', 'left', 'right']}>
      <Encabezado
        titulo={t.titulo}
        alVolver={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        etiquetaVolver={fijos.volver}
      />
      <ScrollView
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: MARGEN.pantalla,
          paddingTop: ESPACIO.xl,
          paddingBottom: ESPACIO.xxxl,
          width: '100%',
          maxWidth: ANCHO_MAX,
          alignSelf: 'center',
          gap: 12,
        }}
        testID="pantalla-ambulancia"
      >
        <Text style={LETRA.cuerpo} testID="ambulancia-911">
          {enIdioma(AVISO_EMERGENCIA, idioma)}
        </Text>
        <Text style={LETRA.secundario}>{t.sub}</Text>
        <Text style={LETRA.secundario}>{t.precio}</Text>
        {lista && !lista.ambulancias.length ? <Text style={LETRA.cuerpo}>{t.vacio}</Text> : null}
        {lista?.ambulancias.length ? (
          <Campo
            testID="ambulancia-telefono"
            etiqueta={t.telefono}
            value={telefono}
            onChangeText={setTelefono}
            keyboardType="phone-pad"
          />
        ) : null}
        {lista?.ambulancias.map((a) => (
          <Tarjeta key={a.id}>
            <View style={{ gap: 6, padding: 14 }} testID={`ambulancia-${a.id}`}>
              <Text style={LETRA.titulo}>{a.vehiculo || t.titulo}</Text>
              <Text style={LETRA.secundario}>{a.dueno}</Text>
              {a.nota ? <Text style={LETRA.cuerpo}>{a.nota}</Text> : null}
              <Boton
                texto={`${t.llamar} ${a.telefono}`}
                alTocar={() => void Linking.openURL(enlaceLlamar(a.telefono))}
                testID={`ambulancia-llamar-${a.id}`}
              />
              <Boton
                secundario
                texto={t.solicitar}
                cargando={enviando === a.id}
                alTocar={() => void enviar(a)}
                testID={`ambulancia-solicitar-${a.id}`}
              />
              {enviado === a.id ? <Text style={LETRA.cuerpo}>{t.enviada}</Text> : null}
            </View>
          </Tarjeta>
        ))}
        {mensaje && !enviado ? (
          <Text style={LETRA.cuerpo} accessibilityRole="alert">
            {mensaje}
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

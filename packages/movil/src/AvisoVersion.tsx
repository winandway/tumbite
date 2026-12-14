import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  type AppConVersion,
  type AvisoVersion as Aviso,
  LLAVE_AVISO_CERRADO,
  type VersionesTienda,
  decidirAviso,
  enlaceTienda,
  nombreApp,
  textosAvisoVersion,
} from '@tumbite/compartido';
import { abrirOtraApp } from './abrirOtraApp';
import { almacenTelefono } from './almacen';
import { Icono, Text } from './diseno';
import { Modal } from './Hoja';
import { URL_SERVIDOR } from './servidor';
import { useSesion } from './sesion';
import { COLOR } from './tokens';
import { Boton, C } from './ui';
import { VERSION_INSTALADA } from './versionInstalada';

/**
 * C-AVISO-ACTUALIZAR (6 dic 2026): al abrir la app (y al volver a ella) se pregunta al servidor la
 * última versión aprobada en la tienda y la mínima que sirve. Por debajo de la mínima, una pantalla
 * que no se cierra; por debajo de la última, una tarjeta arriba que se cierra una vez por versión;
 * en el instalador directo de Android, la tarjeta de pasarse a Google Play. «Actualizar» abre la
 * ficha de la tienda. Si el servidor no contesta, no se muestra nada (nunca frena a nadie).
 */
export function AvisoVersion({ app }: { app: AppConVersion }) {
  const { idioma } = useSesion();
  const t = textosAvisoVersion(idioma);
  const nombre = nombreApp(app);
  const [versiones, setVersiones] = useState<VersionesTienda | null>(null);
  const [cerrada, setCerrada] = useState<string | null>(null);
  const [cerradaAhora, setCerradaAhora] = useState(false);

  const consultar = useCallback(() => {
    if (Platform.OS === 'web') return;
    void fetch(`${URL_SERVIDOR}/datos/version-app/${app}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    })
      .then((r) => (r.ok ? (r.json() as Promise<VersionesTienda>) : null))
      .then((v) => v && setVersiones(v))
      .catch(() => undefined);
  }, [app]);

  useEffect(() => {
    void Promise.resolve(almacenTelefono.leer(LLAVE_AVISO_CERRADO))
      .then((x: string | null) => setCerrada(x))
      .catch(() => undefined);
    consultar();
    const s = AppState.addEventListener('change', (e) => e === 'active' && consultar());
    return () => s.remove();
  }, [consultar]);

  const aviso: Aviso = decidirAviso({
    instalada: VERSION_INSTALADA,
    versiones,
    cerrada,
    canal: process.env.EXPO_PUBLIC_CANAL ?? null,
    plataforma: Platform.OS,
  });
  if (!aviso || !versiones) return null;
  const tienda = enlaceTienda(versiones, Platform.OS) ?? versiones.tienda.android;
  const abrir = () => abrirOtraApp(tienda);

  if (aviso.tipo === 'obligatorio')
    return (
      <Modal
        visible
        transparent
        animationType="fade"
        onRequestClose={() => undefined}
        testID="aviso-version-obligatorio"
      >
        <SafeAreaView
          style={{
            flex: 1,
            backgroundColor: '#FFFFFF',
            justifyContent: 'center',
            padding: 24,
            gap: 16,
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: COLOR.superficie,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icono nombre="download-outline" tamano={34} color={C.secundario} />
          </View>
          <Text
            accessibilityRole="header"
            style={{ fontSize: 24, fontWeight: '700', textAlign: 'center' }}
          >
            {t.tituloObligatorio(nombre)}
          </Text>
          <Text style={{ fontSize: 16, color: COLOR.textoSuave, textAlign: 'center' }}>
            {t.cuerpoObligatorio}
          </Text>
          <Boton texto={t.actualizar} alTocar={abrir} testID="aviso-version-actualizar" />
        </SafeAreaView>
      </Modal>
    );

  if (cerradaAhora) return null;
  const play = aviso.tipo === 'pasarse-a-play';
  const cerrar = () => {
    setCerradaAhora(true);
    if (aviso.tipo === 'nueva') {
      setCerrada(aviso.version);
      void Promise.resolve(almacenTelefono.guardar(LLAVE_AVISO_CERRADO, aviso.version)).catch(
        () => undefined,
      );
    }
  };
  return (
    <SafeAreaView
      edges={['top']}
      pointerEvents="box-none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50 }}
    >
      <View
        testID={play ? 'aviso-version-play' : 'aviso-version-nueva'}
        accessibilityRole="summary"
        style={{
          margin: 12,
          padding: 14,
          gap: 10,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: '#2a2a2a',
          backgroundColor: '#FFFFFF',
          shadowColor: '#000',
          shadowOpacity: 0.12,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: 6,
        }}
      >
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <Icono nombre="download-outline" tamano={22} color={C.secundario} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>
              {play ? t.tituloPlay : t.tituloNueva(nombre)}
            </Text>
            <Text style={{ color: COLOR.textoSuave }}>{play ? t.cuerpoPlay : t.cuerpoNueva}</Text>
          </View>
          <Pressable
            onPress={cerrar}
            accessibilityRole="button"
            accessibilityLabel={t.ahoraNo}
            hitSlop={10}
            testID="aviso-version-cerrar"
          >
            <Icono nombre="close" tamano={20} color={COLOR.textoSuave} />
          </Pressable>
        </View>
        <Boton
          texto={play ? t.abrirPlay : t.actualizar}
          alTocar={abrir}
          exito
          testID="aviso-version-actualizar"
        />
      </View>
    </SafeAreaView>
  );
}

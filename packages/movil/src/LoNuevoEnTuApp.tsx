import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import * as Application from 'expo-application';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  type AppConVersion,
  type Idioma,
  type RespuestaLoNuevo,
  textosLoNuevo,
} from '@tumbite/compartido';
import { almacenTelefono } from './almacen';
import { useHayBloqueo } from './bloqueoDeUso';
import { Icono, Text } from './diseno';
import { Modal } from './Hoja';
import { useHojaAnuncio, useHojaLugar } from './hojaLugar';
import { anotarVista, esActualizacion, prepararLoNuevo } from './loNuevo';
import { useSesion } from './sesion';
import { COLOR } from './tokens';
import { Boton, C } from './ui';
import { VERSION_APP } from './version';

/**
 * C-LO-NUEVO-EN-TU-APP (30 dic 2026, Richard: un conductor pidió saber qué mejora trae cada actualización)
 * — todos los países. Después de actualizar, una sola vez por versión y teléfono: qué cambió y dónde está.
 * Los textos los sirve el servidor. La pieza vale para las tres apps; hoy solo la monta Divoox Driver.
 */
export type HojaDeLoNuevo = {
  visible: boolean;
  mejoras: RespuestaLoNuevo['mejoras'];
  cerrar: () => void;
};

async function vieneDeOtraVersion(): Promise<boolean> {
  // El iPhone no dice si se actualizó: la primera vez se anota sin mostrar, y sale desde la siguiente.
  if (Platform.OS !== 'android') return false;
  const [instalada, actualizada] = await Promise.all([
    Application.getInstallationTimeAsync(),
    Application.getLastUpdateTimeAsync(),
  ]);
  return esActualizacion(instalada, actualizada);
}

export function useLoNuevo({
  app,
  libre,
  pedir,
}: {
  app: AppConVersion;
  /** La pantalla no tiene viaje, pedido, ruta, oferta, cobro ni otra hoja. Si deja de estarlo, se esconde. */
  libre: boolean;
  pedir: (desde: string | null) => Promise<RespuestaLoNuevo>;
}): HojaDeLoNuevo {
  const { usuario, permisosPorExplicar } = useSesion();
  const bloqueo = useHayBloqueo();
  const lugar = useHojaLugar();
  const anuncio = useHojaAnuncio();
  const puede =
    Platform.OS !== 'web' &&
    Boolean(usuario) &&
    libre &&
    !permisosPorExplicar &&
    !bloqueo &&
    lugar === 'cerrada' &&
    anuncio === 'cerrada';
  const [mejoras, setMejoras] = useState<RespuestaLoNuevo['mejoras'] | null>(null);
  const [abierta, setAbierta] = useState(false);
  // Una sola pregunta por apertura de la app: si falla, la próxima.
  const preguntado = useRef(false);
  const anotando = useRef(false);

  useEffect(() => {
    if (!puede || preguntado.current) return;
    preguntado.current = true;
    void prepararLoNuevo({
      app,
      instalada: VERSION_APP.version,
      almacen: almacenTelefono,
      actualizada: vieneDeOtraVersion,
      pedir,
    }).then(setMejoras);
  }, [puede, app, pedir]);

  // Con el resumen listo y la pantalla libre (pudo ocuparse mientras llegaba): se anota y se muestra.
  useEffect(() => {
    if (!puede || !mejoras || anotando.current) return;
    anotando.current = true;
    void anotarVista({ app, instalada: VERSION_APP.version, almacen: almacenTelefono }).then(
      (ok) => ok && setAbierta(true),
    );
  }, [puede, mejoras, app]);

  const cerrar = useCallback(() => setAbierta(false), []);
  return { visible: abierta && puede, mejoras: mejoras ?? [], cerrar };
}

export function LoNuevoEnTuApp({
  hoja,
  alContar,
}: {
  hoja: HojaDeLoNuevo;
  /** «Contar cómo me va»: el chat de soporte de la app. */
  alContar: () => void;
}) {
  const { idioma } = useSesion();
  if (!hoja.visible) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={hoja.cerrar} testID="lo-nuevo">
      <CuerpoLoNuevo
        idioma={idioma}
        mejoras={hoja.mejoras}
        alCerrar={hoja.cerrar}
        alContar={() => {
          hoja.cerrar();
          alContar();
        }}
      />
    </Modal>
  );
}

export function CuerpoLoNuevo({
  idioma,
  mejoras,
  alCerrar,
  alContar,
}: {
  idioma: Idioma;
  mejoras: RespuestaLoNuevo['mejoras'];
  alCerrar: () => void;
  alContar: () => void;
}) {
  const t = textosLoNuevo(idioma);
  const alto = useWindowDimensions().height;
  return (
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
      <SafeAreaView
        edges={['bottom']}
        testID="lo-nuevo-hoja"
        style={{
          backgroundColor: '#FFFFFF',
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          borderWidth: 1,
          borderColor: '#2a2a2a',
          width: '100%',
          maxWidth: 560,
          alignSelf: 'center',
          // En pantallas chicas y con letra grande deslizan las mejoras; los botones quedan a la vista.
          maxHeight: alto * 0.9,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 12,
            paddingHorizontal: 20,
            paddingTop: 20,
            paddingBottom: 8,
          }}
        >
          <Text
            accessibilityRole="header"
            style={{ flex: 1, fontWeight: '700', fontSize: 21, color: C.secundario }}
          >
            {t.titulo}
          </Text>
          <Pressable
            onPress={alCerrar}
            accessibilityRole="button"
            accessibilityLabel={t.cerrar}
            hitSlop={12}
            testID="lo-nuevo-cerrar"
          >
            <Icono nombre="close" tamano={24} color={COLOR.textoSuave} />
          </Pressable>
        </View>
        <ScrollView
          style={{ flexShrink: 1 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12 }}
        >
          {mejoras.map((m, i) => (
            <View
              key={m.que}
              testID="lo-nuevo-mejora"
              style={{
                paddingVertical: 12,
                gap: 2,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: '#E6E7EA',
              }}
            >
              <Text
                style={{ fontWeight: '700', fontSize: 16, lineHeight: 22, color: C.secundario }}
              >
                {m.que}
              </Text>
              <Text style={{ fontSize: 14, lineHeight: 20, color: COLOR.textoSuave }}>
                {t.donde}: {m.donde}
              </Text>
            </View>
          ))}
        </ScrollView>
        <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
          <Boton texto={t.entendido} alTocar={alCerrar} testID="lo-nuevo-entendido" />
          <Boton texto={t.contar} alTocar={alContar} secundario testID="lo-nuevo-contar" />
        </View>
      </SafeAreaView>
    </View>
  );
}

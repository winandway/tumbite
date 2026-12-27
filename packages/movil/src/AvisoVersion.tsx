import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  type AppConVersion,
  type AvisoVersion as Aviso,
  type SituacionApp,
  LLAVE_AVISO_CERRADO,
  type VersionesTienda,
  decidirAviso,
  enlaceTienda,
  modoObligatorio,
  nombreApp,
  textosAvisoVersion,
  trabajoEnCursoSegunSesion,
  versionMenor,
} from '@tumbite/compartido';
import { abrirOtraApp } from './abrirOtraApp';
import { debeRelanzar } from './actualizarDentro';
import { usePublicarBloqueo } from './bloqueoDeUso';
import { alRevisarActualizacion, fijarVersiones, useCierreAbierto } from './versionesVistas';
import { almacenTelefono } from './almacen';
import { Icono, Text } from './diseno';
import { Modal } from './Hoja';
import { URL_SERVIDOR } from './servidor';
import { useSesion } from './sesion';
import { COLOR } from './tokens';
import { Boton, C } from './ui';
import { VERSION_APP } from './version';

/**
 * C-AVISO-ACTUALIZAR (6 dic 2026): al abrir la app (y al volver a ella) se pregunta al servidor la
 * última versión aprobada en la tienda y la mínima que sirve. Por debajo de la mínima, una pantalla
 * que no se cierra; por debajo de la última, una tarjeta arriba que se cierra una vez por versión;
 * en el instalador directo de Android, la tarjeta de pasarse a Google Play. «Actualizar» abre la
 * ficha de la tienda. Si el servidor no contesta, no se muestra nada (nunca frena a nadie).
 * C-ACTUALIZAR-OBLIGATORIO (16 dic 2026): la pantalla que no se cierra espera a que termine el viaje
 * en curso (`enCurso`), y en Android «Actualizar» usa primero el flujo inmediato de Google Play
 * (`actualizarDentro`); si Play no lo ofrece, abre la tienda como siempre.
 * C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026): en Driver con sesión (`tarjetaAparte`) aquí solo queda la
 * pantalla que no se cierra, para quien no está conectado ni lleva nada; la tarjeta va en el Inicio.
 */
export function AvisoVersion({
  app,
  enCurso,
  actualizarDentro,
  aMedias,
  tarjetaAparte = false,
}: {
  app: AppConVersion;
  /**
   * C-ACTUALIZAR-OBLIGATORIO: ¿tiene un viaje, pedido o ruta en curso? (Driver). Con trabajo en
   * curso, la pantalla que no se cierra espera a que termine. Sin esta función, bloquea como antes.
   */
  enCurso?: () => Promise<boolean | SituacionApp>;
  /** C-ACTUALIZAR-OBLIGATORIO: el flujo inmediato de Google Play; false si Play no lo ofrece. */
  actualizarDentro?: () => Promise<boolean>;
  /** ¿Google Play dejó una actualización a medias? Solo entonces se vuelve a abrir sola. */
  aMedias?: () => Promise<boolean>;
  /** La tarjeta la pinta la pantalla de la app (TarjetaActualizar), no encima de todo. */
  tarjetaAparte?: boolean;
}) {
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
      .then((v) => {
        if (!v) return;
        setVersiones(v);
        fijarVersiones(v);
      })
      .catch(() => undefined);
  }, [app]);

  useEffect(() => {
    void Promise.resolve(almacenTelefono.leer(LLAVE_AVISO_CERRADO))
      .then((x: string | null) => setCerrada(x))
      .catch(() => undefined);
    consultar();
    const s = AppState.addEventListener('change', (e) => e === 'active' && consultar());
    // Al conectarse o desconectarse (o si el servidor pide actualizar), también la versión al día.
    const soltar = alRevisarActualizacion(consultar);
    return () => {
      soltar();
      s.remove();
    };
  }, [consultar]);

  const obligatorio = Boolean(
    versiones?.minima &&
    decidirAviso({
      instalada: VERSION_APP.version,
      versiones,
      plataforma: Platform.OS,
    })?.tipo === 'obligatorio',
  );
  // C-ACTUALIZAR-OBLIGATORIO: con la versión por debajo de la mínima, se pregunta cada 30 s (y al
  // volver a la app) si sigue con trabajo en curso; sin la función, como si no lo tuviera.
  const [ocupado, setOcupado] = useState<boolean | null | SituacionApp>(enCurso ? null : false);
  useEffect(() => {
    if (!obligatorio || !enCurso) return;
    let vivo = true;
    const preguntar = () =>
      void enCurso()
        .then((x) => vivo && setOcupado(x))
        .catch(() => undefined);
    preguntar();
    const cada = setInterval(preguntar, 30_000);
    const s = AppState.addEventListener('change', (e) => e === 'active' && preguntar());
    // Acaba de conectarse o desconectarse, o el servidor le pidió actualizar: se sabe ya.
    const soltar = alRevisarActualizacion(preguntar);
    return () => {
      vivo = false;
      soltar();
      clearInterval(cada);
      s.remove();
    };
  }, [obligatorio, enCurso]);
  const critica = versionMenor(VERSION_APP.version, versiones?.critica);
  // El cobro o el resumen del trabajo que acaba de terminar, todavía en pantalla: nada encima.
  const cierreAbierto = useCierreAbierto();
  const modo = cierreAbierto ? 'al-terminar' : modoObligatorio(ocupado, critica);
  // C-AVISO-ARRANQUE-FRIO: la página que pidió un aviso espera a que esta pantalla se quite.
  usePublicarBloqueo('version', obligatorio && modo === 'bloquear');
  // En Android, al bloquear se abre UNA vez el flujo inmediato de Google Play. Al volver a la app, solo
  // si Play dice que quedó a medias y pasó un minuto (antes se relanzaba en cada vuelta, sin salida).
  const lanzadoEn = useRef<number | null>(null);
  useEffect(() => {
    if (!obligatorio || modo !== 'bloquear' || !actualizarDentro) return;
    const lanzar = async () => {
      const primera = lanzadoEn.current === null;
      const quedo = !primera && aMedias ? await aMedias().catch(() => false) : false;
      if (!debeRelanzar({ ultimaVez: lanzadoEn.current, ahora: Date.now(), aMedias: quedo }))
        return;
      lanzadoEn.current = Date.now();
      await actualizarDentro().catch(() => false);
    };
    void lanzar();
    const s = AppState.addEventListener('change', (e) => e === 'active' && void lanzar());
    return () => s.remove();
  }, [obligatorio, modo, actualizarDentro, aMedias]);

  const aviso: Aviso = decidirAviso({
    instalada: VERSION_APP.version,
    versiones,
    cerrada,
    canal: process.env.EXPO_PUBLIC_CANAL ?? null,
    plataforma: Platform.OS,
  });
  if (!aviso || !versiones) return null;
  const tienda = enlaceTienda(versiones, Platform.OS) ?? versiones.tienda.android;
  const abrir = () => abrirOtraApp(tienda);
  const actualizar = () =>
    void (actualizarDentro ? actualizarDentro().catch(() => false) : Promise.resolve(false)).then(
      (dentro) => !dentro && abrir(),
    );

  const pantallaEntera = aviso.tipo === 'obligatorio' && modo === 'bloquear';
  if (tarjetaAparte && !pantallaEntera && aviso.tipo !== 'pasarse-a-play') return null;

  if (aviso.tipo === 'obligatorio' && modo !== 'bloquear')
    return (
      <SafeAreaView
        edges={['top']}
        pointerEvents="box-none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50 }}
      >
        <View
          testID="aviso-version-al-terminar"
          accessibilityRole="summary"
          style={{
            margin: 12,
            padding: 14,
            gap: 4,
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
                {app === 'repartidor'
                  ? t.tituloAlTerminar(nombre)
                  : t.tituloAlTerminarSinViaje(nombre)}
              </Text>
              <Text style={{ color: COLOR.textoSuave }}>
                {app === 'cliente'
                  ? t.cuerpoAlTerminarCliente
                  : app === 'restaurante'
                    ? t.cuerpoAlTerminarComercio
                    : t.cuerpoAlTerminar}
              </Text>
            </View>
          </View>
        </View>
      </SafeAreaView>
    );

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
          <Boton texto={t.actualizar} alTocar={actualizar} testID="aviso-version-actualizar" />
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

/**
 * C-VERSION-SOLA (22 dic 2026, Richard: «eso es para las 3 aplicaciones»): Divoox y Merchant también
 * esperan el trabajo en curso antes de la pantalla que no se cierra, como Driver. Cliente: un viaje,
 * un pedido o un viaje programado próximo. Comercio: un pedido por atender. `actualizarDentro` lo
 * pasa la app (el flujo inmediato de Google Play vive en su módulo nativo).
 */
export function AvisoVersionQueEspera({
  app,
  actualizarDentro,
}: {
  app: 'cliente' | 'restaurante';
  actualizarDentro?: () => Promise<boolean>;
}) {
  const { api, usuario, cargando } = useSesion();
  // Mientras la sesión carga no se sabe: no se bloquea todavía (se vuelve a preguntar al cargar).
  const enCurso = useCallback(
    () =>
      trabajoEnCursoSegunSesion({ cargando, conUsuario: Boolean(usuario) }, () =>
        app === 'cliente' ? api.trabajoEnCursoCliente() : api.trabajoEnCursoComercio(),
      ),
    [api, usuario, cargando, app],
  );
  return <AvisoVersion app={app} enCurso={enCurso} actualizarDentro={actualizarDentro} />;
}

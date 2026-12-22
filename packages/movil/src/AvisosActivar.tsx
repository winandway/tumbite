import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Platform, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { enIdioma } from '@tumbite/compartido';
import { Modal, margenAbajoEnHoja } from './Hoja';
import { Icono, Text } from './diseno';
import { COLOR, RADIO } from './tokens';
import { almacenTelefono } from './almacen';
import { useSesion } from './sesion';
import { useHojaLugar } from './hojaLugar';
import { PantallaPermisos } from './PantallaPermisos';
import { Boton } from './ui';
import {
  PERMISOS_EXPLICADOS,
  TEXTOS_ACTIVAR_AVISOS,
  accionActivar,
  avisoActivarVisible,
  hojaAlConectar,
  type AppAvisos,
} from './avisosPermisoLogica';

/**
 * C-AVISOS-PARA-TODOS (6 dic 2026) — todos los países. Las piezas visibles de los avisos al celular,
 * iguales en las tres apps:
 * - `AvisoActivarAvisos`: tarjeta fija en la pantalla principal cuando los avisos no están activos,
 *   con el botón que muestra la ventana del sistema o lleva a los ajustes del celular. «Ahora no» la
 *   cierra y vuelve a las 24 horas.
 * - `PermisosAvisosExplicados`: la pantalla que explica para qué son, antes de la ventana del sistema
 *   (C-PERMISOS-EXPLICADOS), en la app de clientes y en Merchant.
 * - `HojaAvisosApagados`: lo que ve el conductor al conectarse con los avisos apagados.
 */

const llaveCerrado = (usuarioId: string) => `divoox.avisos.cerrado.${usuarioId}`;

// Cuándo se cerró la tarjeta, por cuenta (undefined = todavía no se leyó del teléfono). Vive fuera de
// React para que la pantalla que la contiene y la tarjeta vean lo mismo (Driver decide con esto si
// arma el bloque de arriba).
const cerrados = new Map<string, number | null>();
const oyentesCerrado = new Set<() => void>();
const leyendoCerrado = new Set<string>();
function publicarCerrado(uid: string, v: number | null) {
  cerrados.set(uid, v);
  oyentesCerrado.forEach((o) => o());
}
function cargarCerrado(uid: string) {
  if (cerrados.has(uid) || leyendoCerrado.has(uid)) return;
  leyendoCerrado.add(uid);
  void Promise.resolve(almacenTelefono.leer(llaveCerrado(uid)))
    .then((v) => (v && Number.isFinite(Number(v)) ? Number(v) : null))
    .catch((e: unknown) => {
      console.warn('avisos: no se pudo leer cuándo se cerró la tarjeta', e);
      return null;
    })
    .then((v) => {
      leyendoCerrado.delete(uid);
      publicarCerrado(uid, v);
    });
}
function cerrarAvisoAvisos(uid: string) {
  const ya = Date.now();
  publicarCerrado(uid, ya);
  void Promise.resolve(almacenTelefono.guardar(llaveCerrado(uid), String(ya))).catch((e: unknown) =>
    console.warn('avisos: no se pudo guardar el cierre de la tarjeta', e),
  );
}

/** ¿Se ve ahora la tarjeta «Activa los avisos»? La misma respuesta para la tarjeta y su pantalla. */
export function useAvisoActivarVisible(): boolean {
  const { usuario, avisos, permisosPorExplicar } = useSesion();
  const uid = usuario?.id ?? '';
  const cerradoEn = useSyncExternalStore(
    (o) => {
      oyentesCerrado.add(o);
      return () => {
        oyentesCerrado.delete(o);
      };
    },
    () => (uid ? cerrados.get(uid) : undefined),
    () => (uid ? cerrados.get(uid) : undefined),
  );
  useEffect(() => {
    if (uid) cargarCerrado(uid);
  }, [uid]);
  // La hora para el «vuelve a las 24 horas»: se toma al montar y cada vez que la app vuelve a la vista.
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') setAhora(Date.now());
    });
    return () => sub.remove();
  }, []);
  if (Platform.OS === 'web' || !uid || permisosPorExplicar || cerradoEn === undefined) return false;
  return avisoActivarVisible(avisos.permiso, cerradoEn, ahora);
}

export function AvisoActivarAvisos({
  app,
  estilo,
}: {
  app: AppAvisos;
  /** Margen propio: cuando no hay nada que decir, no deja hueco. */
  estilo?: StyleProp<ViewStyle>;
}) {
  const { idioma, usuario, avisos } = useSesion();
  const t = enIdioma(TEXTOS_ACTIVAR_AVISOS, idioma);
  const visible = useAvisoActivarVisible();
  const [ocupado, setOcupado] = useState(false);
  if (!visible || !usuario) return null;
  const accion = accionActivar(avisos.permiso);
  const cerrar = () => cerrarAvisoAvisos(usuario.id);
  return (
    <View
      testID="aviso-activar-avisos"
      style={[
        {
          backgroundColor: COLOR.blanco,
          borderWidth: 1,
          borderColor: COLOR.borde,
          borderRadius: RADIO.m,
          padding: 14,
          gap: 12,
          shadowColor: '#000',
          shadowOpacity: 0.06,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
          elevation: 1,
        },
        estilo,
      ]}
    >
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: RADIO.pildora,
            backgroundColor: COLOR.marcaSuave,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icono nombre="notifications-off-outline" tamano={22} color={COLOR.marca} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: COLOR.negro }}>{t.titulo}</Text>
          <Text style={{ color: COLOR.textoSuave }}>
            {app === 'repartidor'
              ? t.para.repartidor
              : app === 'cliente'
                ? t.para.cliente
                : t.para.restaurante}
          </Text>
          {accion === 'ajustes' ? (
            <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>{t.comoAjustes}</Text>
          ) : null}
        </View>
        <Pressable
          onPress={cerrar}
          accessibilityRole="button"
          accessibilityLabel={t.ahoraNo}
          hitSlop={12}
          testID="aviso-activar-avisos-cerrar"
        >
          <Icono nombre="close" tamano={20} color={COLOR.textoSuave} />
        </Pressable>
      </View>
      <Boton
        texto={accion === 'ajustes' ? t.ajustes : t.activar}
        tipo="fuerte"
        icono={accion === 'ajustes' ? 'settings-outline' : 'notifications-outline'}
        cargando={ocupado}
        testID="aviso-activar-avisos-boton"
        alTocar={() => {
          setOcupado(true);
          void avisos.activar().finally(() => setOcupado(false));
        }}
      />
    </View>
  );
}

/**
 * C-PERMISOS-EXPLICADOS en la app de clientes y en Merchant: antes de la ventana del sistema, para
 * qué son los avisos. Espera a que la hoja «¿Dónde vives?» esté cerrada (C-UNA-HOJA-A-LA-VEZ). Se usa
 * con `<SesionProvider explicarPermisos="avisos">`.
 */
export function PermisosAvisosExplicados({ app }: { app: 'cliente' | 'restaurante' }) {
  const { permisosPorExplicar, aceptarPermisos, idioma } = useSesion();
  const hojaLugar = useHojaLugar();
  return (
    <PantallaPermisos
      visible={permisosPorExplicar && hojaLugar === 'cerrada'}
      idioma={idioma}
      permisos={enIdioma(
        app === 'cliente' ? PERMISOS_EXPLICADOS.cliente : PERMISOS_EXPLICADOS.restaurante,
        idioma,
      )}
      alAceptar={aceptarPermisos}
    />
  );
}

const llaveHoja = (usuarioId: string) => `divoox.avisos.hoja-conectar.${usuarioId}`;

/**
 * Cuándo se mostró la hoja de Driver al conectarse (revisor, 6 dic 2026): como mucho una vez cada
 * DESCANSO_HOJA_AL_CONECTAR_H horas (no en cada servicio que se conecta) y, si llega una oferta
 * mientras está abierta, se cierra y no vuelve después. `intentar` se llama al conectarse.
 */
export function useHojaSinAvisos(hayOferta: boolean) {
  const { avisos, usuario } = useSesion();
  const uid = usuario?.id ?? '';
  const [abierta, setAbierta] = useState(false);
  // La oferta va primero: si llega con la hoja abierta, la hoja se cierra (y no reaparece).
  const [conOferta, setConOferta] = useState(hayOferta);
  if (conOferta !== hayOferta) {
    setConOferta(hayOferta);
    if (hayOferta && abierta) setAbierta(false);
  }
  const ultimaVez = useRef<number | null | undefined>(undefined);
  useEffect(() => {
    ultimaVez.current = undefined;
    if (!uid) return;
    let vivo = true;
    void Promise.resolve(almacenTelefono.leer(llaveHoja(uid)))
      .then((v) => (v && Number.isFinite(Number(v)) ? Number(v) : null))
      .catch((e: unknown) => {
        console.warn('avisos: no se pudo leer cuándo salió la hoja al conectarse', e);
        return null;
      })
      .then((v) => {
        if (vivo && ultimaVez.current === undefined) ultimaVez.current = v;
      });
    return () => {
      vivo = false;
    };
  }, [uid]);
  const intentar = useCallback(() => {
    if (!uid) return;
    const ahora = Date.now();
    if (!hojaAlConectar(avisos.permiso, ultimaVez.current ?? null, ahora, hayOferta)) return;
    ultimaVez.current = ahora;
    void Promise.resolve(almacenTelefono.guardar(llaveHoja(uid), String(ahora))).catch(
      (e: unknown) => console.warn('avisos: no se pudo guardar la hora de la hoja', e),
    );
    setAbierta(true);
  }, [uid, avisos.permiso, hayOferta]);
  const cerrar = useCallback(() => setAbierta(false), []);
  return { abierta, intentar, cerrar };
}

/**
 * C-AVISOS-PARA-TODOS: Driver, al conectarse con los avisos apagados, lo dice claro y lleva a
 * activarlos. No frena la conexión: el conductor ya quedó conectado.
 */
export function HojaAvisosApagados({
  visible,
  alCerrar,
}: {
  visible: boolean;
  alCerrar: () => void;
}) {
  const { idioma, avisos } = useSesion();
  const t = enIdioma(TEXTOS_ACTIVAR_AVISOS, idioma);
  const bordes = useSafeAreaInsets();
  const accion = accionActivar(avisos.permiso);
  // Si los activó (ventana del sistema o ajustes), la hoja se va sola.
  useEffect(() => {
    if (visible && avisos.permiso?.estado === 'concedido') alCerrar();
  }, [visible, avisos.permiso, alCerrar]);
  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      onRequestClose={alCerrar}
      testID="hoja-avisos-apagados"
    >
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(16,16,16,0.45)' }}>
        <View
          style={{
            backgroundColor: COLOR.blanco,
            borderTopLeftRadius: RADIO.hoja,
            borderTopRightRadius: RADIO.hoja,
            padding: 20,
            paddingBottom: 20 + margenAbajoEnHoja(bordes.bottom),
            gap: 14,
          }}
        >
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: RADIO.pildora,
              backgroundColor: COLOR.marcaSuave,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icono nombre="notifications-off-outline" tamano={26} color={COLOR.marca} />
          </View>
          <Text
            accessibilityRole="header"
            style={{ fontSize: 22, fontWeight: '700', color: COLOR.negro }}
          >
            {t.alConectarTitulo}
          </Text>
          <Text style={{ fontSize: 16, fontWeight: '600', color: COLOR.negro }}>
            {t.alConectar}
          </Text>
          <Text style={{ color: COLOR.textoSuave }}>{t.alConectarSub}</Text>
          {accion === 'ajustes' ? (
            <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>{t.comoAjustes}</Text>
          ) : null}
          {accion ? (
            <Boton
              texto={accion === 'ajustes' ? t.ajustes : t.activar}
              icono={accion === 'ajustes' ? 'settings-outline' : 'notifications-outline'}
              testID="hoja-avisos-apagados-activar"
              alTocar={() => void avisos.activar()}
            />
          ) : null}
          <Boton
            texto={t.entendido}
            tipo="borde"
            testID="hoja-avisos-apagados-entendido"
            alTocar={alCerrar}
          />
        </View>
      </View>
    </Modal>
  );
}

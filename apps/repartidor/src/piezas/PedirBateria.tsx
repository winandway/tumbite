import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import type { Idioma } from '@tumbite/compartido';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, FUENTE, Modal, Text, margenAbajoEnHoja } from '@tumbite/movil';
import { alCambiarDivulgacion, divulgacionAbierta } from '../divulgacionFondo';
import { pedirExencionBateriaNativa } from '../motorNativo';
import { bateriaRestringida } from '../servicioUbicacion';
import {
  LLAVE_BATERIA,
  TEXTOS_BATERIA,
  RESTRICCION,
  alRevisarRestriccion,
  debePedirBateria,
  despuesDeYaLoHice,
  inicioAutomatico,
  marcaDelTelefono,
  pasosBateria,
  textoBotonInicio,
} from './bateriaLogica';

/** ¿Android tiene a Driver bajo el ahorro de batería? (fuera de Android, nunca). */
async function optimizada(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const Battery = await import('expo-battery');
  return Battery.isBatteryOptimizationEnabledAsync().catch(() => false);
}

const PAQUETE = Constants.expoConfig?.android?.package ?? 'com.windoce.tumbite.driver';

/**
 * C-BATERIA-AL-CONECTAR y C-BATERIA-POR-MARCA: `revisar()` se llama al conectarse; la hoja sale solo
 * si hace falta. Si el conductor fue a los ajustes desde la hoja, al volver se comprueba sola y, si
 * Driver sigue bajo el ahorro de batería, la hoja vuelve con «Todavía falta».
 */
export function usePedirBateria(enViaje: boolean) {
  const viajeActual = useRef(enViaje);
  const [ver, setVer] = useState(false);
  const [falta, setFalta] = useState(false);
  const [aviso, setAviso] = useState({ restringida: false, pospuesta: false });
  const fueAAjustes = useRef(false);
  // C-CONEXION-CON-PERMISOS: la hoja como condición para conectarse; quien la pidió espera el resultado.
  const [obligatorio, setObligatorio] = useState(false);
  const pendiente = useRef<((ok: boolean) => void) | null>(null);
  const responder = useCallback((ok: boolean) => {
    pendiente.current?.(ok);
    pendiente.current = null;
    setObligatorio(false);
  }, []);
  useEffect(() => {
    viajeActual.current = enViaje;
  }, [enViaje]);
  const actualizar = useCallback(
    (lectura: boolean | null) => {
      setAviso((anterior) => alRevisarRestriccion(anterior, lectura));
      if (viajeActual.current) {
        fueAAjustes.current = false;
        setVer(false);
        responder(false);
      }
    },
    [responder],
  );
  const medir = useCallback(() => {
    const lectura = bateriaRestringida();
    actualizar(lectura);
    return lectura;
  }, [actualizar]);
  const exigir = useCallback(async (): Promise<boolean> => {
    medir();
    if (!(await optimizada())) return true;
    if (viajeActual.current) return false;
    pendiente.current?.(false);
    setObligatorio(true);
    setFalta(false);
    setVer(true);
    return new Promise<boolean>((ok) => {
      pendiente.current = ok;
    });
  }, [medir]);
  const revisar = useCallback(async () => {
    try {
      if (medir() === true || viajeActual.current) return;
      const [opt, ahoraNoEn] = await Promise.all([
        optimizada(),
        AsyncStorage.getItem(LLAVE_BATERIA).catch(() => null),
      ]);
      if (
        !viajeActual.current &&
        debePedirBateria({ plataforma: Platform.OS, optimizada: opt, ahoraNoEn, ahora: Date.now() })
      )
        setVer(true);
    } catch (e) {
      console.warn('batería: no se pudo revisar', e);
    }
  }, [medir]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      if (e !== 'active' || !fueAAjustes.current) return;
      fueAAjustes.current = false;
      medir();
      void optimizada().then((opt) => {
        if (viajeActual.current) return;
        setFalta(opt);
        setVer(opt);
        if (!opt) responder(true);
      });
    });
    return () => sub.remove();
  }, [responder, medir]);
  /**
   * «Ya lo hice»: se comprueba en el momento; si sigue bajo el ahorro, «Todavía falta». Si lo vuelve
   * a tocar con ese aviso a la vista y sigue igual, la hoja se cierra y se calla una hora, igual que
   * «Ahora no» (C-BOTONES-SOBRE-LA-BARRA: «Ya lo hice» nunca encierra).
   */
  const comprobar = useCallback(() => {
    // Lo que el conductor tiene a la vista al tocarlo: con «Todavía falta», no se le encierra.
    const conAviso = falta;
    setVer(false);
    void optimizada().then((opt) => {
      const paso = despuesDeYaLoHice({ optimizada: opt, faltaAVista: conAviso });
      if (paso === 'callar') {
        setFalta(false);
        void AsyncStorage.setItem(LLAVE_BATERIA, String(Date.now())).catch(() => undefined);
        // Insistió y el teléfono sigue diciendo «con ahorro» (pasa en Xiaomi): no se le encierra.
        responder(true);
        return;
      }
      setFalta(paso === 'falta');
      setVer(paso === 'falta');
      if (paso === 'cerrar') responder(true);
    });
  }, [falta, responder]);
  return {
    ver: ver && !enViaje && (obligatorio || !aviso.restringida),
    actualizar,
    restringida: aviso.restringida,
    mostrar: aviso.restringida && !aviso.pospuesta,
    posponer: () => setAviso((anterior) => ({ ...anterior, pospuesta: true })),
    falta,
    revisar,
    comprobar,
    exigir,
    obligatorio,
    cerrar: () => {
      setVer(false);
      responder(false);
    },
    alIrAAjustes: () => {
      fueAAjustes.current = true;
    },
  };
}

async function abrirBateriaDeDriver() {
  // C-RASTREO-NATIVO: si esta compilación lleva el cuadro directo de Android («¿Permitir que Driver se
  // ejecute siempre en segundo plano?»), va ese: un toque. Si no lo lleva o Android no lo abre, el
  // camino de siempre, por los ajustes.
  if (pedirExencionBateriaNativa() === 'pedido') return;
  const IL = await import('expo-intent-launcher');
  try {
    // La ficha de Driver en los ajustes: ahí está «Batería» → «Sin restricciones» (Android 12+).
    await IL.startActivityAsync(IL.ActivityAction.APPLICATION_DETAILS_SETTINGS, {
      data: `package:${PAQUETE}`,
    });
  } catch {
    await IL.startActivityAsync(IL.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
  }
}

async function abrirInicioAutomatico(marca: ReturnType<typeof marcaDelTelefono>) {
  const IL = await import('expo-intent-launcher');
  for (const p of inicioAutomatico(marca)) {
    try {
      await IL.startActivityAsync('android.intent.action.MAIN', {
        packageName: p.paquete,
        className: p.clase,
      });
      return;
    } catch {
      // esa pantalla no existe en este modelo: la siguiente
    }
  }
  await abrirBateriaDeDriver();
}

export function PedirBateria({
  visible,
  idioma,
  alCerrar,
  falta = false,
  obligatorio = false,
  restringida = false,
  alIrAAjustes,
  alListo,
}: {
  visible: boolean;
  idioma: Idioma;
  alCerrar: () => void;
  falta?: boolean;
  /** C-CONEXION-CON-PERMISOS: es condición para conectarse (cambia el texto y «Ahora no» es «Después»). */
  obligatorio?: boolean;
  restringida?: boolean;
  alIrAAjustes?: () => void;
  alListo?: () => void;
}) {
  const lengua = idioma === 'en' ? 'en' : 'es';
  const t = lengua === 'en' ? TEXTOS_BATERIA.en : TEXTOS_BATERIA.es;
  const restriccion = lengua === 'en' ? RESTRICCION.en : RESTRICCION.es;
  const marca = marcaDelTelefono(Device.manufacturer, Device.brand);
  const botonInicio = textoBotonInicio(marca, lengua);
  // C-RASTREO-NO-SE-APAGA: mientras está la divulgación de la ubicación, esta hoja espera.
  const [tapada, setTapada] = useState(divulgacionAbierta());
  useEffect(() => alCambiarDivulgacion(setTapada), []);
  function ir(f: () => Promise<void>) {
    alIrAAjustes?.();
    void f().catch((e: unknown) => console.warn('batería: no se pudieron abrir los ajustes', e));
  }
  function ahoraNo() {
    alCerrar();
    // Como condición para conectarse no se calla una hora: al volver a conectarse se pide otra vez.
    if (!obligatorio)
      void AsyncStorage.setItem(LLAVE_BATERIA, String(Date.now())).catch(() => undefined);
  }
  // C-BOTONES-SOBRE-LA-BARRA: los textos se desplazan; los botones quedan fijos abajo, siempre a la
  // vista, y la hoja nunca pasa del 88 % de la pantalla.
  const abajo = margenAbajoEnHoja(useSafeAreaInsets().bottom);
  return (
    <Modal
      visible={visible && !tapada}
      transparent
      animationType="fade"
      onRequestClose={ahoraNo}
      testID="hoja-bateria"
    >
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(16,16,16,0.5)',
          justifyContent: 'flex-end',
        }}
      >
        <View
          testID="pedir-bateria"
          style={{
            backgroundColor: '#FFFFFF',
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            maxHeight: '88%',
          }}
        >
          <ScrollView
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={{ padding: 20, paddingBottom: 8, gap: 12 }}
          >
            <Text
              accessibilityRole="header"
              style={{ fontFamily: FUENTE.titulo, fontSize: 20, color: C.secundario }}
            >
              {restringida ? restriccion.titulo : t.titulo}
            </Text>
            <Text
              testID={falta ? 'pedir-bateria-falta' : 'pedir-bateria-cuerpo'}
              style={{ fontSize: 15, color: falta ? C.primario : '#666B73' }}
            >
              {falta ? t.todaviaFalta : obligatorio ? t.cuerpoObligatorio : t.cuerpo}
            </Text>
            {pasosBateria(lengua, marca).map((p, i) => (
              <Text key={p} style={{ fontSize: 15, color: C.secundario }}>
                {`${i + 1}. ${p}`}
              </Text>
            ))}
          </ScrollView>
          <View
            style={{
              paddingHorizontal: 20,
              paddingTop: 12,
              paddingBottom: 16 + abajo,
              gap: 10,
              borderTopWidth: 1,
              borderTopColor: '#E6E7EA',
            }}
          >
            <Pressable
              testID="pedir-bateria-abrir"
              accessibilityRole="button"
              onPress={() => ir(restringida ? () => Linking.openSettings() : abrirBateriaDeDriver)}
              style={{
                backgroundColor: C.primario,
                borderRadius: 999,
                minHeight: 48,
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <Text style={{ fontFamily: FUENTE.titulo, color: '#FFFFFF', fontSize: 16 }}>
                {restringida ? restriccion.revisar : t.bateria}
              </Text>
            </Pressable>
            {botonInicio ? (
              <Pressable
                testID="pedir-bateria-inicio"
                accessibilityRole="button"
                onPress={() => ir(() => abrirInicioAutomatico(marca))}
                style={{
                  borderWidth: 1,
                  borderColor: C.secundario,
                  borderRadius: 999,
                  minHeight: 48,
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontFamily: FUENTE.titulo, color: C.secundario, fontSize: 16 }}>
                  {botonInicio}
                </Text>
              </Pressable>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                testID="pedir-bateria-listo"
                accessibilityRole="button"
                onPress={alListo ?? alCerrar}
                style={{
                  flex: 1,
                  minHeight: 48,
                  borderWidth: 1,
                  borderColor: C.secundario,
                  borderRadius: 999,
                  justifyContent: 'center',
                  alignItems: 'center',
                  paddingHorizontal: 8,
                }}
              >
                <Text style={{ fontFamily: FUENTE.titulo, color: C.secundario, fontSize: 16 }}>
                  {t.listo}
                </Text>
              </Pressable>
              <Pressable
                testID="pedir-bateria-ahora-no"
                accessibilityRole="button"
                onPress={ahoraNo}
                style={{
                  flex: 1,
                  minHeight: 48,
                  // «Ahora no» es la salida: se ve igual de claro que «Ya lo hice», nunca gris.
                  borderWidth: 1,
                  borderColor: C.secundario,
                  borderRadius: 999,
                  justifyContent: 'center',
                  alignItems: 'center',
                  paddingHorizontal: 8,
                }}
              >
                <Text style={{ fontFamily: FUENTE.titulo, color: C.secundario, fontSize: 16 }}>
                  {obligatorio ? t.despues : t.ahoraNo}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// Dentro del contenido desplazable. Nunca tapa las acciones fijas del viaje.
export function AvisoRestriccion({
  idioma,
  alPosponer,
}: {
  idioma: Idioma;
  alPosponer: () => void;
}) {
  const lengua = idioma === 'en' ? 'en' : 'es';
  const t = lengua === 'en' ? RESTRICCION.en : RESTRICCION.es;
  const [error, setError] = useState(false);
  return (
    <View
      testID="driver-restriccion-bateria"
      style={{
        gap: 4,
        paddingHorizontal: 12,
        paddingTop: 10,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E3E6EB',
        borderRadius: 12,
      }}
    >
      <Text
        accessibilityRole="alert"
        style={{ fontFamily: FUENTE.titulo, color: C.secundario, fontSize: 15 }}
      >
        {t.titulo}
      </Text>
      <Text style={{ color: C.secundario, fontSize: 14, lineHeight: 19 }}>
        {error ? t.error : t.cuerpo}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        <Pressable
          accessibilityRole="button"
          testID="driver-revisar-bateria"
          onPress={() => void Linking.openSettings().catch(() => setError(true))}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text
            style={{
              fontFamily: FUENTE.textoFuerte,
              color: C.secundario,
              textDecorationLine: 'underline',
            }}
          >
            {t.revisar}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          testID="driver-bateria-despues"
          onPress={alPosponer}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: FUENTE.textoFuerte, color: C.secundario }}>
            {lengua === 'en' ? TEXTOS_BATERIA.en.despues : TEXTOS_BATERIA.es.despues}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

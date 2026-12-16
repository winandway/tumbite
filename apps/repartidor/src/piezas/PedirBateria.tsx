import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import type { Idioma } from '@tumbite/compartido';
import { C, FUENTE, Modal, Text } from '@tumbite/movil';
import { alCambiarDivulgacion, divulgacionAbierta } from '../divulgacionFondo';
import {
  LLAVE_BATERIA,
  TEXTOS_BATERIA,
  debePedirBateria,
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
export function usePedirBateria() {
  const [ver, setVer] = useState(false);
  const [falta, setFalta] = useState(false);
  const fueAAjustes = useRef(false);
  const revisar = useCallback(async () => {
    try {
      const [opt, ahoraNoEn] = await Promise.all([
        optimizada(),
        AsyncStorage.getItem(LLAVE_BATERIA).catch(() => null),
      ]);
      if (
        debePedirBateria({ plataforma: Platform.OS, optimizada: opt, ahoraNoEn, ahora: Date.now() })
      )
        setVer(true);
    } catch (e) {
      console.warn('batería: no se pudo revisar', e);
    }
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      if (e !== 'active' || !fueAAjustes.current) return;
      fueAAjustes.current = false;
      void optimizada().then((opt) => {
        setFalta(opt);
        setVer(opt);
      });
    });
    return () => sub.remove();
  }, []);
  /** «Ya lo hice»: se comprueba en el momento; si sigue bajo el ahorro, «Todavía falta». */
  const comprobar = useCallback(() => {
    setVer(false);
    void optimizada().then((opt) => {
      setFalta(opt);
      setVer(opt);
    });
  }, []);
  return {
    ver,
    falta,
    revisar,
    comprobar,
    cerrar: () => setVer(false),
    alIrAAjustes: () => {
      fueAAjustes.current = true;
    },
  };
}

async function abrirBateriaDeDriver() {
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
  alIrAAjustes,
  alListo,
}: {
  visible: boolean;
  idioma: Idioma;
  alCerrar: () => void;
  falta?: boolean;
  alIrAAjustes?: () => void;
  alListo?: () => void;
}) {
  const lengua = idioma === 'en' ? 'en' : 'es';
  const t = lengua === 'en' ? TEXTOS_BATERIA.en : TEXTOS_BATERIA.es;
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
    void AsyncStorage.setItem(LLAVE_BATERIA, String(Date.now())).catch(() => undefined);
  }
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
            padding: 20,
            paddingBottom: 32,
            gap: 12,
          }}
        >
          <Text style={{ fontFamily: FUENTE.titulo, fontSize: 20, color: C.secundario }}>
            {t.titulo}
          </Text>
          <Text
            testID={falta ? 'pedir-bateria-falta' : 'pedir-bateria-cuerpo'}
            style={{ fontSize: 15, color: falta ? C.primario : '#666B73' }}
          >
            {falta ? t.todaviaFalta : t.cuerpo}
          </Text>
          {pasosBateria(lengua, marca).map((p, i) => (
            <Text key={p} style={{ fontSize: 15, color: C.secundario }}>
              {`${i + 1}. ${p}`}
            </Text>
          ))}
          <Pressable
            testID="pedir-bateria-abrir"
            accessibilityRole="button"
            onPress={() => ir(abrirBateriaDeDriver)}
            style={{
              backgroundColor: C.primario,
              borderRadius: 999,
              paddingVertical: 14,
              alignItems: 'center',
              marginTop: 8,
            }}
          >
            <Text style={{ fontFamily: FUENTE.titulo, color: '#FFFFFF', fontSize: 16 }}>
              {t.bateria}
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
                paddingVertical: 13,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontFamily: FUENTE.titulo, color: C.secundario, fontSize: 16 }}>
                {botonInicio}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            testID="pedir-bateria-listo"
            accessibilityRole="button"
            onPress={alListo ?? alCerrar}
            style={{ alignItems: 'center', paddingVertical: 8 }}
          >
            <Text style={{ color: C.secundario, fontSize: 15 }}>{t.listo}</Text>
          </Pressable>
          <Pressable
            testID="pedir-bateria-ahora-no"
            accessibilityRole="button"
            onPress={ahoraNo}
            style={{ alignItems: 'center', paddingVertical: 4 }}
          >
            <Text style={{ color: '#666B73', fontSize: 15 }}>{t.ahoraNo}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

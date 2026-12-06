import { useCallback, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Idioma } from '@tumbite/compartido';
import { C, FUENTE, Modal, Text } from '@tumbite/movil';
import { LLAVE_BATERIA, TEXTOS_BATERIA, debePedirBateria } from './bateriaLogica';

/** ¿Android tiene a Driver bajo el ahorro de batería? (fuera de Android, nunca). */
async function optimizada(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const Battery = await import('expo-battery');
  return Battery.isBatteryOptimizationEnabledAsync().catch(() => false);
}

/** C-BATERIA-AL-CONECTAR: `revisar()` se llama al conectarse; la hoja sale solo si hace falta. */
export function usePedirBateria() {
  const [ver, setVer] = useState(false);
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
  return { ver, revisar, cerrar: () => setVer(false) };
}

export function PedirBateria({
  visible,
  idioma,
  alCerrar,
}: {
  visible: boolean;
  idioma: Idioma;
  alCerrar: () => void;
}) {
  const t = idioma === 'en' ? TEXTOS_BATERIA.en : TEXTOS_BATERIA.es;
  async function abrir() {
    alCerrar();
    try {
      const IL = await import('expo-intent-launcher');
      await IL.startActivityAsync(IL.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
    } catch (e) {
      console.warn('batería: no se pudieron abrir los ajustes', e);
    }
  }
  function ahoraNo() {
    alCerrar();
    void AsyncStorage.setItem(LLAVE_BATERIA, String(Date.now())).catch(() => undefined);
  }
  return (
    <Modal
      visible={visible}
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
          <Text style={{ fontSize: 15, color: '#666B73' }}>{t.cuerpo}</Text>
          {t.pasos.map((p, i) => (
            <Text key={p} style={{ fontSize: 15, color: C.secundario }}>
              {`${i + 1}. ${p}`}
            </Text>
          ))}
          <Pressable
            testID="pedir-bateria-abrir"
            accessibilityRole="button"
            onPress={() => void abrir()}
            style={{
              backgroundColor: C.primario,
              borderRadius: 999,
              paddingVertical: 14,
              alignItems: 'center',
              marginTop: 8,
            }}
          >
            <Text style={{ fontFamily: FUENTE.titulo, color: '#FFFFFF', fontSize: 16 }}>
              {t.abrir}
            </Text>
          </Pressable>
          <Pressable
            testID="pedir-bateria-ahora-no"
            accessibilityRole="button"
            onPress={ahoraNo}
            style={{ alignItems: 'center', paddingVertical: 8 }}
          >
            <Text style={{ color: '#666B73', fontSize: 15 }}>{t.ahoraNo}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

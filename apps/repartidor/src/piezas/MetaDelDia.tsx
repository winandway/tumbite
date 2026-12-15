import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { type Idioma, DECIMALES_MONEDA, formatearMonto, montoEscrito } from '@tumbite/compartido';
import { BotonDriver, Campo, DI, FUENTE, HojaDriver, Modal, Text } from '@tumbite/movil';

/**
 * C-INICIO-MAPA-PROTAGONISTA (14 dic 2026, diseño elegido por Richard; como la meta de ganancias de Uber
 * Driver) — todos los países. «Meta de hoy: $24.50 de $60»: la meta la pone el conductor y se guarda en
 * SU celular (no se escribe nada en la nube por mirarla). Va en la moneda de lo que gana hoy; si cambia
 * de moneda, la meta vieja no se usa.
 */
export type MetaGuardada = { monto: number; moneda: string };

const llave = (usuarioId: string) => `divoox.meta-dia.${usuarioId}`;

export function useMetaDelDia(usuarioId: string | null | undefined) {
  const [meta, setMeta] = useState<MetaGuardada | null>(null);
  useEffect(() => {
    if (!usuarioId) return;
    let vivo = true;
    AsyncStorage.getItem(llave(usuarioId))
      .then((t) => {
        if (!vivo || !t) return;
        const v = JSON.parse(t) as Partial<MetaGuardada>;
        if (typeof v.monto === 'number' && v.monto > 0 && typeof v.moneda === 'string')
          setMeta({ monto: v.monto, moneda: v.moneda });
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [usuarioId]);
  const guardar = (nueva: MetaGuardada | null) => {
    setMeta(nueva);
    if (!usuarioId) return;
    void (
      nueva
        ? AsyncStorage.setItem(llave(usuarioId), JSON.stringify(nueva))
        : AsyncStorage.removeItem(llave(usuarioId))
    ).catch(() => undefined);
  };
  return { meta, guardar };
}

/** Las metas rápidas: en dólares 40, 60, 80, 100 y 150; en otra moneda se escribe. */
export function metasRapidas(moneda: string): number[] {
  return moneda === 'USD' ? [4000, 6000, 8000, 10000, 15000] : [];
}

const TEXTOS = {
  es: {
    titulo: 'Tu meta de hoy',
    detalle: 'Elige cuánto quieres ganar hoy. Solo la ves tú, en este celular.',
    otra: 'Otra cantidad',
    guardar: 'Guardar meta',
    quitar: 'Quitar la meta',
    cerrar: 'Cerrar',
    invalida: 'Escribe una cantidad mayor que cero.',
  },
  en: {
    titulo: 'Your goal for today',
    detalle: 'Choose how much you want to earn today. Only you see it, on this phone.',
    otra: 'Other amount',
    guardar: 'Save goal',
    quitar: 'Remove goal',
    cerrar: 'Close',
    invalida: 'Enter an amount greater than zero.',
  },
} as const;

export function HojaMetaDelDia({
  visible,
  idioma,
  moneda,
  actual,
  alGuardar,
  alCerrar,
}: {
  visible: boolean;
  idioma: Idioma;
  moneda: string;
  actual: MetaGuardada | null;
  alGuardar: (m: MetaGuardada | null) => void;
  alCerrar: () => void;
}) {
  const t = idioma === 'en' ? TEXTOS.en : TEXTOS.es;
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | undefined>();
  const decimales = DECIMALES_MONEDA.get(moneda) ?? 2;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={alCerrar}>
      <Pressable
        onPress={alCerrar}
        accessibilityRole="button"
        accessibilityLabel={t.cerrar}
        style={{ flex: 1, backgroundColor: 'rgba(16,16,16,0.35)', justifyContent: 'flex-end' }}
      >
        <Pressable onPress={() => undefined} accessible={false}>
          <HojaDriver testID="hoja-meta-dia" altoMaximo="86%">
            <Text
              accessibilityRole="header"
              style={{ fontFamily: FUENTE.tituloMedio, fontSize: 19, color: DI.azul }}
            >
              {t.titulo}
            </Text>
            <Text style={{ color: DI.grisTexto, fontSize: 13.5, lineHeight: 19 }}>{t.detalle}</Text>
            {metasRapidas(moneda).length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {metasRapidas(moneda).map((m) => {
                  const elegida = actual?.monto === m && actual.moneda === moneda;
                  return (
                    <Pressable
                      key={m}
                      onPress={() => {
                        alGuardar({ monto: m, moneda });
                        alCerrar();
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: elegida }}
                      testID={`meta-rapida-${m}`}
                      style={{
                        minHeight: 44,
                        minWidth: 72,
                        borderRadius: 22,
                        borderWidth: 1.5,
                        borderColor: elegida ? DI.verde : '#D5DBE2',
                        backgroundColor: elegida ? '#E8F7EE' : '#FFFFFF',
                        alignItems: 'center',
                        justifyContent: 'center',
                        paddingHorizontal: 14,
                      }}
                    >
                      <Text
                        style={{ fontFamily: FUENTE.tituloMedio, fontSize: 15, color: DI.azul }}
                      >
                        {formatearMonto(m, moneda, idioma).replace(/[.,]00$/, '')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            <Campo
              etiqueta={t.otra}
              tipo="monto"
              value={texto}
              onChangeText={(v) => {
                setTexto(v);
                setError(undefined);
              }}
              keyboardType={decimales ? 'decimal-pad' : 'number-pad'}
              error={error}
              testID="meta-dia-otra"
            />
            <BotonDriver
              texto={t.guardar}
              variante="negro"
              testID="meta-dia-guardar"
              alTocar={() => {
                const monto = montoEscrito(texto, moneda);
                if (!monto || monto <= 0) return setError(t.invalida);
                alGuardar({ monto, moneda });
                setTexto('');
                alCerrar();
              }}
            />
            {actual ? (
              <BotonDriver
                texto={t.quitar}
                variante="texto"
                testID="meta-dia-quitar"
                alTocar={() => {
                  alGuardar(null);
                  alCerrar();
                }}
              />
            ) : null}
            <BotonDriver texto={t.cerrar} variante="borde" alTocar={alCerrar} />
          </HojaDriver>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

import { useEffect, useReducer, useSyncExternalStore, type ReactNode } from 'react';
import { AppState, Image, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Modal, Text, VentanasEnEspera, useSesion } from '@tumbite/movil';
import { pedirDesbloqueo, sobreBloqueo, soltarBloqueo, telefonoBloqueado } from './ofertaBloqueo';
import { TOPE_SIN_OFERTA_MS } from './ofertaBloqueoLogica';
import { IMG } from './piezas/recursos';
import { TEXTOS_TAPA, debeTapar, enPantalla } from './tapaBloqueoLogica';

const FONDO = '#1F4D69';

/**
 * C-OFERTA-SOBRE-BLOQUEO: cubre toda la app mientras está encima del bloqueo sin una oferta a la vista.
 * Las ventanas que quieran abrirse mientras tanto esperan (`VentanasEnEspera`): si no, saldrían encima.
 */
export function ConTapaBloqueo({ children }: { children: ReactNode }) {
  const { idioma } = useSesion();
  const { hayOferta, conViaje } = useSyncExternalStore(
    enPantalla.oir,
    enPantalla.leer,
    enPantalla.leer,
  );
  const [, mirar] = useReducer((n: number) => n + 1, 0);
  const encima = sobreBloqueo();
  const tapada = debeTapar({
    sobreBloqueo: encima,
    bloqueado: encima && telefonoBloqueado(),
    hayOferta,
  });
  useEffect(() => {
    const sub = AppState.addEventListener('change', mirar);
    return () => sub.remove();
  }, []);
  // Al desbloquear, Android no siempre avisa a la app: se mira mientras está puesta.
  useEffect(() => {
    if (!tapada) return;
    const reloj = setInterval(mirar, 500);
    return () => clearInterval(reloj);
  }, [tapada]);
  // Si el inicio no llegó ni a cargar, la tapa no se queda para siempre: vuelve el bloqueo.
  useEffect(() => {
    if (!tapada || conViaje) return;
    const tope = setTimeout(soltarBloqueo, TOPE_SIN_OFERTA_MS + 5_000);
    return () => clearTimeout(tope);
  }, [tapada, conViaje]);
  const t = idioma === 'en' ? TEXTOS_TAPA.en : TEXTOS_TAPA.es;
  return (
    <VentanasEnEspera.Provider value={tapada}>
      {children}
      <VentanasEnEspera.Provider value={false}>
        <Modal
          visible={tapada}
          presentationStyle="pageSheet"
          animationType="none"
          colorBarra={FONDO}
          testID="tapa-bloqueo"
          onRequestClose={() => undefined}
        >
          <SafeAreaView
            style={{
              flex: 1,
              backgroundColor: FONDO,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Image
              source={IMG.logoOscuro}
              style={{ width: 220, height: 64 }}
              resizeMode="contain"
              accessibilityLabel="Divoox Driver"
            />
            {conViaje ? (
              <Pressable
                accessibilityRole="button"
                onPress={pedirDesbloqueo}
                style={{
                  minHeight: 48,
                  marginTop: 24,
                  paddingHorizontal: 24,
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700' }}>
                  {t.desbloquea}
                </Text>
              </Pressable>
            ) : (
              <Text style={{ color: '#FFFFFF', fontSize: 18, marginTop: 24 }}>{t.cargando}</Text>
            )}
          </SafeAreaView>
        </Modal>
      </VentanasEnEspera.Provider>
    </VentanasEnEspera.Provider>
  );
}

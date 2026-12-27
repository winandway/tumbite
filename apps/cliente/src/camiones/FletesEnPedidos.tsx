import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import type { CargaPublicada } from '@tumbite/compartido';
import { COLOR, Icono, LETRA, Text, useSesion } from '@tumbite/movil';
import { Caja } from './Armazon';
import { cargaConPeso, diaLargo, textosCamiones } from './textos';

type MiCarga = CargaPublicada & { respuestas: number };

/**
 * C-CAMIONES-CLASIFICADOS: los fletes en la pestaña Pedidos («Este viaje queda guardado en Pedidos, con
 * su acuerdo y su recibo», pantalla `recibo` de la demostración aprobada). Los contratados y las cargas
 * que siguen abiertas; al tocarlos abren su carga. Quien nunca usó Camiones no ve nada. Si la lectura
 * falla, la lista de pedidos de siempre no se entera. `alSaber` dice si hay alguno.
 */
export function FletesEnPedidos({ alSaber }: { alSaber: (hay: boolean) => void }) {
  const { api, idioma } = useSesion();
  const t = textosCamiones(idioma);
  const [fletes, setFletes] = useState<MiCarga[]>([]);
  const leer = useCallback(
    () =>
      api
        .pedir<{ cargas: MiCarga[] }>('GET', '/datos/camiones/cargas/mias')
        .then((r) => {
          const suyos = r.cargas.filter((g) => g.estado === 'contratada' || g.estado === 'abierta');
          setFletes(suyos);
          alSaber(suyos.length > 0);
        })
        .catch((e: unknown) => console.warn('camiones: no se leyeron los fletes', e)),
    [api, alSaber],
  );
  useEffect(() => {
    void leer();
  }, [leer]);
  if (!fletes.length) return null;
  return (
    <View style={{ gap: 10, marginBottom: 16 }} testID="pedidos-fletes">
      <Text style={LETRA.subtitulo} accessibilityRole="header">
        {t.tusFletes}
      </Text>
      {fletes.map((g) => (
        <Pressable
          key={g.id}
          onPress={() => router.push(`/haul/${g.id}`)}
          accessibilityRole="button"
          testID={`pedidos-flete-${g.id}`}
        >
          <Caja>
            <Text style={LETRA.cuerpoFuerte} numberOfLines={2}>
              {cargaConPeso(g, idioma)}
            </Text>
            <Text style={LETRA.secundario}>
              {`${t.deA(g.recoger, g.entregar)} · ${diaLargo(g.dia, idioma)}`}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={[LETRA.tarjeta, { flex: 1 }]}>
                {g.estado === 'contratada' ? t.verFlete : t.respuestas(g.respuestas)}
              </Text>
              <Icono nombre="chevron-forward" tamano={18} color={COLOR.textoSuave} />
            </View>
          </Caja>
        </Pressable>
      ))}
    </View>
  );
}

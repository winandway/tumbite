import { View } from 'react-native';
import { type Idioma, paradasRecarga } from '@tumbite/compartido';
import { Text } from './diseno';
import { C } from './ui';

/**
 * C-AGUA-RECARGA (9 dic 2026) — todos los países. Las tres paradas de una recarga de agua (recoger los
 * vacíos, recargar, traerlos llenos), como las ven el cliente en su seguimiento y el repartidor en su
 * ruta. Una sola pieza: las dos apps dicen lo mismo.
 */
export function ParadasRecarga({
  etapa,
  estadoPedido,
  idioma,
  comercio,
  botellones,
}: {
  etapa: string;
  estadoPedido: string;
  idioma: Idioma;
  comercio: string;
  botellones: number;
}) {
  const paradas = paradasRecarga(etapa, estadoPedido, idioma, { comercio, botellones });
  return (
    <View testID="paradas-recarga" style={{ gap: 12 }}>
      {paradas.map((p) => {
        const hecha = p.estado === 'hecha';
        const ahora = p.estado === 'ahora';
        return (
          <View key={p.numero} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: hecha ? C.exito : ahora ? C.secundario : '#fff',
                borderWidth: 1,
                borderColor: hecha ? C.exito : ahora ? C.secundario : '#C9CCD1',
              }}
            >
              <Text style={{ color: hecha || ahora ? '#fff' : '#666B73', fontWeight: '700' }}>
                {hecha ? '✓' : String(p.numero)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontWeight: '700',
                  color: p.estado === 'pendiente' ? '#666B73' : C.secundario,
                }}
              >
                {p.titulo}
              </Text>
              <Text style={{ color: '#666B73', fontSize: 13 }}>{p.detalle}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

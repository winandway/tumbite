import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useSesion, useSondeo } from '@tumbite/movil';
import { type ContratoVivo, TarjetaViva } from './TarjetaViva';

/**
 * C-CAMIONES-CLASIFICADOS: la tarjeta viva del flete en el inicio, arriba de la cuadrícula. Solo se
 * pregunta con Camiones abierto y con cuenta; sin fletes en curso no dibuja nada ni ocupa espacio.
 */
export function FletesVivos({ activo }: { activo: boolean }) {
  const { api, idioma, usuario } = useSesion();
  const [contratos, setContratos] = useState<ContratoVivo[]>([]);
  const leer = useCallback(async () => {
    const r = await api.pedir<{ contratos: ContratoVivo[] }>(
      'GET',
      '/datos/camiones/contratos/vivo',
    );
    setContratos(r.contratos);
  }, [api]);
  useSondeo(leer, 60_000, activo && Boolean(usuario));
  if (!activo || !usuario || !contratos.length) return null;
  return (
    <View style={{ gap: 10, marginBottom: 12 }} testID="inicio-fletes-vivos">
      {contratos.map((c) => (
        <TarjetaViva key={c.id} contrato={c} idioma={idioma} compacta />
      ))}
    </View>
  );
}

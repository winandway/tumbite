import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { almacenTelefono, useSesion, useSondeo } from '@tumbite/movil';
import { type ContratoVivo, TarjetaViva } from './TarjetaViva';

/** El teléfono recuerda que esta cuenta tiene un flete en curso. */
export const LLAVE_FLETE_VIVO = 'camiones.fleteVivo';

/**
 * C-CAMIONES-CLASIFICADOS: la tarjeta viva del flete en el inicio, arriba de la cuadrícula. Se
 * pregunta con Camiones abierto y con cuenta. Si el equipo apaga la ciudad con un flete a medias, la
 * tarjeta NO desaparece: el teléfono recuerda que hay un flete en curso y sigue preguntando hasta que
 * termine. Quien nunca contrató un camión no pregunta nada con Camiones apagado. Sin fletes en curso
 * no dibuja nada ni ocupa espacio.
 */
export function FletesVivos({ activo }: { activo: boolean }) {
  const { api, idioma, usuario } = useSesion();
  const [contratos, setContratos] = useState<ContratoVivo[]>([]);
  const [recordado, setRecordado] = useState(false);
  const cuenta = usuario?.id ?? '';
  useEffect(() => {
    if (!cuenta) return;
    let vivo = true;
    Promise.resolve(almacenTelefono.leer(LLAVE_FLETE_VIVO))
      .then((v) => {
        if (vivo) setRecordado(v === cuenta);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [cuenta]);
  const leer = useCallback(async () => {
    const r = await api.pedir<{ contratos: ContratoVivo[] }>(
      'GET',
      '/datos/camiones/contratos/vivo',
    );
    setContratos(r.contratos);
    const hay = r.contratos.length > 0;
    setRecordado(hay);
    // Guardar es un apoyo: si el teléfono no deja, la tarjeta sale igual mientras Camiones esté abierto.
    void Promise.resolve(
      hay
        ? almacenTelefono.guardar(LLAVE_FLETE_VIVO, cuenta)
        : almacenTelefono.borrar(LLAVE_FLETE_VIVO),
    ).catch(() => undefined);
  }, [api, cuenta]);
  const preguntar = Boolean(usuario) && (activo || recordado);
  useSondeo(leer, 60_000, preguntar);
  if (!preguntar || !contratos.length) return null;
  return (
    <View style={{ gap: 10, marginBottom: 12 }} testID="inicio-fletes-vivos">
      {contratos.map((c) => (
        <TarjetaViva key={c.id} contrato={c} idioma={idioma} compacta />
      ))}
    </View>
  );
}

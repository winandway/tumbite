import { useEffect } from 'react';
import { Pressable } from 'react-native';
import { C, DK, Icono, Text, useSesion } from '@tumbite/movil';
import { textosVoz } from './textosVoz';
import { prepararNombreDelViaje, useVozViaje } from './vozDelViaje';
import { viajeConPasajero } from './vozLogica';

/**
 * C-VOZ-BIENVENIDA (22 dic 2026, Richard) — la bocina de la pantalla del viaje: un toque y la voz de
 * bienvenida se calla al momento (y queda apagada en su cuenta, igual que en Cuenta). Otro toque la
 * enciende. Mientras tanto deja listo el audio del nombre del pasajero (se pide con señal, mientras
 * va a buscarlo). Solo en viajes con pasajero.
 */
export function BotonVozViaje({
  viaje,
  idioma,
}: {
  viaje: {
    id: string;
    servicio_id?: string | null;
    pasajero?: string | null;
    voz_idioma?: string | null;
  };
  idioma: string;
}) {
  const { api } = useSesion();
  const { activa, cambiar } = useVozViaje(api);
  const t = textosVoz(idioma);
  const conPasajero = viajeConPasajero(viaje.servicio_id);
  useEffect(() => {
    if (conPasajero && activa) prepararNombreDelViaje(viaje, idioma);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se prepara una vez por viaje y nombre.
  }, [viaje.id, viaje.pasajero, viaje.voz_idioma, activa, conPasajero, idioma]);
  // En la web también se ve (la preferencia es de la cuenta); ahí no suena nada.
  if (!conPasajero) return null;
  return (
    <Pressable
      testID="viaje-voz-bocina"
      accessibilityRole="switch"
      accessibilityState={{ checked: activa }}
      accessibilityLabel={t.titulo}
      accessibilityHint={activa ? t.bocinaApagar : t.bocinaEncender}
      hitSlop={8}
      onPress={() => void cambiar(!activa).catch(() => undefined)}
      style={{
        alignSelf: 'flex-end',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 40,
        paddingHorizontal: 12,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#D6D8DC',
        backgroundColor: DK.blanco,
      }}
    >
      <Icono
        nombre={activa ? 'volume-high-outline' : 'volume-mute-outline'}
        tamano={20}
        color={activa ? C.secundario : '#666B73'}
      />
      <Text
        numberOfLines={1}
        style={{
          flexShrink: 1,
          fontSize: 13,
          fontWeight: '700',
          color: activa ? C.secundario : '#666B73',
        }}
      >
        {activa ? t.bocinaEncendida : t.bocinaApagada}
      </Text>
    </Pressable>
  );
}

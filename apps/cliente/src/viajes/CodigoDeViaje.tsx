import { useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { enIdioma } from '@tumbite/compartido';
import { C, Text, confirmarConSistema, e, useSesion } from '@tumbite/movil';

/**
 * C-VIAJE-SIN-PIN (21 dic 2026, orden de Richard): el código de viaje es una opción del pasajero, en
 * su cuenta, como «Verify your rides» de Uber. Viene apagado: el conductor inicia el viaje con su
 * botón cuando el pasajero está con él. Quien lo enciende lo hace a conciencia: antes ve lo que
 * significa (darle el código al conductor en cada viaje, que el viaje no empieza sin él y que eso
 * puede demorar la salida). Encendido, elige «En todos mis viajes» o «Solo de noche».
 */
type Modo = 'apagado' | 'siempre' | 'noche';

export const TEXTOS_CODIGO_VIAJE = {
  es: {
    titulo: 'Código de viaje',
    interruptor: 'Activar código de viaje',
    ayudaApagado:
      'Tu conductor inicia el viaje cuando estás con él. Si lo prefieres, puedes pedir un código de 4 dígitos para empezar.',
    ayudaEncendido:
      'En cada viaje verás un código de 4 dígitos. Dáselo a tu conductor al subir: sin él, el viaje no empieza.',
    advertencia: {
      pregunta:
        'Con el código activado, en cada viaje tendrás que darle a tu conductor un código de 4 dígitos. El viaje no empieza sin él, y eso puede demorar la salida. ¿Quieres activarlo?',
      si: 'Activar el código',
      no: 'Cancelar',
    },
    siempre: 'En todos mis viajes',
    noche: 'Solo de noche (9 p. m. a 6 a. m.)',
    error: 'No pudimos guardar tu código de viaje. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Ride code',
    interruptor: 'Turn on ride code',
    ayudaApagado:
      'Your driver starts the ride when you’re with them. If you prefer, you can require a 4-digit code to start.',
    ayudaEncendido:
      'On each ride you’ll see a 4-digit code. Give it to your driver when you get in: without it, the ride won’t start.',
    advertencia: {
      pregunta:
        'With the ride code on, you’ll need to give your driver a 4-digit code on every ride. The ride won’t start without it, and that can delay your pickup. Do you want to turn it on?',
      si: 'Turn on the code',
      no: 'Cancel',
    },
    siempre: 'On every ride',
    noche: 'Only at night (9 p.m. to 6 a.m.)',
    error: 'We couldn’t save your ride code. Please try again.',
  },
};

export function CodigoDeViaje() {
  const { api, idioma } = useSesion();
  const t = enIdioma(TEXTOS_CODIGO_VIAJE, idioma);
  const [modo, setModo] = useState<Modo | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ modo: Modo }>('GET', '/datos/cuentas/codigo-viaje')
      .then((r) => {
        if (vivo) setModo(r.modo);
      })
      .catch(() => {
        if (vivo) setModo('apagado');
      });
    return () => {
      vivo = false;
    };
  }, [api]);
  if (modo === null) return null;
  const guardar = (nuevo: Modo) => {
    const antes = modo;
    setModo(nuevo);
    setError(false);
    api.pedir('PUT', '/datos/cuentas/codigo-viaje', { modo: nuevo }).catch(() => {
      setModo(antes);
      setError(true);
    });
  };
  const encendido = modo !== 'apagado';
  const cambiarInterruptor = async (v: boolean) => {
    if (!v) return guardar('apagado');
    const q = t.advertencia;
    if (await confirmarConSistema(q.pregunta, q.si, q.no)) guardar('siempre');
  };
  return (
    <View testID="codigo-de-viaje" style={[e.tarjeta, { gap: 8 }]}>
      <Text style={{ fontWeight: '700', fontSize: 15 }}>{t.titulo}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ flex: 1, color: C.secundario }}>{t.interruptor}</Text>
        <Switch
          testID="codigo-de-viaje-interruptor"
          value={encendido}
          onValueChange={(v) => void cambiarInterruptor(v)}
          accessibilityLabel={t.interruptor}
          trackColor={{ true: C.exito, false: '#D6D8DC' }}
        />
      </View>
      {encendido ? (
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t.titulo}
          style={{ flexDirection: 'row', borderWidth: 1, borderColor: '#D6D8DC', borderRadius: 10 }}
        >
          {(['siempre', 'noche'] as const).map((m) => {
            const activa = modo === m;
            return (
              <Pressable
                key={m}
                testID={`codigo-de-viaje-${m}`}
                accessibilityRole="radio"
                accessibilityState={{ selected: activa, checked: activa }}
                onPress={() => guardar(m)}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  paddingHorizontal: 6,
                  alignItems: 'center',
                  borderRadius: 9,
                  backgroundColor: activa ? C.secundario : 'transparent',
                }}
              >
                <Text
                  style={{
                    fontWeight: '700',
                    textAlign: 'center',
                    fontSize: 13,
                    color: activa ? '#FFFFFF' : C.secundario,
                  }}
                >
                  {m === 'siempre' ? t.siempre : t.noche}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <Text style={{ color: '#666B73', fontSize: 13 }}>
        {encendido ? t.ayudaEncendido : t.ayudaApagado}
      </Text>
      {error ? (
        <Text style={e.error} accessibilityRole="alert">
          {t.error}
        </Text>
      ) : null}
    </View>
  );
}

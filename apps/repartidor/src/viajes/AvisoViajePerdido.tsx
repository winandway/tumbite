import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { Boton, Icono, Text, almacenTelefono } from '@tumbite/movil';

/**
 * C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026, orden de Richard) — todos los países, Moto, Carro y Envíos.
 * Un viaje aceptado solo deja de ser del conductor si él lo suelta, o si el pasajero cancela o pide
 * otro conductor. En ese momento la app pone esta pantalla roja, a pantalla completa, por encima de
 * todo: «Esta carrera ya no es tuya, no vayas». Llega por tres caminos: el aviso (push o WhatsApp),
 * `perdido` en `/datos/conductor/operaciones/actual` (también lo primero al volver la señal) y el
 * código `viaje_no_es_tuyo` con que el servidor rechaza su ubicación, «llegué» o «inicié». Se ve hasta
 * que toca «Entendido»; lo visto se guarda en el teléfono y no vuelve a salir al abrir la app.
 */
/** `otro`: el servidor rechazó un paso con `viaje_no_es_tuyo` y todavía no dijo por qué. */
export type MotivoPerdido = 'cliente_cancelo' | 'cliente_pidio_otro' | 'soporte' | 'otro';
export type ViajePerdido = {
  id: string;
  envio: boolean;
  motivo: MotivoPerdido;
  /**
   * C-CANCELACION-TIEMPO-Y-DISTANCIA (7 dic 2026): lo que se le acreditó por la cancelación (su tiempo
   * y su recorrido hasta la recogida). Con pago, la pantalla lo dice primero y no dice «no vayas».
   */
  pago?: { monto: number; moneda: string } | null;
};

/** Rojo de la marca (Divoox, #F20D20) y su acento oscuro. */
const ROJO = '#F20D20';

const LLAVE = 'divoox.viajes-perdidos-vistos';
/** Lo visto en esta sesión (y lo leído del teléfono): no se vuelve a mostrar. */
const vistos = new Set<string>();
let leido = false;

export const TEXTOS_PERDIDO = {
  es: {
    titulo: (envio: boolean): string =>
      envio ? 'Este envío ya no es tuyo, no vayas' : 'Esta carrera ya no es tuya, no vayas',
    porque: (m: MotivoPerdido, envio: boolean): string =>
      m === 'cliente_pidio_otro'
        ? `El ${envio ? 'cliente' : 'pasajero'} pidió otro conductor.`
        : m === 'cliente_cancelo'
          ? `El ${envio ? 'cliente canceló el envío' : 'pasajero canceló el viaje'}.`
          : m === 'soporte'
            ? `Soporte le pasó el ${envio ? 'envío' : 'viaje'} a otro conductor.`
            : `Este ${envio ? 'envío' : 'viaje'} ya no está a tu nombre.`,
    cuerpo: 'No vayas a la recogida. Quedas libre para recibir otras ofertas.',
    tituloPagado: (envio: boolean, monto: string): string =>
      `El ${envio ? 'cliente' : 'pasajero'} canceló: te pagamos ${monto}`,
    porquePagado: 'Es por tu tiempo y lo que manejaste hasta la recogida. Ya está en tu saldo para trabajar.',
    cuerpoPagado: 'Quedas libre para recibir otras ofertas.',
    entendido: 'Entendido',
  },
  en: {
    titulo: (envio: boolean): string =>
      envio
        ? 'This delivery is no longer yours. Don’t go.'
        : 'This ride is no longer yours. Don’t go.',
    porque: (m: MotivoPerdido, envio: boolean): string =>
      m === 'cliente_pidio_otro'
        ? `The ${envio ? 'customer' : 'rider'} asked for another driver.`
        : m === 'cliente_cancelo'
          ? `The ${envio ? 'customer canceled the delivery' : 'rider canceled the trip'}.`
          : m === 'soporte'
            ? `Support passed the ${envio ? 'delivery' : 'ride'} to another driver.`
            : `This ${envio ? 'delivery' : 'ride'} is no longer under your name.`,
    cuerpo: 'Don’t go to the pickup. You’re free to get new offers.',
    tituloPagado: (envio: boolean, monto: string): string =>
      `The ${envio ? 'customer' : 'rider'} canceled: you get ${monto}`,
    porquePagado:
      'For your time and the distance you drove to the pickup. It’s in your balance to work with.',
    cuerpoPagado: 'You’re free to get new offers.',
    entendido: 'Got it',
  },
};

async function leerVistos() {
  if (leido) return;
  leido = true;
  try {
    const crudo = await almacenTelefono.leer(LLAVE);
    const lista: unknown = crudo ? JSON.parse(crudo) : [];
    if (Array.isArray(lista)) for (const id of lista) if (typeof id === 'string') vistos.add(id);
  } catch {
    // Sin poder leer, se muestra (es mejor verlo dos veces que ir a una recogida que no es suya).
  }
}

function guardarVisto(id: string) {
  vistos.add(id);
  // Solo los últimos 20: el servidor no devuelve uno de hace más de dos horas.
  void Promise.resolve(
    almacenTelefono.guardar(LLAVE, JSON.stringify([...vistos].slice(-20))),
  ).catch(() => undefined);
}

/** Si hay que poner la pantalla roja ahora, y cómo se da por vista. */
export function useViajePerdidoPorMostrar(perdido: ViajePerdido | null | undefined) {
  const [listo, setListo] = useState(leido);
  const [, refrescar] = useState(0);
  useEffect(() => {
    if (!leido) void leerVistos().then(() => setListo(true));
  }, []);
  const entendido = useCallback(() => {
    if (perdido) guardarVisto(perdido.id);
    refrescar((n) => n + 1);
  }, [perdido]);
  return { mostrar: Boolean(listo && perdido && !vistos.has(perdido.id)), entendido };
}

export function PantallaViajePerdido({
  perdido,
  idioma,
  alEntendido,
}: {
  perdido: ViajePerdido;
  idioma: Idioma;
  alEntendido: () => void;
}) {
  const t = enIdioma(TEXTOS_PERDIDO, idioma);
  const pago =
    perdido.motivo === 'cliente_cancelo' && perdido.pago && perdido.pago.monto > 0
      ? formatearMonto(perdido.pago.monto, perdido.pago.moneda, idioma)
      : null;
  return (
    <SafeAreaView
      testID="viaje-perdido-pantalla-roja"
      accessibilityRole="alert"
      style={{ flex: 1, backgroundColor: ROJO }}
    >
      <View style={{ flex: 1, justifyContent: 'center', padding: 28, gap: 18 }}>
        <Icono nombre="close-circle-outline" tamano={72} color="#FFFFFF" />
        <Text style={{ color: '#FFFFFF', fontSize: 30, fontWeight: '800', lineHeight: 36 }}>
          {pago ? t.tituloPagado(perdido.envio, pago) : t.titulo(perdido.envio)}
        </Text>
        <Text style={{ color: '#FFFFFF', fontSize: 18, lineHeight: 25 }}>
          {pago ? t.porquePagado : t.porque(perdido.motivo, perdido.envio)}
        </Text>
        <Text style={{ color: '#FFFFFF', fontSize: 18, lineHeight: 25 }}>
          {pago ? t.cuerpoPagado : t.cuerpo}
        </Text>
      </View>
      <View style={{ padding: 20 }}>
        <Boton
          texto={t.entendido}
          alTocar={alEntendido}
          testID="viaje-perdido-entendido"
          secundario
        />
      </View>
    </SafeAreaView>
  );
}

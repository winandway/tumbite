import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Idioma, enIdioma, formatearMonto, textoDistancia } from '@tumbite/compartido';
import { BotonDriver, DK, FUENTE, Icono, Text, almacenTelefono } from '@tumbite/movil';
import { IMG } from '../piezas/recursos';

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
  /** C-AVISO-CANCELADA-CLARO: los datos de la carrera para que la reconozca. */
  recogida?: string | null;
  /** Km a la recogida cuando aceptó. */
  km?: number | null;
  /** País del viaje («US», «VE»…): decide millas o km (C-DISTANCIA-POR-PAIS). */
  pais?: string | null;
  /** Minutos que la carrera fue suya (de aceptar a la cancelación). */
  minutos?: number | null;
  /** Cuándo dejó de ser suya (UTC, «AAAA-MM-DD HH:MM:SS»). */
  fin?: string | null;
};

/**
 * C-AVISO-CANCELADA-CLARO (7 dic 2026, Richard: «esa pantalla roja asusta… uno cree que se le cerró la
 * cuenta… fondo blanco, una cosita rojita, el logo de la empresa… le falta información»). Pantalla
 * blanca con el logo de Divoox Driver, el aviso en un círculo rojo suave, el pago en verde y los datos
 * de la carrera (recogida, hora, distancia y minutos). Sigue a pantalla completa y por encima de todo.
 */
const ROJO_SUAVE = '#FDE7E9';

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
    noVayas: 'No vayas a la recogida.',
    libre: 'Quedas libre para recibir otras ofertas.',
    pagamos: 'Te pagamos',
    saldo:
      'Ya está en tu saldo para trabajar: paga tus comisiones dentro de Divoox. No es efectivo y no se retira.',
    detalle: 'La carrera',
    filaRecogida: 'Recogida',
    filaHora: 'Cancelada a las',
    filaKm: 'Aceptaste a',
    km: (distancia: string): string => `${distancia} de la recogida`,
    filaMinutos: 'Tiempo con la carrera',
    minutos: (min: number): string => `${min} min`,
    tituloPagado: (envio: boolean, monto: string): string =>
      `El ${envio ? 'cliente' : 'pasajero'} canceló: te pagamos ${monto}`,
    tituloCancelo: (envio: boolean): string =>
      `El ${envio ? 'cliente canceló el envío' : 'pasajero canceló la carrera'}`,
    porquePagado: 'Es por tu tiempo y lo que manejaste hasta la recogida.',
    sinPago:
      'Canceló en los primeros minutos o antes de que avanzaras hacia la recogida, por eso esta cancelación no lleva pago.',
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
    noVayas: 'Don’t go to the pickup.',
    libre: 'You’re free to get new offers.',
    pagamos: 'We paid you',
    saldo:
      'It’s in your balance to work with: it pays your commissions inside Divoox. It’s not cash and can’t be withdrawn.',
    detalle: 'The ride',
    filaRecogida: 'Pickup',
    filaHora: 'Canceled at',
    filaKm: 'You accepted at',
    km: (distancia: string): string => `${distancia} from the pickup`,
    filaMinutos: 'Time on the ride',
    minutos: (min: number): string => `${min} min`,
    tituloPagado: (envio: boolean, monto: string): string =>
      `The ${envio ? 'customer' : 'rider'} canceled: you get ${monto}`,
    tituloCancelo: (envio: boolean): string =>
      `The ${envio ? 'customer canceled the delivery' : 'rider canceled the ride'}`,
    porquePagado: 'For your time and the distance you drove to the pickup.',
    sinPago:
      'They canceled in the first few minutes or before you headed to the pickup, so this cancellation has no payment.',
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

/** ¿Ya tocó «Entendido» en ese viaje? */
export const perdidoLeido = (id: string) => vistos.has(id);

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

/**
 * C-OFERTA-SOBRE-PERDIDA: la oferta sale y suena encima de esta pantalla (su sonido vive en su hoja). Al
 * responder o vencer, la pantalla sigue debajo hasta «Entendido».
 */
export function ViajePerdidoConOfertas({
  ofertas,
  ...pantalla
}: Parameters<typeof PantallaViajePerdido>[0] & { ofertas: ReactNode }) {
  return (
    <>
      <PantallaViajePerdido {...pantalla} />
      {ofertas}
    </>
  );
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
  const titulo = pago
    ? t.tituloCancelo(perdido.envio)
    : perdido.motivo === 'cliente_cancelo'
      ? t.tituloCancelo(perdido.envio)
      : t.titulo(perdido.envio);
  const hora = perdido.fin
    ? new Date(`${perdido.fin.replace(' ', 'T')}Z`).toLocaleTimeString(
        idioma === 'en' ? 'en-US' : 'es-US',
        { hour: 'numeric', minute: '2-digit' },
      )
    : null;
  // C-DISTANCIA-POR-PAIS: millas en EE. UU., km en el resto (o lo que el conductor eligió).
  const km =
    perdido.km != null && perdido.km > 0 ? textoDistancia(perdido.km, idioma, perdido.pais) : null;
  const filas = [
    perdido.recogida ? { nombre: t.filaRecogida, valor: perdido.recogida } : null,
    hora ? { nombre: t.filaHora, valor: hora } : null,
    km ? { nombre: t.filaKm, valor: t.km(km) } : null,
    perdido.minutos != null ? { nombre: t.filaMinutos, valor: t.minutos(perdido.minutos) } : null,
  ].filter((x): x is { nombre: string; valor: string } => Boolean(x));
  return (
    <SafeAreaView
      testID="viaje-perdido-pantalla"
      accessibilityRole="alert"
      style={{ flex: 1, backgroundColor: DK.blanco }}
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, gap: 18 }}>
        <Image
          source={IMG.logo}
          style={{ width: 150, height: 37, alignSelf: 'center' }}
          resizeMode="contain"
          accessibilityLabel="Divoox Driver"
        />
        <View style={{ alignItems: 'center', gap: 14, marginTop: 12 }}>
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: ROJO_SUAVE,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icono nombre="close-circle-outline" tamano={40} color={DK.rojo} />
          </View>
          <Text
            style={{
              fontFamily: FUENTE.titulo,
              fontSize: 24,
              lineHeight: 30,
              color: DK.negro,
              textAlign: 'center',
            }}
          >
            {titulo}
          </Text>
          <Text style={{ color: DK.gris, fontSize: 15.5, lineHeight: 22, textAlign: 'center' }}>
            {pago
              ? t.libre
              : perdido.motivo === 'cliente_cancelo'
                ? t.sinPago
                : t.porque(perdido.motivo, perdido.envio)}
          </Text>
        </View>
        {pago ? (
          <View
            testID="viaje-perdido-pago"
            style={{ backgroundColor: DK.verdeSuave, borderRadius: 14, padding: 16, gap: 6 }}
          >
            <Text style={{ color: DK.verde, fontSize: 14, fontFamily: FUENTE.tituloMedio }}>
              {t.pagamos}
            </Text>
            <Text style={{ color: DK.verde, fontSize: 32, fontFamily: FUENTE.titulo }}>{pago}</Text>
            <Text style={{ color: DK.negro, fontSize: 14, lineHeight: 20 }}>{t.porquePagado}</Text>
            <Text style={{ color: DK.gris, fontSize: 13, lineHeight: 19 }}>{t.saldo}</Text>
          </View>
        ) : (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              backgroundColor: ROJO_SUAVE,
              borderRadius: 14,
              padding: 14,
            }}
          >
            <Icono nombre="alert-circle-outline" tamano={22} color={DK.rojo} />
            <Text style={{ flex: 1, color: DK.negro, fontSize: 15, lineHeight: 21 }}>
              {t.noVayas} {t.libre}
            </Text>
          </View>
        )}
        {filas.length ? (
          <View
            style={{
              borderWidth: 1,
              borderColor: DK.borde,
              borderRadius: 14,
              paddingHorizontal: 16,
              paddingVertical: 6,
            }}
          >
            <Text
              style={{
                fontFamily: FUENTE.tituloMedio,
                fontSize: 13,
                color: DK.gris,
                paddingVertical: 8,
              }}
            >
              {t.detalle.toUpperCase()}
            </Text>
            {filas.map((f, i) => (
              <View
                key={f.nombre}
                style={{
                  paddingVertical: 10,
                  borderTopWidth: i === 0 ? 0 : 1,
                  borderTopColor: DK.borde,
                  gap: 2,
                }}
              >
                <Text style={{ color: DK.gris, fontSize: 13 }}>{f.nombre}</Text>
                <Text style={{ color: DK.negro, fontSize: 15, lineHeight: 21 }}>{f.valor}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
      <View style={{ padding: 20 }}>
        <BotonDriver texto={t.entendido} alTocar={alEntendido} testID="viaje-perdido-entendido" />
      </View>
    </SafeAreaView>
  );
}

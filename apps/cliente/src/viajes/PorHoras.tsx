import { type ReactNode, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  type ImageSourcePropType,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  type CotizacionViaje,
  type FranjaPorHoras,
  type Idioma,
  type OpcionesPorHoras,
  type ServicioPorHorasVivo,
  formatearMonto,
  horasCobradas,
  precioDeFranja,
  relojTexto,
  sumaHoras,
} from '@tumbite/compartido';
import { C, COLOR, Icono, type NombreIcono, Text } from '@tumbite/movil';
import { BotonGrande } from './BotonGrande';

/**
 * C-POR-HORAS (14 dic 2026, diseño aprobado por Richard: «las quiero tal cual en esos diseños… ni
 * más ni menos»): el carro (o la moto) con conductor por horas enteras, como «Hourly» de Uber y «Por
 * horas» de Cabify. Las piezas copian las pantallas aprobadas (carro-por-horas y moto-por-horas):
 * elegir las horas (total en vivo y las tarifas a la vista), revisar el pedido (qué incluye y las
 * reglas) y el servicio en curso (mapa, reloj, conductor y «Agregar 1 hora» con su precio).
 */

/** Los colores del diseño aprobado (el rojo es el de la marca). */
const AZUL = '#1d3c5a';
const VERDE = '#15803d';
const VERDE_FONDO = '#e8f3ea';
const BORDE = '#e5e7eb';
const GRIS = '#f3f4f6';
const SUAVE = '#6b7280';
const NEGRO = '#111111';
const TEXTO_REGLA = '#1f2937';
const TEXTO_LINEA = '#4b5563';

/** Un texto con partes en negrita: «Paradas y kilómetros **sin límite** dentro de la ciudad». */
type Rico = readonly (string | { b: string })[];

export function textosPorHoras(idioma: Idioma) {
  const en = idioma === 'en';
  const hora = (n: number) => (en ? (n === 1 ? 'hour' : 'hours') : n === 1 ? 'hora' : 'horas');
  const esMoto = (servicio: string) => servicio === 'moto';
  return {
    porHoras: en ? 'By the hour' : 'Por horas',
    nuevo: en ? 'NEW' : 'NUEVO',
    hora,
    cuantas: en ? 'How many hours do you need?' : '¿Cuántas horas lo necesitas?',
    mas: en ? 'More' : 'Más',
    hastaN: (n: number) => (en ? `up to ${n}` : `hasta ${n}`),
    totalServicio: en ? 'Service total' : 'Total del servicio',
    porHora: en ? '/ hour' : '/ hora',
    porHoraUnica: (monto: string) => (en ? `${monto} per hour` : `${monto} por hora`),
    unPasajero: en ? '1 rider · helmet included' : '1 pasajero · casco incluido',
    horasCortas: (n: number, monto: string) => `${n} h ${monto}`,
    dia: (desde: number, hasta: number) =>
      en ? `Day · ${hh(desde, en)}–${hh(hasta, en)}` : `Día · ${hh(desde, en)}–${hh(hasta, en)}`,
    noche: (desde: number, hasta: number) =>
      en
        ? `Night · ${hh(desde, en)}–${hh(hasta, en)}`
        : `Noche · ${hh(desde, en)}–${hh(hasta, en)}`,
    aplicaAhora: en ? 'APPLIES NOW' : 'APLICA AHORA',
    dondeTeBuscamos: en ? 'Where do we pick you up?' : '¿Dónde te buscamos?',
    recogida: en ? 'Pickup' : 'Recogida',
    sinRecogida: en ? 'Choose your pickup' : 'Elige tu punto de recogida',
    agregarParadas: en ? 'Add stops' : 'Agregar paradas',
    opcional: en ? 'Optional' : 'Opcional',
    paradasSinLimite: (en
      ? ['Stops and miles ', { b: 'with no limit' }, ' inside the city.']
      : ['Paradas y kilómetros ', { b: 'sin límite' }, ' dentro de la ciudad.']) as Rico,
    teEspera: (servicio: string): Rico =>
      esMoto(servicio)
        ? en
          ? ['Your driver ', { b: 'waits for you' }, ' at every stop.']
          : ['El conductor ', { b: 'te espera' }, ' en cada parada.']
        : en
          ? ['Your driver ', { b: 'waits for you in the car' }, ' at every stop.']
          : ['El conductor ', { b: 'te espera en el carro' }, ' en cada parada.'],
    casco: (en
      ? ['A helmet is required. ', { b: 'Your driver brings one for you.' }]
      : ['El casco es obligatorio. ', { b: 'Tu conductor lleva uno para ti.' }]) as Rico,
    revisarYPedir: (monto: string) =>
      en ? `Review and book · ${monto}` : `Revisar y pedir · ${monto}`,
    revisa: en ? 'Review your booking' : 'Revisa tu pedido',
    titulo: (servicio: string, n: number) =>
      en
        ? `${esMoto(servicio) ? 'Moto' : 'Car'} for ${n} ${hora(n)}`
        : `${esMoto(servicio) ? 'Moto' : 'Carro'} por ${n} ${hora(n)}`,
    subtitulo: (servicio: string) =>
      esMoto(servicio)
        ? en
          ? '1 rider · helmet included · now'
          : '1 pasajero · casco incluido · ahora'
        : en
          ? 'With a driver · starts now'
          : 'Con conductor · empieza ahora',
    parada: (n: number) => (en ? `Stop ${n}` : `Parada ${n}`),
    lineaHoras: (n: number, monto: string, franja: FranjaPorHoras | null) =>
      franja == null
        ? `${n} ${hora(n)} × ${monto}`
        : en
          ? `${n} ${hora(n)} × ${monto} (${franja === 'dia' ? 'day' : 'night'} rate)`
          : `${n} ${hora(n)} × ${monto} (tarifa de ${franja === 'dia' ? 'día' : 'noche'})`,
    incluidas: en ? 'Stops and miles in the city' : 'Paradas y kilómetros en la ciudad',
    incluidos: en ? 'Included' : 'Incluidos',
    total: 'Total',
    regla1: (servicio: string): Rico =>
      esMoto(servicio)
        ? en
          ? ['Time starts when ', { b: 'you get on the moto' }, '.']
          : ['El tiempo empieza cuando ', { b: 'te subes a la moto' }, '.']
        : en
          ? ['Time starts when ', { b: 'you get in the car' }, '.']
          : ['El tiempo empieza cuando ', { b: 'subes al carro' }, '.'],
    regla2: (monto: string): Rico =>
      en
        ? ['If you need more, ', { b: 'add another hour from the trip' }, ` for ${monto}.`]
        : ['Si necesitas más, ', { b: 'agregas otra hora desde el viaje' }, ` por ${monto}.`],
    regla3: (n: number): Rico =>
      en
        ? [`If you finish early, the ${n} ${hora(n)} you booked are charged.`]
        : [`Si terminas antes, se cobran las ${n} ${hora(n)} pedidas.`],
    reglaCasco: (en
      ? ['Wear the helmet for the whole ride. Your driver brings one.']
      : ['Usa el casco en todo el recorrido. Tu conductor lleva uno.']) as Rico,
    cambiar: en ? 'Change' : 'Cambiar',
    pedirPorHoras: (servicio: string, n: number) =>
      en
        ? `Book ${esMoto(servicio) ? 'moto' : 'car'} for ${n} ${hora(n)}`
        : `Pedir ${esMoto(servicio) ? 'moto' : 'carro'} por ${n} ${hora(n)}`,
    precioCerrado: en
      ? 'Closed price: it does not change during the service.'
      : 'Precio cerrado: no cambia durante el servicio.',
    // Durante el servicio.
    enCurso: (servicio: string) =>
      en
        ? `Your ${esMoto(servicio) ? 'moto' : 'car'} by the hour is in progress`
        : `Tu ${esMoto(servicio) ? 'moto' : 'carro'} por horas está en curso`,
    // El título del viaje antes de subir (no hay destino: es tiempo con el conductor).
    tituloEnCurso: en ? 'Your driver is with you' : 'Tu conductor está contigo',
    teQuedan: (hora: string) =>
      en ? `Time left · you finish at ${hora}` : `Te quedan · terminas ${hora}`,
    empiezaAlSubir: en ? 'The clock starts when you get in' : 'El reloj empieza cuando subes',
    porTerminar: en
      ? 'Your time is almost up. Add an hour if you need more.'
      : 'Tu tiempo está por terminar. Agrega una hora si necesitas más.',
    cortesia: en
      ? 'Your time is up. You are in the courtesy minutes.'
      : 'Se acabó tu tiempo. Estás en los minutos de cortesía.',
    extraCorriendo: (min: number, monto: string) =>
      en
        ? `${min} extra minutes · ${monto}, paid to your driver at the end`
        : `${min} minutos extra · ${monto}, se pagan al conductor al final`,
    agregarHora: en ? 'Add 1 hour' : 'Agregar 1 hora',
    maximo: (n: number) =>
      en ? `You reached the ${n}-hour limit.` : `Llegaste al máximo de ${n} horas.`,
    horasTotales: (n: number) => (en ? `${n} hours booked` : `${n} horas pedidas`),
    /** Lo pagado al subir y, si se agregó algo, lo que falta (o se pagó al final). */
    pagadoAlSubir: (alSubir: string, agregado: string | null, terminado: boolean) =>
      en
        ? `You paid ${alSubir} when you got in.` +
          (agregado
            ? ` ${terminado ? 'You paid' : 'You pay'} ${agregado} more for the added time.`
            : '')
        : `Pagaste ${alSubir} al subir.` +
          (agregado
            ? ` ${terminado ? 'Pagaste' : 'Pagas'} ${agregado} más por el tiempo agregado.`
            : ''),
    // La hora agregada se paga en mano con la forma de pago del viaje (el saldo no se descuenta otra vez).
    pagaEnMano: (pagoMovil: boolean) =>
      en
        ? `The added hour is paid to your driver ${pagoMovil ? 'by mobile payment' : 'in cash'}.`
        : `La hora agregada se paga al conductor ${pagoMovil ? 'con pago móvil' : 'en efectivo'}.`,
    agregada: en
      ? 'Hour added. Your driver already knows.'
      : 'Hora agregada. Tu conductor ya lo sabe.',
    // La hoja del servicio en curso.
    vehiculoYNota: (vehiculo: string, nota: string | null) =>
      nota ? `${vehiculo} · ${nota}` : vehiculo,
    llamar: en ? 'Call' : 'Llamar',
    mensaje: en ? 'Message' : 'Mensaje',
    compartir: en ? 'Share' : 'Compartir',
    proximaParada: en ? 'Next stop' : 'Próxima parada',
    sinParadas: en ? 'No stops yet' : 'Sin paradas por ahora',
    masParada: en ? '+ Stop' : '+ Parada',
    centroSeguridad: en ? 'Safety center' : 'Centro de seguridad',
    volver: en ? 'Back' : 'Volver',
  };
}

function hh(h: number, en: boolean): string {
  if (en) return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'am' : 'pm'}`;
  if (h === 0) return '12 am';
  if (h === 12) return '12 pm';
  return h < 12 ? `${h} am` : `${h - 12} pm`;
}

/** El total en vivo de unas horas que empiezan ahora (cada hora con la franja en que empieza). */
export function totalPorHoras(o: OpcionesPorHoras, horas: number, ahora = new Date()) {
  return sumaHoras(
    horasCobradas({
      inicio: ahora,
      horas,
      zonaHoraria: o.zonaHoraria,
      precios: o.precios,
      tarifa: o,
    }),
  ).cliente;
}

/** Una sola tarifa (la moto, hasta que haya tarifa de noche): día y noche cuestan lo mismo. */
export function tarifaUnica(o: { precios: OpcionesPorHoras['precios'] }): boolean {
  return o.precios.dia.cliente === o.precios.noche.cliente;
}

/** Un texto del diseño con sus partes en negrita. */
function TextoRico({
  partes,
  tamano = 13,
  color = TEXTO_REGLA,
}: {
  partes: Rico;
  tamano?: number;
  color?: string;
}) {
  return (
    <Text style={{ flex: 1, fontSize: tamano, lineHeight: tamano * 1.4, color }}>
      {partes.map((p, i) =>
        typeof p === 'string' ? (
          p
        ) : (
          <Text key={i} style={{ fontWeight: '700', fontSize: tamano, color }}>
            {p.b}
          </Text>
        ),
      )}
    </Text>
  );
}

/** Una fila de regla o de chulito del diseño: el ícono a la izquierda y el texto. */
function Info({
  icono,
  color = AZUL,
  partes,
}: {
  icono: NombreIcono | 'casco';
  color?: string;
  partes: Rico;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 6 }}>
      <View style={{ marginTop: 1 }}>
        {icono === 'casco' ? (
          <Casco color={color} />
        ) : (
          <Icono nombre={icono} tamano={18} color={color} />
        )}
      </View>
      <TextoRico partes={partes} />
    </View>
  );
}

/** El casco del diseño de la moto (no hay uno en el juego de íconos). */
function Casco({ color, tamano = 18 }: { color: string; tamano?: number }) {
  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 24 24" fill="none">
      <Path d="M3 16a9 9 0 0 1 18 0v1H3z" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Path d="M12 7v4h9" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

/** El punto de la recogida (anillo negro) y el cuadrito rojo de una parada, del diseño. */
function PuntoRecogida() {
  return (
    <View
      style={{ width: 13, height: 13, borderRadius: 7, borderWidth: 3.5, borderColor: NEGRO }}
    />
  );
}
function CuadroParada() {
  return <View style={{ width: 13, height: 13, borderRadius: 3, backgroundColor: C.primario }} />;
}

/** «Ahora · Programar · Por horas»: la insignia «NUEVO» del diseño aprobado. */
export function InsigniaNuevo({ idioma }: { idioma: Idioma }) {
  return (
    <View
      style={{
        position: 'absolute',
        top: -9,
        right: -4,
        backgroundColor: AZUL,
        borderRadius: 8,
        paddingHorizontal: 6,
        paddingVertical: 2,
      }}
    >
      <Text style={{ color: '#FFFFFF', fontSize: 9.5, fontWeight: '700', letterSpacing: 0.2 }}>
        {textosPorHoras(idioma).nuevo}
      </Text>
    </View>
  );
}

/**
 * El pie fijo del diseño (botón rojo de 52 de alto y, si hace falta, una línea chica debajo). Con
 * `precio`, el precio va más chico al lado del texto («Agregar 1 hora · $13,80»).
 */
export function PiePorHoras({
  texto,
  precio,
  nota,
  alTocar,
  cargando = false,
  apagado = false,
  error,
  borde = true,
  testID,
}: {
  texto: string;
  precio?: string;
  nota?: string;
  alTocar: () => void;
  cargando?: boolean;
  apagado?: boolean;
  error?: string;
  borde?: boolean;
  testID?: string;
}) {
  const abajo = useSafeAreaInsets().bottom;
  return (
    <View
      style={{
        paddingTop: borde ? 12 : 10,
        paddingHorizontal: 16,
        paddingBottom: Math.max(abajo, borde ? 26 : 24),
        borderTopWidth: borde ? 1 : 0,
        borderTopColor: BORDE,
        backgroundColor: '#FFFFFF',
        width: '100%',
        maxWidth: 640,
        alignSelf: 'center',
      }}
    >
      {error ? (
        <Text
          accessibilityRole="alert"
          style={{ color: C.primario, fontWeight: '700', marginBottom: 8 }}
        >
          {error}
        </Text>
      ) : null}
      <Pressable
        onPress={() => !apagado && !cargando && alTocar()}
        accessibilityRole="button"
        accessibilityLabel={precio ? `${texto} · ${precio}` : texto}
        accessibilityState={{ disabled: apagado, busy: cargando }}
        testID={testID}
        style={({ pressed }) => ({
          height: 52,
          borderRadius: 14,
          backgroundColor: apagado ? '#F7A1A8' : pressed ? C.acento : C.primario,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        })}
      >
        {cargando ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <>
            <Text
              numberOfLines={1}
              style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 16.5, flexShrink: 1 }}
            >
              {texto}
            </Text>
            {precio ? (
              <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 13, opacity: 0.9 }}>
                {`· ${precio}`}
              </Text>
            ) : null}
          </>
        )}
      </Pressable>
      {nota ? (
        <Text style={{ fontSize: 11.5, color: SUAVE, textAlign: 'center', marginTop: 7 }}>
          {nota}
        </Text>
      ) : null}
    </View>
  );
}

/** El título de sección del diseño (Poppins 16, o 15 en «¿Dónde te buscamos?»). */
function Seccion({ texto, tamano = 16 }: { texto: string; tamano?: number }) {
  return (
    <Text
      accessibilityRole="header"
      style={{ fontSize: tamano, fontWeight: '700', color: NEGRO, marginTop: 4, marginBottom: 8 }}
    >
      {texto}
    </Text>
  );
}

/**
 * Paso 2 del diseño: elegir las horas, ver el total y las tarifas, dónde te buscamos y las paradas.
 * El botón «Revisar y pedir» va en el pie fijo (`PiePorHoras`).
 */
export function ElegirHoras({
  idioma,
  servicio,
  opciones,
  horas,
  cambiarHoras,
  recogida,
  alTocarRecogida,
  paradas,
}: {
  idioma: Idioma;
  servicio: string;
  opciones: OpcionesPorHoras;
  horas: number;
  cambiarHoras: (n: number) => void;
  recogida: string;
  alTocarRecogida: () => void;
  /** El editor de paradas de siempre, con «Agregar paradas · Opcional» del diseño. */
  paradas: ReactNode;
}) {
  const t = textosPorHoras(idioma);
  const [verMas, setVerMas] = useState(horas > 4);
  const max = opciones.horasMax;
  const total = totalPorHoras(opciones, horas);
  const ahora = precioDeFranja(opciones.precios, opciones.franjaAhora).cliente;
  const monto = (n: number) => formatearMonto(n, opciones.moneda, idioma);
  const unica = tarifaUnica(opciones);
  const botones = verMas
    ? Array.from({ length: max }, (_, i) => i + 1)
    : [1, 2, 3, 4].filter((n) => n <= max);
  const boton = (si: boolean) => ({
    width: verMas ? ('22%' as const) : ('18%' as const),
    flexGrow: 1,
    height: 58,
    borderRadius: 14,
    borderWidth: si ? 2 : 1,
    borderColor: si ? C.primario : BORDE,
    backgroundColor: si ? '#fff5f6' : '#FFFFFF',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  });
  return (
    <View testID="por-horas-elegir">
      <Seccion texto={t.cuantas} />
      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}
        accessibilityRole="radiogroup"
      >
        {botones.map((n) => {
          const si = n === horas;
          return (
            <Pressable
              key={n}
              onPress={() => cambiarHoras(n)}
              accessibilityRole="radio"
              accessibilityState={{ checked: si }}
              testID={`por-horas-${n}`}
              style={boton(si)}
            >
              <Text
                style={{
                  fontSize: 18,
                  lineHeight: 19,
                  fontWeight: '700',
                  color: si ? C.primario : NEGRO,
                }}
              >
                {n}
              </Text>
              <Text style={{ fontSize: 10.5, fontWeight: '600', color: si ? C.primario : SUAVE }}>
                {t.hora(n)}
              </Text>
            </Pressable>
          );
        })}
        {!verMas && max > 4 ? (
          <Pressable
            onPress={() => setVerMas(true)}
            accessibilityRole="button"
            testID="por-horas-mas"
            style={boton(false)}
          >
            <Text style={{ fontSize: 16, lineHeight: 18, fontWeight: '700', color: NEGRO }}>
              {t.mas}
            </Text>
            <Text style={{ fontSize: 10.5, fontWeight: '600', color: SUAVE }}>{t.hastaN(max)}</Text>
          </Pressable>
        ) : null}
      </View>
      <View
        testID="por-horas-total"
        style={{
          backgroundColor: AZUL,
          borderRadius: 16,
          paddingVertical: 12,
          paddingHorizontal: 16,
          flexDirection: 'row',
          alignItems: 'center',
          marginBottom: 10,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#FFFFFF', opacity: 0.85, fontSize: 12 }}>
            {`${horas} ${t.hora(horas)} × ${monto(ahora)}`}
          </Text>
          <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 15 }}>
            {t.totalServicio}
          </Text>
        </View>
        <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 28 }}>{monto(total)}</Text>
      </View>
      {unica ? (
        // Moto: una sola tarifa, con lo que cuestan 1, 3 y 4 horas a la derecha.
        <View
          testID="por-horas-tarifa-unica"
          style={{
            borderWidth: 1.5,
            borderColor: AZUL,
            backgroundColor: '#f1f5f9',
            borderRadius: 12,
            paddingVertical: 8,
            paddingHorizontal: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginBottom: 12,
          }}
        >
          <Icono nombre="time-outline" tamano={20} color={AZUL} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: NEGRO }}>
              {t.porHoraUnica(monto(ahora))}
            </Text>
            <Text style={{ fontSize: 11, color: SUAVE }}>{t.unPasajero}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 11.5, lineHeight: 15, color: TEXTO_LINEA }}>
              {t.horasCortas(1, monto(ahora))}
            </Text>
            <Text style={{ fontSize: 11.5, lineHeight: 15, color: TEXTO_LINEA }}>
              {`${t.horasCortas(3, monto(3 * ahora))} · ${t.horasCortas(4, monto(4 * ahora))}`}
            </Text>
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
          {(['dia', 'noche'] as const).map((f) => {
            const aplica = opciones.franjaAhora === f;
            return (
              <View
                key={f}
                testID={`por-horas-tarifa-${f}`}
                style={{
                  flex: 1,
                  borderRadius: 12,
                  borderWidth: aplica ? 1.5 : 1,
                  borderColor: aplica ? AZUL : BORDE,
                  backgroundColor: aplica ? '#f1f5f9' : '#FFFFFF',
                  paddingVertical: 8,
                  paddingHorizontal: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <Icono
                  nombre={f === 'dia' ? 'sunny-outline' : 'moon-outline'}
                  tamano={20}
                  color={aplica ? AZUL : SUAVE}
                />
                <View style={{ flexShrink: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: NEGRO }}>
                    {`${monto(precioDeFranja(opciones.precios, f).cliente)} ${t.porHora}`}
                  </Text>
                  <Text style={{ fontSize: 11, color: SUAVE }}>
                    {f === 'dia'
                      ? t.dia(opciones.nocheHastaH, opciones.nocheDesdeH)
                      : t.noche(opciones.nocheDesdeH, opciones.nocheHastaH)}
                  </Text>
                  {aplica ? (
                    <View
                      style={{
                        alignSelf: 'flex-start',
                        backgroundColor: '#dbe6f0',
                        borderRadius: 6,
                        paddingHorizontal: 5,
                        paddingVertical: 1,
                        marginTop: 3,
                      }}
                    >
                      <Text style={{ fontSize: 9.5, fontWeight: '700', color: AZUL }}>
                        {t.aplicaAhora}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      )}
      <Seccion texto={t.dondeTeBuscamos} tamano={15} />
      <Pressable
        onPress={alTocarRecogida}
        accessibilityRole="button"
        testID="por-horas-recogida"
        style={{
          borderWidth: 1,
          borderColor: BORDE,
          borderRadius: 14,
          paddingVertical: 10,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <PuntoRecogida />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 11.5, color: SUAVE }}>{t.recogida}</Text>
          <Text style={{ fontSize: 14.5, fontWeight: '600', color: NEGRO }} numberOfLines={2}>
            {recogida || t.sinRecogida}
          </Text>
        </View>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: GRIS,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icono nombre="locate-outline" tamano={17} color={NEGRO} />
        </View>
      </Pressable>
      <View style={{ marginTop: 8 }}>{paradas}</View>
      <View style={{ marginTop: 10 }}>
        <Info icono="checkmark" color={VERDE} partes={t.paradasSinLimite} />
        <Info icono="checkmark" color={VERDE} partes={t.teEspera(servicio)} />
        {servicio === 'moto' ? <Info icono="casco" partes={t.casco} /> : null}
      </View>
    </View>
  );
}

/** «Agregar paradas · Opcional» del diseño: la caja punteada que abre la primera parada. */
export function AgregarParadas({ idioma, alTocar }: { idioma: Idioma; alTocar: () => void }) {
  const t = textosPorHoras(idioma);
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      testID="por-horas-parada-agregar"
      style={{
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: '#cbd5e1',
        borderRadius: 14,
        height: 46,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
      }}
    >
      <Icono nombre="add" tamano={18} color={AZUL} />
      <Text style={{ fontSize: 13.5, fontWeight: '600', color: AZUL, flexShrink: 1 }}>
        {t.agregarParadas}
      </Text>
      <Text style={{ marginLeft: 'auto', fontSize: 12, color: SUAVE }}>{t.opcional}</Text>
    </Pressable>
  );
}

/** Paso 3 del diseño: «Revisa tu pedido» (el título va en el encabezado de la pantalla). */
export function RevisarPorHoras({
  idioma,
  servicio,
  cotizacion,
  recogida,
  paradas,
  metodo,
  imagen,
  alCambiarPago,
}: {
  idioma: Idioma;
  servicio: string;
  cotizacion: CotizacionViaje;
  recogida: string;
  paradas: readonly string[];
  metodo: string;
  /** El dibujo del vehículo (el mismo del encabezado del servicio). */
  imagen: ImageSourcePropType;
  alCambiarPago: () => void;
}) {
  const t = textosPorHoras(idioma);
  const ph = cotizacion.porHoras;
  if (!ph) return null;
  const monto = (n: number) => formatearMonto(n, cotizacion.moneda, idioma);
  const unica = tarifaUnica(ph);
  // Las horas agrupadas por franja (las horas que cruzan las 10 pm van en su línea).
  const grupos = (['dia', 'noche'] as const)
    .map((f) => ({ f, n: ph.detalle.filter((h) => h.franja === f).length }))
    .filter((g) => g.n > 0);
  const precioHoraSiguiente = precioDeFranja(ph.precios, ph.franjaAhora).cliente;
  const linea = (izquierda: string, derecha: string, colorDerecha?: string) => (
    <View
      key={izquierda}
      style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, gap: 8 }}
    >
      <Text style={{ flex: 1, fontSize: 13.5, color: TEXTO_LINEA }}>{izquierda}</Text>
      <Text
        style={{
          fontSize: 13.5,
          color: colorDerecha ?? NEGRO,
          fontWeight: colorDerecha ? '700' : '400',
        }}
      >
        {derecha}
      </Text>
    </View>
  );
  return (
    <View testID="por-horas-revisar-pantalla">
      <View
        style={{
          borderWidth: 1,
          borderColor: BORDE,
          borderRadius: 16,
          paddingVertical: 12,
          paddingHorizontal: 14,
          marginBottom: 10,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingBottom: 10,
            borderBottomWidth: 1,
            borderBottomColor: BORDE,
            marginBottom: 8,
          }}
        >
          <Image
            source={imagen}
            style={{ width: 70, height: 46 }}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: NEGRO }}>
              {t.titulo(servicio, ph.horas)}
            </Text>
            <Text style={{ fontSize: 12.5, color: SUAVE }}>{t.subtitulo(servicio)}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 5 }}>
          <PuntoRecogida />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 11.5, color: SUAVE }}>{t.recogida}</Text>
            <Text style={{ fontSize: 13.5, color: NEGRO }}>{recogida}</Text>
          </View>
        </View>
        {paradas.map((p, i) => (
          <View
            key={`${i}-${p}`}
            style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 5 }}
          >
            <CuadroParada />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11.5, color: SUAVE }}>{t.parada(i + 1)}</Text>
              <Text style={{ fontSize: 13.5, color: NEGRO }}>{p}</Text>
            </View>
          </View>
        ))}
        <View style={{ marginTop: 6 }} testID="por-horas-desglose">
          {grupos.map((g) =>
            linea(
              t.lineaHoras(g.n, monto(precioDeFranja(ph.precios, g.f).cliente), unica ? null : g.f),
              monto(g.n * precioDeFranja(ph.precios, g.f).cliente),
            ),
          )}
          {linea(t.incluidas, t.incluidos, VERDE)}
        </View>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            borderTopWidth: 1,
            borderTopColor: BORDE,
            marginTop: 6,
            paddingTop: 9,
          }}
        >
          <Text style={{ fontSize: 17, fontWeight: '700', color: NEGRO, flex: 1 }}>{t.total}</Text>
          <Text style={{ fontSize: 17, fontWeight: '700', color: NEGRO }}>
            {monto(cotizacion.total)}
          </Text>
        </View>
      </View>
      <View testID="por-horas-reglas">
        <Info icono="time-outline" partes={t.regla1(servicio)} />
        <Info icono="add-circle-outline" partes={t.regla2(monto(precioHoraSiguiente))} />
        <Info icono="arrow-forward" partes={t.regla3(ph.horas)} />
        {servicio === 'moto' ? <Info icono="casco" partes={t.reglaCasco} /> : null}
      </View>
      <Pressable
        onPress={alCambiarPago}
        accessibilityRole="button"
        testID="por-horas-cambiar-pago"
        style={{
          borderWidth: 1,
          borderColor: BORDE,
          borderRadius: 14,
          paddingVertical: 10,
          paddingHorizontal: 14,
          marginTop: 8,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <Icono nombre="cash-outline" tamano={22} color={VERDE} />
        <Text style={{ flex: 1, fontSize: 13.5, color: NEGRO }}>{metodo}</Text>
        <Text style={{ color: AZUL, fontWeight: '700', fontSize: 13.5 }}>{t.cambiar}</Text>
      </Pressable>
    </View>
  );
}

/**
 * Los segundos pasados desde la última lectura del servidor (`vivo`), contados en la app cada
 * segundo: el reloj corre sin pedirle nada al servidor entre una lectura y la siguiente.
 */
export function useSegundosDesde(vivo: unknown): number {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const r = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(r);
  }, []);
  const [visto, setVisto] = useState(vivo);
  const [leidoEn, setLeidoEn] = useState(ahora);
  if (visto !== vivo) {
    setVisto(vivo);
    setLeidoEn(ahora);
  }
  return Math.max(0, Math.floor((ahora - leidoEn) / 1000));
}

/** El anillo del reloj del diseño: gris de fondo y azul por lo que queda. */
function AnilloReloj({ avance }: { avance: number }) {
  const r = 24;
  const largo = 2 * Math.PI * r;
  return (
    <Svg width={58} height={58} viewBox="0 0 58 58">
      <Circle cx={29} cy={29} r={r} fill="none" stroke={BORDE} strokeWidth={7} />
      {avance > 0 ? (
        <Circle
          cx={29}
          cy={29}
          r={r}
          fill="none"
          stroke={AZUL}
          strokeWidth={7}
          strokeLinecap="round"
          strokeDasharray={`${largo} ${largo}`}
          strokeDashoffset={largo * (1 - avance)}
          transform="rotate(-90 29 29)"
        />
      ) : null}
    </Svg>
  );
}

/** La cuenta del reloj (corre en la app entre una lectura del servidor y la siguiente). */
function useCuentaPorHoras(vivo: ServicioPorHorasVivo) {
  const contado =
    (vivo.reloj.restanteS > 0 ? vivo.reloj.restanteS : -vivo.reloj.pasadoS) -
    useSegundosDesde(vivo);
  // Sin subir (ni los minutos de espera cumplidos) el reloj no corre: se ven las horas enteras.
  const arranco = vivo.reloj.inicio != null;
  const restante = arranco ? contado : vivo.horasTotales * 3600;
  const fin = vivo.reloj.fin ? new Date(vivo.reloj.fin) : null;
  // «terminas 11:05 am», en los dos idiomas (como el diseño aprobado).
  const horaFin = fin
    ? `${fin.getHours() % 12 || 12}:${String(fin.getMinutes()).padStart(2, '0')} ${fin.getHours() < 12 ? 'am' : 'pm'}`
    : '';
  const pasado = Math.max(0, -restante);
  return {
    arranco,
    restante,
    horaFin,
    pasado,
    avance: Math.max(0, Math.min(1, restante / (vivo.horasTotales * 3600))),
    cortesia: pasado > 0 && pasado <= vivo.cortesiaMin * 60,
    porTerminar: restante > 0 && restante <= vivo.avisoMin * 60,
  };
}

/** Los avisos del reloj: por terminar, cortesía y el tiempo extra que corre. */
function AvisosReloj({
  idioma,
  vivo,
  cuenta,
}: {
  idioma: Idioma;
  vivo: ServicioPorHorasVivo;
  cuenta: ReturnType<typeof useCuentaPorHoras>;
}) {
  const t = textosPorHoras(idioma);
  return (
    <>
      {cuenta.porTerminar ? (
        <Text style={{ color: NEGRO, fontWeight: '700', marginBottom: 10 }}>{t.porTerminar}</Text>
      ) : null}
      {cuenta.cortesia ? (
        <Text style={{ color: NEGRO, fontWeight: '700', marginBottom: 10 }}>{t.cortesia}</Text>
      ) : null}
      {vivo.extra.minutos > 0 ? (
        <Text
          style={{ color: C.primario, fontWeight: '700', marginBottom: 10 }}
          testID="por-horas-extra"
        >
          {t.extraCorriendo(
            vivo.extra.minutos,
            formatearMonto(vivo.extra.cliente, vivo.moneda, idioma),
          )}
        </Text>
      ) : null}
    </>
  );
}

/** La tarjeta del reloj del diseño (anillo, cuenta regresiva y «Te quedan · terminas…»). */
function TarjetaReloj({
  idioma,
  cuenta,
}: {
  idioma: Idioma;
  cuenta: ReturnType<typeof useCuentaPorHoras>;
}) {
  const t = textosPorHoras(idioma);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        borderWidth: 1,
        borderColor: BORDE,
        borderRadius: 16,
        paddingVertical: 12,
        paddingHorizontal: 14,
        marginBottom: 10,
      }}
    >
      <AnilloReloj avance={cuenta.avance} />
      <View style={{ flex: 1 }}>
        <Text
          testID="por-horas-reloj"
          style={{
            fontSize: 30,
            lineHeight: 32,
            letterSpacing: 0.5,
            fontWeight: '700',
            color: cuenta.restante < 0 ? C.primario : NEGRO,
          }}
        >
          {relojTexto(cuenta.restante < 0 ? cuenta.pasado : cuenta.restante)}
        </Text>
        <Text style={{ fontSize: 12, color: SUAVE, marginTop: 4 }}>
          {cuenta.arranco ? t.teQuedan(cuenta.horaFin) : t.empiezaAlSubir}
        </Text>
      </View>
    </View>
  );
}

/** Pide la hora y dice cómo salió (la hora queda en el viaje; el conductor ya lo ve). */
function useAgregarHora(
  idioma: Idioma,
  vivo: ServicioPorHorasVivo,
  totalActual: number,
  agregar: (totalVisto: number) => Promise<void>,
) {
  const t = textosPorHoras(idioma);
  const [trabajando, setTrabajando] = useState(false);
  const [aviso, setAviso] = useState('');
  return {
    trabajando,
    aviso,
    agregada: aviso === t.agregada,
    pedir: () => {
      if (!vivo.agregarHora) return;
      setTrabajando(true);
      setAviso('');
      agregar(totalActual + vivo.agregarHora.cliente)
        .then(() => setAviso(t.agregada))
        .catch((e: unknown) => setAviso(e instanceof Error ? e.message : String(e)))
        .finally(() => setTrabajando(false));
    },
  };
}

/**
 * Antes de subir (el conductor viene o llegó): el reloj con las horas enteras y «Agregar 1 hora».
 * Durante el servicio va la pantalla completa del diseño (`ServicioPorHorasEnCurso`).
 */
export function RelojPorHoras({
  idioma,
  servicio,
  vivo,
  totalActual,
  agregar,
  pagoMovil = false,
}: {
  idioma: Idioma;
  servicio: string;
  vivo: ServicioPorHorasVivo;
  /** El total del viaje ahora (el botón manda el total nuevo que la persona vio). */
  totalActual: number;
  agregar: (totalVisto: number) => Promise<void>;
  /** El viaje se paga con pago móvil (si no, la hora agregada va en efectivo). */
  pagoMovil?: boolean;
}) {
  const t = textosPorHoras(idioma);
  const cuenta = useCuentaPorHoras(vivo);
  const hora = useAgregarHora(idioma, vivo, totalActual, agregar);
  return (
    <View testID="por-horas-en-curso">
      <View
        style={{
          backgroundColor: VERDE_FONDO,
          borderRadius: 12,
          paddingVertical: 9,
          paddingHorizontal: 12,
          flexDirection: 'row',
          gap: 8,
          alignItems: 'center',
          marginBottom: 10,
        }}
      >
        <Icono nombre="checkmark" tamano={18} color={VERDE} />
        <Text style={{ color: VERDE, fontWeight: '600', fontSize: 13.5, flex: 1 }}>
          {t.enCurso(servicio)}
        </Text>
      </View>
      <TarjetaReloj idioma={idioma} cuenta={cuenta} />
      <AvisosReloj idioma={idioma} vivo={vivo} cuenta={cuenta} />
      {hora.aviso ? (
        <Text
          style={{ color: hora.agregada ? VERDE : C.primario, marginBottom: 10 }}
          accessibilityLiveRegion="polite"
        >
          {hora.aviso}
        </Text>
      ) : null}
      {vivo.agregarHora ? (
        <View style={{ gap: 8 }}>
          <BotonGrande
            texto={`${t.agregarHora} · ${formatearMonto(vivo.agregarHora.cliente, vivo.moneda, idioma)}`}
            cargando={hora.trabajando}
            testID="por-horas-agregar"
            alTocar={hora.pedir}
          />
          <Text style={{ fontSize: 12, color: SUAVE, textAlign: 'center' }}>
            {t.pagaEnMano(pagoMovil)}
          </Text>
        </View>
      ) : (
        <Text style={{ color: COLOR.textoSuave }}>{t.maximo(vivo.horasMax)}</Text>
      )}
    </View>
  );
}

/** Un botón de la fila «Llamar · Mensaje · Compartir» del diseño. */
function Accion({
  icono,
  texto,
  alTocar,
  testID,
}: {
  icono: NombreIcono;
  texto: string;
  alTocar: () => void;
  testID: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      testID={testID}
      style={{
        flex: 1,
        height: 52,
        borderWidth: 1,
        borderColor: BORDE,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
      }}
    >
      <Icono nombre={icono} tamano={18} color={NEGRO} />
      <Text style={{ fontSize: 12, fontWeight: '600', color: NEGRO }}>{texto}</Text>
    </Pressable>
  );
}

/**
 * Paso 4 del diseño, la pantalla completa del servicio en curso: el mapa arriba con el botón de
 * volver, la hoja con el aviso verde, el reloj, el conductor y su placa, «Llamar · Mensaje ·
 * Compartir», la próxima parada con «+ Parada», el centro de seguridad, y abajo, fijo, «Agregar 1
 * hora» con su precio.
 */
export function ServicioPorHorasEnCurso({
  idioma,
  servicio,
  vivo,
  totalActual,
  agregar,
  mapa,
  alVolver,
  conductor,
  proximaParada,
  llamar,
  mensaje,
  compartir,
  agregarParada,
  seguridad,
  debajo,
}: {
  idioma: Idioma;
  servicio: string;
  vivo: ServicioPorHorasVivo;
  totalActual: number;
  agregar: (totalVisto: number) => Promise<void>;
  /** El mapa del viaje, de borde a borde, con el alto que se le pide. */
  mapa: (alto: number) => ReactNode;
  alVolver: () => void;
  conductor: { nombre: string; detalle: string; placa: string | null } | null;
  proximaParada: string | null;
  llamar: (() => void) | null;
  mensaje: () => void;
  compartir: () => void;
  agregarParada: (() => void) | null;
  seguridad: () => void;
  /** Lo que el viaje necesita mostrar debajo (el chat abierto, el editor de paradas, avisos). */
  debajo?: ReactNode;
}) {
  const t = textosPorHoras(idioma);
  const cuenta = useCuentaPorHoras(vivo);
  const hora = useAgregarHora(idioma, vivo, totalActual, agregar);
  const iniciales = (conductor?.nombre ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x.charAt(0).toLocaleUpperCase())
    .join('');
  const arriba = useSafeAreaInsets().top;
  return (
    <View style={{ flex: 1, backgroundColor: '#FFFFFF' }} testID="por-horas-servicio">
      <ScrollViewPorHoras>
        <View style={{ height: 300 + arriba, backgroundColor: '#e8eaee', overflow: 'hidden' }}>
          {/* Sus esquinas redondas quedan fuera (arriba) o debajo de la hoja (abajo). */}
          <View style={{ marginTop: -16 }}>{mapa(300 + arriba + 16)}</View>
          <Pressable
            onPress={alVolver}
            accessibilityRole="button"
            accessibilityLabel={t.volver}
            testID="por-horas-volver"
            style={{
              position: 'absolute',
              left: 14,
              top: arriba + 8,
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: '#000000',
              shadowOpacity: 0.15,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 2 },
              elevation: 3,
            }}
          >
            <Icono nombre="chevron-back" tamano={22} color={NEGRO} />
          </Pressable>
        </View>
        <View
          style={{
            marginTop: -24,
            backgroundColor: '#FFFFFF',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingTop: 10,
            paddingHorizontal: 16,
            paddingBottom: 16,
          }}
        >
          <View
            style={{
              width: 40,
              height: 5,
              borderRadius: 3,
              backgroundColor: '#d1d5db',
              alignSelf: 'center',
              marginBottom: 10,
            }}
          />
          <View
            style={{
              backgroundColor: VERDE_FONDO,
              borderRadius: 12,
              paddingVertical: 9,
              paddingHorizontal: 12,
              flexDirection: 'row',
              gap: 8,
              alignItems: 'center',
              marginBottom: 10,
            }}
          >
            <Icono nombre="checkmark" tamano={18} color={VERDE} />
            <Text style={{ color: VERDE, fontWeight: '600', fontSize: 13.5, flex: 1 }}>
              {t.enCurso(servicio)}
            </Text>
          </View>
          <TarjetaReloj idioma={idioma} cuenta={cuenta} />
          <AvisosReloj idioma={idioma} vivo={vivo} cuenta={cuenta} />
          {conductor ? (
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 }}
              testID="por-horas-conductor"
            >
              <View
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 23,
                  backgroundColor: GRIS,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: TEXTO_LINEA }}>
                  {iniciales}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14.5, fontWeight: '600', color: NEGRO }}>
                  {conductor.nombre}
                </Text>
                <Text style={{ fontSize: 12, color: SUAVE }}>{conductor.detalle}</Text>
              </View>
              {conductor.placa ? (
                <View
                  style={{
                    borderWidth: 1.5,
                    borderColor: NEGRO,
                    borderRadius: 7,
                    paddingVertical: 3,
                    paddingHorizontal: 8,
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', letterSpacing: 1, color: NEGRO }}>
                    {conductor.placa}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
            {llamar ? (
              <Accion
                icono="call-outline"
                texto={t.llamar}
                alTocar={llamar}
                testID="por-horas-llamar"
              />
            ) : null}
            <Accion
              icono="chatbox-outline"
              texto={t.mensaje}
              alTocar={mensaje}
              testID="por-horas-mensaje"
            />
            <Accion
              icono="share-social-outline"
              texto={t.compartir}
              alTocar={compartir}
              testID="por-horas-compartir"
            />
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              borderWidth: 1,
              borderColor: BORDE,
              borderRadius: 14,
              paddingVertical: 9,
              paddingHorizontal: 14,
            }}
          >
            <CuadroParada />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11.5, color: SUAVE }}>{t.proximaParada}</Text>
              <Text style={{ fontSize: 13, color: NEGRO }} numberOfLines={1}>
                {proximaParada ?? t.sinParadas}
              </Text>
            </View>
            {agregarParada ? (
              <Pressable
                onPress={agregarParada}
                accessibilityRole="button"
                testID="por-horas-mas-parada"
                hitSlop={10}
              >
                <Text style={{ color: AZUL, fontWeight: '700', fontSize: 12.5 }}>
                  {t.masParada}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={seguridad}
            accessibilityRole="button"
            testID="por-horas-seguridad"
            style={{
              height: 46,
              marginTop: 10,
              borderRadius: 14,
              borderWidth: 1.5,
              borderColor: NEGRO,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <Icono nombre="shield-outline" tamano={18} color={NEGRO} />
            <Text style={{ fontSize: 15, fontWeight: '700', color: NEGRO, flexShrink: 1 }}>
              {t.centroSeguridad}
            </Text>
          </Pressable>
          {hora.aviso ? (
            <Text
              style={{ color: hora.agregada ? VERDE : C.primario, marginTop: 10 }}
              accessibilityLiveRegion="polite"
            >
              {hora.aviso}
            </Text>
          ) : null}
          {debajo}
        </View>
      </ScrollViewPorHoras>
      {vivo.agregarHora ? (
        <PiePorHoras
          texto={t.agregarHora}
          precio={formatearMonto(vivo.agregarHora.cliente, vivo.moneda, idioma)}
          cargando={hora.trabajando}
          alTocar={hora.pedir}
          borde={false}
          testID="por-horas-agregar"
        />
      ) : (
        <Text style={{ color: COLOR.textoSuave, textAlign: 'center', padding: 16 }}>
          {t.maximo(vivo.horasMax)}
        </Text>
      )}
    </View>
  );
}

/** El desplazamiento de la pantalla del servicio (el teclado del chat no tapa lo escrito). */
function ScrollViewPorHoras({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      style={{ flex: 1 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
    >
      {children}
    </ScrollView>
  );
}

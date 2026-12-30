import { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  type CotizacionViaje,
  type Idioma,
  type MetodoPagoViaje,
  enManoCon,
  esPagoACelular,
  formatearMonto,
  nombreFormaPago,
  pagaEnMano,
  textoLocal,
} from '@tumbite/compartido';
import {
  C,
  COLOR,
  ConfirmarCelularAhora,
  Icono,
  MontoEnMano,
  type NombreIcono,
  Text,
  useSesion,
  useSoporte,
} from '@tumbite/movil';
import { IMG_COMIDA } from '../comida/recursos';
import { SOLO_VIAJES } from '../variante';
import { BotonGrande } from './BotonGrande';
import {
  decisionDePago,
  estadoSaldo,
  lineaOrigenSaldo,
  lineaRegaloPorVencer,
  metodoDisponible,
  planDividir,
  razonNoDisponible,
} from './decisionPago';
import { pila, textosParaOtro } from './paraOtro';

/**
 * C-METODO-PAGO-PANTALLA (25 nov 2026, Venezuela; sirve a todos los países con los métodos de su
 * perfil). La pantalla «Método de pago», entre la cotización y la solicitud, como la hoja de pago de
 * las apps grandes de viajes de la región: arriba «Monto a pagar» grande (dólares y bolívares con la
 * tasa del BCV y su fecha, la misma pieza `MontoEnMano`), la tarjeta del Saldo Divoox con el isotipo
 * (lo disponible, un interruptor y el desglose en vivo), las formas de pago del país como opciones de
 * radio (lo que cubre el resto) y abajo el botón rojo «Solicitar …». Un método que no se puede usar
 * en este viaje sale apagado con su razón en palabras claras, nunca una ventana de error.
 *
 * C-PAGO-CLARO (6 dic 2026, emergencia de Richard): el saldo nunca va gris («Tienes 0,00 US$», «Te
 * faltan …» y «Recargar saldo»), el regalo que espera al celular se ofrece aquí, y arriba «¿Cómo
 * pagar?» abre una hoja corta con las formas de pago y cómo recargar.
 *
 * No guarda nada: lo elegido vive en el borrador de Pedir viaje (no se pierde al cerrar) y la cuenta
 * de dinero la hace el servidor con la misma regla (`cuentaConSaldo`).
 */
export const TEXTOS_METODO_PAGO = {
  es: {
    titulo: 'Método de pago',
    volver: 'Volver',
    montoAPagar: 'Monto a pagar',
    incluyeNocturna: (pct: string) => `Incluye la tarifa nocturna (+${pct} %)`,
    saldo: 'Saldo Divoox',
    disponible: (m: string) => `Disponible: ${m}`,
    usarSaldo: 'Usar mi Saldo Divoox',
    tienes: (m: string) => `Tienes ${m}`,
    faltan: (m: string) => `Te faltan ${m} para pagar este viaje con tu saldo.`,
    recargar: SOLO_VIAJES ? '' : 'Recargar saldo',
    mensajeRecarga: (m: string) =>
      SOLO_VIAJES ? '' : `Hola, quiero recargar mi Saldo Divoox. Me faltan ${m} para mi viaje.`,
    bienvenida: (m: string) =>
      `Confirma tu celular y recibe tu ${SOLO_VIAJES ? 'crédito' : 'regalo'} de bienvenida de ${m}.`,
    confirmarCelular: 'Confirmar mi celular',
    comoPagar: '¿Cómo pagar?',
    comoPagarTitulo: '¿Cómo pagar tu viaje?',
    comoSaldo:
      'Saldo Divoox: se descuenta solo al pedir el viaje. Si no te alcanza, pagas el resto con otra forma.',
    comoRecargar: SOLO_VIAJES
      ? ''
      : 'Para recargar tu saldo, toca «Recargar saldo»: te escribimos por WhatsApp, te decimos a dónde enviar el pago y lo sumamos a tu saldo.',
    entendido: 'Entendido',
    saldoSoloAhora: 'El saldo se usa en los viajes de ahora, no en las reservas.',
    usas: (m: string) => `Usas ${m} de tu saldo`,
    tePaga: 'Pagas todo con tu saldo. No pagas nada en mano.',
    quedaPorPagar: 'Te queda por pagar',
    teQueda: (m: string) => `Te quedará ${m} de saldo.`,
    comoPagas: 'Cómo pagas',
    comoPagasResto: 'Cómo pagas el resto',
    ayudas: {
      efectivo: 'Le pagas al conductor al terminar.',
      pago_movil: 'Le pagas al conductor por Pago Móvil; ves sus datos cuando acepta.',
      tarjeta: 'Se autoriza al pedir y se cobra al terminar.',
      celular: (n: string) => `Le pagas al conductor por ${n}; ves sus datos cuando acepta.`,
    },
    pasamosAEfectivo: 'Pago Móvil no está disponible para este viaje: elegimos Efectivo.',
    faltaElegir: 'Elige cómo pagas el resto para seguir.',
    nombres: { efectivo: 'Efectivo', pago_movil: 'Pago Móvil', tarjeta: 'Tarjeta' },
    // C-PAGO-DIVIDIDO
    dividido: 'Pago Móvil + Efectivo',
    ayudaDividido: 'Una parte por Pago Móvil y el resto en efectivo.',
    cuantoPagoMovil: '¿Cuánto mandas por Pago Móvil?',
    menos: 'Un dólar menos por Pago Móvil',
    mas: 'Un dólar más por Pago Móvil',
    porPagoMovil: 'Por Pago Móvil',
    enEfectivo: 'En efectivo',
  },
  en: {
    titulo: 'Payment method',
    volver: 'Back',
    montoAPagar: 'Amount to pay',
    incluyeNocturna: (pct: string) => `Includes the night fare (+${pct}%)`,
    saldo: 'Divoox Balance',
    disponible: (m: string) => `Available: ${m}`,
    usarSaldo: 'Use my Divoox Balance',
    tienes: (m: string) => `You have ${m}`,
    faltan: (m: string) => `You need ${m} more to pay this ride with your balance.`,
    recargar: SOLO_VIAJES ? '' : 'Add balance',
    mensajeRecarga: (m: string) =>
      SOLO_VIAJES ? '' : `Hi, I’d like to add to my Divoox Balance. I need ${m} more for my ride.`,
    bienvenida: (m: string) =>
      `Confirm your phone number and get your ${m} welcome ${SOLO_VIAJES ? 'credit' : 'gift'}.`,
    confirmarCelular: 'Confirm my phone',
    comoPagar: 'How to pay?',
    comoPagarTitulo: 'How to pay for your ride',
    comoSaldo:
      'Divoox Balance: taken off automatically when you request the ride. If it’s not enough, you pay the rest another way.',
    comoRecargar: SOLO_VIAJES
      ? ''
      : 'To add balance, tap «Add balance»: we’ll chat on WhatsApp, tell you where to send the payment, and add it to your balance.',
    entendido: 'Got it',
    saldoSoloAhora: 'Your balance works on rides now, not on scheduled rides.',
    usas: (m: string) => `You use ${m} of your balance`,
    tePaga: 'You pay it all with your balance. Nothing to pay in person.',
    quedaPorPagar: 'Left to pay',
    teQueda: (m: string) => `You’ll have ${m} of balance left.`,
    comoPagas: 'How you pay',
    comoPagasResto: 'How you pay the rest',
    ayudas: {
      efectivo: 'You pay the driver when the ride ends.',
      pago_movil: 'You pay the driver by Pago Móvil; you’ll see their details when they accept.',
      tarjeta: 'Authorized when you request and charged when the ride ends.',
      celular: (n: string) =>
        `You pay the driver with ${n}; you’ll see their details when they accept.`,
    },
    pasamosAEfectivo: 'Pago Móvil isn’t available for this trip: we picked Cash.',
    faltaElegir: 'Choose how you’ll pay the rest to continue.',
    nombres: { efectivo: 'Cash', pago_movil: 'Pago Móvil', tarjeta: 'Card' },
    // C-PAGO-DIVIDIDO
    dividido: 'Pago Móvil + Cash',
    ayudaDividido: 'Part by Pago Móvil and the rest in cash.',
    cuantoPagoMovil: 'How much will you send by Pago Móvil?',
    menos: 'One dollar less by Pago Móvil',
    mas: 'One dollar more by Pago Móvil',
    porPagoMovil: 'By Pago Móvil',
    enEfectivo: 'In cash',
  },
} as const;

const ICONOS: Partial<Record<MetodoPagoViaje, NombreIcono>> = {
  efectivo: 'cash-outline',
  pago_movil: 'phone-portrait-outline',
  tarjeta: 'card-outline',
  yape: 'phone-portrait-outline',
  plin: 'phone-portrait-outline',
};

export function MetodoPago({
  cotizacion,
  idioma,
  metodo,
  cambiarMetodo,
  usarSaldo,
  cambiarUsarSaldo,
  reserva,
  textoBoton,
  trabajando,
  error,
  alSolicitar,
  volver,
  paraOtro = null,
  actualizar,
}: {
  cotizacion: CotizacionViaje;
  idioma: Idioma;
  metodo: string;
  cambiarMetodo: (m: MetodoPagoViaje) => void;
  usarSaldo: boolean;
  cambiarUsarSaldo: (v: boolean) => void;
  /** Viaje reservado para después: el saldo no se usa (el servidor también lo frena). */
  reserva: boolean;
  textoBoton: string;
  trabajando: boolean;
  /** El error del servidor al pedir, en palabras (la pantalla sigue con todo lo elegido). */
  error: string;
  alSolicitar: (cuerpo: {
    metodoPago: string;
    usarSaldo?: boolean;
    pagoMovilParte?: number;
    conQuienPide?: boolean;
  }) => void;
  volver: () => void;
  /** C-VIAJE-TERCERO: el viaje es para otra persona (paga quien pide; la persona no paga nada). */
  paraOtro?: { nombre: string } | null;
  /** C-PAGO-CLARO: vuelve a cotizar (el saldo cambió: confirmó su celular y le llegó el regalo). */
  actualizar?: () => void;
}) {
  const t = idioma === 'en' ? TEXTOS_METODO_PAGO.en : TEXTOS_METODO_PAGO.es;
  const i = idioma === 'en' ? 'en' : 'es';
  const moneda = cotizacion.moneda;
  const dinero = (c: number) => formatearMonto(c, moneda, idioma);
  const metodos = cotizacion.metodosPago ?? ['efectivo', 'tarjeta'];
  const saldo = cotizacion.saldoDivoox ?? null;
  // C-PAGO-MOVIL-DISPONIBLE: si lo elegido (de antes) no se puede usar en este viaje, va Efectivo con
  // una línea discreta. Nunca una ventana de error. Lo elegido sigue guardado para el próximo viaje.
  const paso =
    !metodoDisponible(cotizacion, metodo) &&
    metodos.some((m) => m === 'efectivo' && metodoDisponible(cotizacion, m));
  const metodoVigente = paso ? 'efectivo' : metodo;
  const d = decisionDePago(cotizacion, { metodo: metodoVigente, usarSaldo, reserva });
  // C-PAGO-DIVIDIDO: «Pago Móvil + Efectivo» es Pago Móvil con una parte; lo demás va en efectivo.
  const [dividir, setDividir] = useState(false);
  const [parteElegida, setParteElegida] = useState<number | null>(null);
  // C-VIAJE-TERCERO: para otra persona no se divide el pago (un solo cobro, confirmado antes de subir).
  const plan = d.cubreTodo || paraOtro ? null : planDividir(cotizacion, d.resto, parteElegida);
  const divide = dividir && metodoVigente === 'pago_movil' && plan != null;
  const cuerpoBase = divide && plan ? { ...d.cuerpo, pagoMovilParte: plan.parte } : d.cuerpo;
  // C-VIAJE-TERCERO: en efectivo, quien pide confirma que estará con la persona al recogerla (el
  // servidor lo exige y revisa que esté en el punto). Si no, elige saldo, pago móvil o tarjeta.
  const tpo = textosParaOtro(idioma);
  const quien = paraOtro ? pila(paraOtro.nombre) : '';
  const [conQuienPide, setConQuienPide] = useState(false);
  const enEfectivo = Boolean(paraOtro) && !d.cubreTodo && metodoVigente === 'efectivo';
  const faltaCasilla = enEfectivo && !conQuienPide;
  const cuerpo = enEfectivo && conQuienPide ? { ...cuerpoBase, conQuienPide: true } : cuerpoBase;
  // Arriba, lo que cuesta el viaje (después del regalo de código): en dólares y en bolívares.
  const arriba = cotizacion.enMano ?? null;
  const resto = enManoCon(arriba, d.resto);
  const bsDe = (c: number) => {
    const m = enManoCon(arriba, c);
    return m?.local ? textoLocal(m.local, i) : '';
  };
  // C-PAGO-CLARO: lo que dice la tarjeta del saldo, la hoja «¿Cómo pagar?» y confirmar el celular.
  const es = estadoSaldo(cotizacion, d.despuesDelRegalo, reserva);
  const [vista, setVista] = useState<'pago' | 'como' | 'celular'>('pago');
  const { api } = useSesion();
  const soporte = useSoporte(api);
  const recargar = () =>
    void soporte.abrirWhatsapp(t.mensajeRecarga(dinero(Math.max(es.faltan, 0))));
  const alConfirmarCelular = useCallback(
    (ok: boolean) => {
      setVista('pago');
      if (ok) actualizar?.();
    },
    [actualizar],
  );
  if (vista === 'celular')
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} testID="pago-confirmar-celular">
        <ConfirmarCelularAhora alTerminar={alConfirmarCelular} />
      </SafeAreaView>
    );
  const nombreDe = (m: string) =>
    new Map<string, string>(Object.entries(t.nombres)).get(m) ?? nombreFormaPago(m, idioma);
  const ayudaDe = (m: string) =>
    m === 'efectivo'
      ? t.ayudas.efectivo
      : m === 'pago_movil'
        ? t.ayudas.pago_movil
        : m === 'tarjeta'
          ? t.ayudas.tarjeta
          : esPagoACelular(m)
            ? t.ayudas.celular(nombreDe(m))
            : '';
  if (vista === 'como')
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} testID="pago-como-pagar">
        <ScrollView
          contentContainerStyle={{
            padding: 20,
            gap: 14,
            maxWidth: 640,
            width: '100%',
            alignSelf: 'center',
          }}
        >
          <Text
            accessibilityRole="header"
            style={{ fontSize: 22, fontWeight: '700', color: C.secundario }}
          >
            {t.comoPagarTitulo}
          </Text>
          {saldo ? <Text style={{ color: C.secundario }}>{t.comoSaldo}</Text> : null}
          {metodos.map((m) => (
            <Text key={m} style={{ color: C.secundario }}>
              <Text style={{ fontWeight: '700' }}>{nombreDe(m)}: </Text>
              {ayudaDe(m)}
            </Text>
          ))}
          {!SOLO_VIAJES && saldo ? (
            <Text style={{ color: C.secundario }}>{t.comoRecargar}</Text>
          ) : null}
          <BotonGrande
            texto={t.entendido}
            alTocar={() => setVista('pago')}
            testID="pago-como-entendido"
          />
        </ScrollView>
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} testID="metodo-pago">
      <View
        style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 52 }}
      >
        <Pressable
          onPress={volver}
          accessibilityRole="button"
          accessibilityLabel={t.volver}
          hitSlop={10}
          testID="pago-volver"
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icono nombre="chevron-back" tamano={24} color={C.secundario} />
        </Pressable>
        <Text
          accessibilityRole="header"
          style={{ flex: 1, textAlign: 'center', fontSize: 20, fontWeight: '700', marginRight: 44 }}
        >
          {paraOtro ? tpo.pagarViajeDe(quien) : t.titulo}
        </Text>
      </View>
      <Pressable
        onPress={() => setVista('como')}
        accessibilityRole="button"
        testID="pago-como-pagar-abrir"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          paddingBottom: 6,
        }}
      >
        <Icono nombre="help-circle-outline" tamano={18} color={C.primario} />
        <Text style={{ color: C.primario, fontWeight: '700', flexShrink: 1 }}>{t.comoPagar}</Text>
      </Pressable>
      <ScrollView
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 24,
          gap: 16,
          width: '100%',
          maxWidth: 640,
          alignSelf: 'center',
        }}
      >
        {/* «Monto a pagar»: la cifra grande y, debajo, los bolívares con la tasa y su fecha. */}
        <View testID="pago-monto" style={{ alignItems: 'center', gap: 2, paddingVertical: 4 }}>
          <Text style={{ color: COLOR.textoSuave, fontWeight: '700' }}>{t.montoAPagar}</Text>
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            style={{ fontSize: 36, fontWeight: '700', color: C.secundario }}
          >
            {dinero(d.despuesDelRegalo)}
          </Text>
          {arriba ? (
            <MontoEnMano
              monto={enManoCon(arriba, d.despuesDelRegalo)}
              idioma={i}
              quien="pasajero"
              soloLocal
              centrado
              testID="pago-monto-bs"
            />
          ) : null}
          {/* C-VIGIA-SALDO-CIRCUITO: de noche, el monto ya trae la tarifa nocturna y se dice aquí,
              igual que en la cotización (el saldo se descuenta sobre ese total). */}
          {cotizacion.desglose?.especial ? (
            <Text testID="pago-tarifa-especial" style={{ color: COLOR.textoSuave, fontSize: 13 }}>
              {i === 'es' ? 'Tarifa especial incluida' : 'Special fare included'} (+
              {cotizacion.desglose.especial.porcentaje}%)
            </Text>
          ) : null}
          {cotizacion.recargoNoche ? (
            <Text testID="pago-tarifa-nocturna" style={{ color: COLOR.textoSuave, fontSize: 13 }}>
              {t.incluyeNocturna(
                String(cotizacion.recargoNoche.pb / 100).replace('.', i === 'es' ? ',' : '.'),
              )}
            </Text>
          ) : null}
        </View>

        {/* C-SALDO-CLIENTE: la tarjeta del Saldo Divoox (solo donde el país lo tiene encendido). */}
        {saldo ? (
          <View
            testID="pago-saldo"
            style={{
              borderWidth: d.conSaldo ? 2 : 1,
              borderColor: d.conSaldo ? C.secundario : COLOR.borde,
              borderRadius: 16,
              padding: 14,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: COLOR.superficie,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Image
                  source={IMG_COMIDA.mascota}
                  style={{ width: 38, height: 26 }}
                  resizeMode="contain"
                  accessibilityIgnoresInvertColors
                  accessibilityLabel="Divoox"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>
                  {t.saldo}
                </Text>
                <Text
                  style={{ color: COLOR.textoSuave, fontSize: 13 }}
                  testID="pago-saldo-disponible"
                >
                  {`${t.tienes(dinero(saldo.disponible))}${bsDe(saldo.disponible) ? ` · ${bsDe(saldo.disponible)}` : ''}`}
                </Text>
              </View>
              {saldo.disponible > 0 && !reserva ? (
                <Switch
                  value={d.conSaldo}
                  onValueChange={cambiarUsarSaldo}
                  accessibilityLabel={t.usarSaldo}
                  trackColor={{ true: C.exito, false: '#D6D8DC' }}
                  testID="pago-saldo-usar"
                />
              ) : null}
            </View>
            {/* C-PAGO-CLARO: si el saldo no alcanza, cuánto falta y «Recargar saldo». */}
            {es.faltan > 0 ? (
              <View style={{ gap: 8 }} testID="pago-saldo-faltan">
                <Text style={{ color: C.secundario }}>
                  {t.faltan(dinero(es.faltan))}
                  {bsDe(es.faltan) ? ` · ${bsDe(es.faltan)}` : ''}
                </Text>
                {!SOLO_VIAJES && soporte.whatsapp ? (
                  <Pressable
                    onPress={recargar}
                    accessibilityRole="button"
                    testID="pago-saldo-recargar"
                    style={{
                      alignSelf: 'flex-start',
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingVertical: 10,
                      paddingHorizontal: 14,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: C.secundario,
                    }}
                  >
                    <Icono nombre="add-circle-outline" tamano={18} color={C.secundario} />
                    <Text style={{ fontWeight: '700', color: C.secundario, flexShrink: 1 }}>
                      {t.recargar}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {/* C-PAGO-CLARO: el regalo de bienvenida que espera solo a que confirme su celular. */}
            {es.bienvenida ? (
              <View style={{ gap: 8 }} testID="pago-saldo-bienvenida">
                <Text style={{ color: C.secundario, fontWeight: '700' }}>
                  {t.bienvenida(dinero(es.bienvenida))}
                </Text>
                <Pressable
                  onPress={() => setVista('celular')}
                  accessibilityRole="button"
                  testID="pago-saldo-confirmar-celular"
                  style={{
                    alignSelf: 'flex-start',
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                    borderRadius: 12,
                    backgroundColor: C.primario,
                  }}
                >
                  <Text style={{ fontWeight: '700', color: '#FFFFFF' }}>{t.confirmarCelular}</Text>
                </Pressable>
              </View>
            ) : null}
            {/* C-SALDO-LOTES: el regalo que está por vencer y, si hay de los dos, cuánto es regalo y cuánto prepago. */}
            {lineaOrigenSaldo(saldo, idioma) ? (
              <Text style={{ color: COLOR.textoSuave, fontSize: 13 }} testID="pago-saldo-origen">
                {lineaOrigenSaldo(saldo, idioma)}
              </Text>
            ) : null}
            {lineaRegaloPorVencer(saldo, idioma) ? (
              <Text style={{ color: COLOR.textoSuave, fontSize: 13 }} testID="pago-saldo-vence">
                {lineaRegaloPorVencer(saldo, idioma)}
              </Text>
            ) : null}
            {reserva && saldo.disponible > 0 ? (
              <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>{t.saldoSoloAhora}</Text>
            ) : null}
            {d.conSaldo ? (
              <View testID="pago-saldo-desglose" style={{ gap: 2 }}>
                <Text style={{ color: C.exito, fontWeight: '700' }}>
                  {t.usas(dinero(d.saldoUsado))}
                </Text>
                {d.cubreTodo ? (
                  <Text style={{ color: C.exito }}>{t.tePaga}</Text>
                ) : (
                  <Text style={{ color: C.secundario }}>
                    {t.quedaPorPagar}: <Text style={{ fontWeight: '700' }}>{dinero(d.resto)}</Text>
                    {resto?.local ? ` · ${textoLocal(resto.local, i)}` : ''}
                  </Text>
                )}
                <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>
                  {t.teQueda(dinero(d.saldoQueQueda))}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Las formas de pago del país (lo que cubre el resto). Con todo pagado con saldo, no hace falta. */}
        {d.cubreTodo ? null : (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 18, fontWeight: '700', color: C.secundario }}>
              {d.conSaldo ? t.comoPagasResto : t.comoPagas}
            </Text>
            <View accessibilityRole="radiogroup" style={{ gap: 8 }} testID="pago-metodos">
              {metodos.map((m) => {
                const puede = metodoDisponible(cotizacion, m);
                const elegido = metodoVigente === m && puede && !(m === 'pago_movil' && divide);
                const nombre = nombreDe(m);
                // C-PAGO-CLARO: apagado, dice por qué en palabras claras (nunca «Aún no disponible»).
                const ayuda = !puede
                  ? razonNoDisponible(m, nombre, idioma)
                  : paraOtro
                    ? m === 'efectivo'
                      ? tpo.efectivoAyuda(quien)
                      : m === 'tarjeta'
                        ? tpo.tarjetaAyuda(quien)
                        : tpo.pagoMovilAyuda(quien)
                    : ayudaDe(m);
                return (
                  <Pressable
                    key={m}
                    onPress={() => {
                      if (!puede) return;
                      setDividir(false);
                      cambiarMetodo(m);
                    }}
                    disabled={!puede}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: elegido, disabled: !puede }}
                    aria-checked={elegido}
                    testID={`pago-metodo-${m}`}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      padding: 14,
                      minHeight: 64,
                      borderRadius: 16,
                      borderWidth: elegido ? 2 : 1,
                      borderColor: elegido ? C.secundario : COLOR.borde,
                      backgroundColor: puede ? '#FFFFFF' : COLOR.superficie,
                    }}
                  >
                    <Icono
                      nombre={new Map(Object.entries(ICONOS)).get(m) ?? 'wallet-outline'}
                      tamano={24}
                      color={puede ? C.secundario : COLOR.iconoApagado}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontWeight: '700',
                          fontSize: 16,
                          color: puede ? C.secundario : COLOR.textoTenue,
                        }}
                      >
                        {nombre}
                      </Text>
                      {ayuda ? (
                        <Text
                          style={{ color: COLOR.textoSuave, fontSize: 13 }}
                          testID={puede ? undefined : `pago-metodo-${m}-apagado`}
                        >
                          {ayuda}
                        </Text>
                      ) : null}
                    </View>
                    <View
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 11,
                        borderWidth: 2,
                        borderColor: elegido ? C.secundario : COLOR.bordeFuerte,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {elegido ? (
                        <View
                          style={{
                            width: 12,
                            height: 12,
                            borderRadius: 6,
                            backgroundColor: C.secundario,
                          }}
                        />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
              {plan ? (
                <Pressable
                  onPress={() => {
                    setDividir(true);
                    cambiarMetodo('pago_movil');
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: divide }}
                  aria-checked={divide}
                  testID="pago-metodo-dividido"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 14,
                    minHeight: 64,
                    borderRadius: 16,
                    borderWidth: divide ? 2 : 1,
                    borderColor: divide ? C.secundario : COLOR.borde,
                    backgroundColor: '#FFFFFF',
                  }}
                >
                  <Icono nombre="swap-horizontal-outline" tamano={24} color={C.secundario} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>
                      {t.dividido}
                    </Text>
                    <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>{t.ayudaDividido}</Text>
                  </View>
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      borderWidth: 2,
                      borderColor: divide ? C.secundario : COLOR.bordeFuerte,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {divide ? (
                      <View
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: 6,
                          backgroundColor: C.secundario,
                        }}
                      />
                    ) : null}
                  </View>
                </Pressable>
              ) : null}
            </View>
            {divide && plan ? (
              <View
                testID="pago-dividido"
                style={{
                  borderWidth: 1,
                  borderColor: COLOR.borde,
                  borderRadius: 16,
                  padding: 14,
                  gap: 12,
                }}
              >
                <Text style={{ fontWeight: '700', color: C.secundario }}>{t.cuantoPagoMovil}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Pressable
                    onPress={() => setParteElegida(Math.max(plan.rango.min, plan.parte - 100))}
                    disabled={plan.parte <= plan.rango.min}
                    accessibilityRole="button"
                    accessibilityLabel={t.menos}
                    testID="pago-dividido-menos"
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 24,
                      borderWidth: 1,
                      borderColor: COLOR.bordeFuerte,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: plan.parte <= plan.rango.min ? 0.4 : 1,
                    }}
                  >
                    <Icono nombre="remove" tamano={22} color={C.secundario} />
                  </Pressable>
                  <View style={{ flex: 1, alignItems: 'center' }}>
                    <Text
                      testID="pago-dividido-parte"
                      adjustsFontSizeToFit
                      numberOfLines={1}
                      style={{ fontSize: 26, fontWeight: '700', color: C.secundario }}
                    >
                      {dinero(plan.partes.pagoMovil)}
                    </Text>
                    {bsDe(plan.partes.pagoMovil) ? (
                      <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>
                        {bsDe(plan.partes.pagoMovil)}
                      </Text>
                    ) : null}
                  </View>
                  <Pressable
                    onPress={() => setParteElegida(Math.min(plan.rango.max, plan.parte + 100))}
                    disabled={plan.parte >= plan.rango.max}
                    accessibilityRole="button"
                    accessibilityLabel={t.mas}
                    testID="pago-dividido-mas"
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 24,
                      borderWidth: 1,
                      borderColor: COLOR.bordeFuerte,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: plan.parte >= plan.rango.max ? 0.4 : 1,
                    }}
                  >
                    <Icono nombre="add" tamano={22} color={C.secundario} />
                  </Pressable>
                </View>
                <View style={{ gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ color: COLOR.textoSuave, flexShrink: 1 }}>{t.porPagoMovil}</Text>
                    <Text style={{ fontWeight: '700' }} testID="pago-dividido-movil">
                      {dinero(plan.partes.pagoMovil)}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ color: COLOR.textoSuave, flexShrink: 1 }}>{t.enEfectivo}</Text>
                    <Text style={{ fontWeight: '700' }} testID="pago-dividido-efectivo">
                      {dinero(plan.partes.efectivo)}
                      {bsDe(plan.partes.efectivo) ? ` · ${bsDe(plan.partes.efectivo)}` : ''}
                    </Text>
                  </View>
                </View>
              </View>
            ) : null}
            {enEfectivo ? (
              <Pressable
                onPress={() => setConQuienPide((x) => !x)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: conQuienPide }}
                testID="pago-tercero-con-quien"
                style={{
                  flexDirection: 'row',
                  gap: 10,
                  alignItems: 'center',
                  padding: 14,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: conQuienPide ? C.exito : COLOR.borde,
                }}
              >
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 6,
                    borderWidth: 2,
                    borderColor: conQuienPide ? C.exito : '#6B7078',
                    backgroundColor: conQuienPide ? C.exito : '#fff',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {conQuienPide ? (
                    <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>✓</Text>
                  ) : null}
                </View>
                <Text style={{ flex: 1, color: C.secundario, fontWeight: '600' }}>
                  {tpo.casillaEfectivo(quien)}
                </Text>
              </Pressable>
            ) : null}
            {paso ? (
              <Text testID="pago-paso-efectivo" style={{ color: COLOR.textoSuave, fontSize: 13 }}>
                {t.pasamosAEfectivo}
              </Text>
            ) : null}
          </View>
        )}
        {paraOtro ? (
          <Text testID="pago-tercero-nota" style={{ color: COLOR.textoSuave, fontSize: 13 }}>
            {enEfectivo ? tpo.notaEfectivo(quien) : tpo.notaPagado(quien)}
          </Text>
        ) : null}
      </ScrollView>
      <SafeAreaView
        edges={['bottom']}
        style={{ borderTopWidth: 1, borderColor: COLOR.borde, backgroundColor: '#FFFFFF' }}
      >
        <View
          style={{
            padding: 16,
            paddingBottom: 8,
            gap: 8,
            width: '100%',
            maxWidth: 640,
            alignSelf: 'center',
          }}
        >
          {error ? (
            <Text accessibilityRole="alert" style={{ color: C.acento, fontWeight: '700' }}>
              {error}
            </Text>
          ) : d.falta ? (
            <Text testID="pago-por-que" style={{ color: COLOR.textoSuave }}>
              {t.faltaElegir}
            </Text>
          ) : faltaCasilla ? (
            <Text testID="pago-por-que" style={{ color: COLOR.textoSuave }}>
              {tpo.faltaCasilla(quien)}
            </Text>
          ) : null}
          <BotonGrande
            texto={
              d.cubreTodo || d.resto === 0
                ? textoBoton
                : `${textoBoton} · ${dinero(pagaEnMano(cotizacion.total, d.conSaldo || metodoVigente !== 'tarjeta' ? cotizacion.regalo : null, d.saldoUsado))}`
            }
            alTocar={() => alSolicitar(cuerpo)}
            apagado={d.falta || faltaCasilla}
            cargando={trabajando}
            testID="pago-solicitar"
          />
        </View>
      </SafeAreaView>
    </SafeAreaView>
  );
}

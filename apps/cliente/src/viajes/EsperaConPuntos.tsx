import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import {
  type CotizacionViaje,
  type Idioma,
  REGLA_ESPERA_PUNTOS,
  type ReglaEsperaPuntos,
  TEXTOS_ESPERA_PUNTOS,
  avanceHaciaProximoPunto,
  contadorEspera,
  enIdioma,
  equivalenteLocal,
  formatearMonto,
  puntosPorEspera,
  relojEspera,
  segundosParaProximoPunto,
  textoLocal,
  valorPuntosEspera,
} from '@tumbite/compartido';
import { Boton, COLOR, LETRA, Modal, Text } from '@tumbite/movil';

/**
 * C-ESPERA-PUNTOS (13 dic 2026, aprobado por Richard) — iPhone, Android y web, iguales. Premia la espera
 * para que el pasajero no cancele a los pocos segundos:
 *
 * - `RelojDeEspera`: el reloj de la espera, cuánto falta para el próximo punto, la barra verde y la
 *   tarjeta VERDE «Cobra por esperar» (C-COBRA-POR-ESPERAR) con los puntos. Antes del minuto 3 dice que desde ahí
 *   empieza a ganar.
 * - `VentanaNoTeVayas`: al tocar «Cancelar» mientras busca, «¡Ya casi! No te vayas», con «Seguir
 *   esperando» (rojo, grande) y «Sí, cancelar el viaje».
 * - `DesgloseConPuntos`: en confirmar, Viaje (lo cobra el conductor), Servicio Divoox, «Tus puntos pagan
 *   el servicio» y Pagas, en dólares y en bolívares a la tasa del día (Venezuela); y la tarjeta verde
 *   con los puntos que le quedan.
 *
 * Los números (minutos sin puntos, puntos por minuto, tope y valor) NO son fijos: son la regla de la
 * promoción de la ciudad con que nació el viaje (C-ESPERA-PUNTOS-PROMO), que manda el servidor.
 */

const VERDE = COLOR.exito;
const GRIS = '#666B73';

/**
 * Los segundos de espera, contados por el servidor y avanzados aquí cada segundo (el servidor los
 * vuelve a decir en cada consulta: el reloj del teléfono no manda).
 */
export function useSegundosEspera(segundosServidor: number): number {
  const [extra, setExtra] = useState(0);
  const [visto, setVisto] = useState(segundosServidor);
  // Llegó una cuenta nueva del servidor: se parte de ella.
  if (segundosServidor !== visto) {
    setVisto(segundosServidor);
    setExtra(0);
  }
  useEffect(() => {
    const inicio = Date.now();
    const t = setInterval(() => setExtra(Math.floor((Date.now() - inicio) / 1000)), 1000);
    return () => clearInterval(t);
  }, [segundosServidor]);
  return segundosServidor + extra;
}

/** La insignia redonda de la tarjeta verde: lo que lleva ganado este viaje («+4¢ · ESTE VIAJE»). */
function Insignia({ centavos, idioma }: { centavos: number; idioma: Idioma }) {
  const t = enIdioma(TEXTOS_ESPERA_PUNTOS, idioma);
  return (
    <View
      style={{
        width: 68,
        height: 68,
        borderRadius: 34,
        backgroundColor: COLOR.blanco,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        testID="espera-puntos-numero"
        style={{ color: VERDE, fontFamily: 'Poppins_700Bold', fontSize: 22, lineHeight: 26 }}
      >
        +{centavos}¢
      </Text>
      <Text style={{ color: VERDE, fontFamily: 'Poppins_700Bold', fontSize: 8.5, lineHeight: 11 }}>
        {t.esteViaje}
      </Text>
    </View>
  );
}

export type PresupuestoEspera = 'normal' | 'poco' | 'agotada';

/**
 * C-COBRA-POR-ESPERAR (decisión final de Richard, 14 dic 2026): con el conductor en camino, el reloj
 * de la espera, cuánto falta para el próximo minuto pagado, la tarjeta VERDE «Cobra por esperar»
 * («Tu conductor lleva 12 minutos. Desde el minuto 11 cobras 2 centavos por minuto») y el contador de
 * lo acumulado entre viajes hacia cada dólar. Si el presupuesto del mes de la ciudad se acabó
 * (C-COBRA-PRESUPUESTO), en su lugar lo dice; si queda poco, lo avisa antes.
 */
export function RelojDeEspera({
  segundos,
  regla = REGLA_ESPERA_PUNTOS,
  acumulado = { minutos: 0, centavos: 0 },
  presupuesto = 'normal',
  idioma,
}: {
  segundos: number;
  regla?: ReglaEsperaPuntos;
  acumulado?: { minutos: number; centavos: number };
  presupuesto?: PresupuestoEspera;
  idioma: Idioma;
}) {
  const t = enIdioma(TEXTOS_ESPERA_PUNTOS, idioma);
  if (presupuesto === 'agotada')
    return (
      <View
        testID="espera-agotada"
        accessibilityRole="summary"
        style={{
          marginTop: 14,
          borderWidth: 1,
          borderColor: '#2a2a2a',
          borderRadius: 16,
          padding: 16,
          gap: 4,
          backgroundColor: COLOR.blanco,
        }}
      >
        <Text style={{ fontFamily: 'Poppins_700Bold', fontSize: 16, color: COLOR.texto }}>
          {t.nombre}
        </Text>
        <Text style={{ color: GRIS, lineHeight: 20 }}>{t.agotada}</Text>
      </View>
    );
  const minutosPagados = puntosPorEspera(segundos, regla);
  const centavosViaje = valorPuntosEspera(minutosPagados, regla);
  const falta = segundosParaProximoPunto(segundos, regla);
  const avance = avanceHaciaProximoPunto(segundos, regla);
  const lleva = Math.floor(segundos / 60);
  const cuenta = contadorEspera(
    acumulado.minutos + minutosPagados,
    acumulado.centavos + centavosViaje,
    regla,
  );
  const dinero = (c: number) => formatearMonto(c, 'USD', idioma);
  return (
    <View testID="espera-puntos" style={{ marginTop: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        <Text
          testID="espera-reloj"
          accessibilityLabel={relojEspera(segundos)}
          style={{
            fontFamily: 'Poppins_700Bold',
            fontSize: 40,
            lineHeight: 46,
            color: COLOR.texto,
            fontVariant: ['tabular-nums'],
          }}
        >
          {relojEspera(segundos)}
        </Text>
        <Text
          testID="espera-proximo"
          style={{ flex: 1, textAlign: 'right', color: GRIS, marginBottom: 8 }}
          numberOfLines={1}
        >
          {falta == null
            ? t.tope(regla.tope)
            : minutosPagados === 0
              ? t.primeroEn(relojEspera(falta))
              : t.proximoEn(relojEspera(falta))}
        </Text>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(avance * 100) }}
        style={{ height: 8, borderRadius: 4, backgroundColor: COLOR.superficieFuerte }}
      >
        <View
          style={{
            width: `${Math.round(avance * 100)}%`,
            height: 8,
            borderRadius: 4,
            backgroundColor: VERDE,
          }}
        />
      </View>
      <View
        testID={minutosPagados > 0 ? 'espera-ganando' : 'espera-antes-de-2'}
        accessibilityRole="summary"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          backgroundColor: VERDE,
          borderRadius: 16,
          padding: 16,
        }}
      >
        <Insignia centavos={centavosViaje} idioma={idioma} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text
            testID="espera-nombre"
            accessibilityRole="header"
            style={{ color: COLOR.blanco, fontFamily: 'Poppins_700Bold', fontSize: 17 }}
          >
            {t.nombre}
          </Text>
          <Text
            testID="espera-lleva"
            style={{
              color: COLOR.blanco,
              fontFamily: 'Poppins_600SemiBold',
              fontSize: 14,
              lineHeight: 20,
            }}
          >
            {t.lleva(lleva)} {t.cobrasDesde(regla)}
          </Text>
          {minutosPagados > 0 ? (
            <Text style={{ color: COLOR.blanco, fontSize: 12.5, lineHeight: 17, opacity: 0.95 }}>
              {t.ganando(minutosPagados, dinero(centavosViaje))}
            </Text>
          ) : null}
          {presupuesto === 'poco' ? (
            <Text
              testID="espera-poco"
              style={{ color: COLOR.blanco, fontSize: 12.5, lineHeight: 17, fontWeight: '700' }}
            >
              {t.poco}
            </Text>
          ) : null}
        </View>
      </View>
      <ContadorEspera cuenta={cuenta} idioma={idioma} />
    </View>
  );
}

/**
 * El contador de lo acumulado entre viajes: «Llevas 37 minutos = $0.74. Te faltan 13 minutos para tu
 * primer dólar», con la barra hacia $1, $2 y $3 (después, de tres en tres).
 */
export function ContadorEspera({
  cuenta,
  idioma,
}: {
  cuenta: ReturnType<typeof contadorEspera>;
  idioma: Idioma;
}) {
  const t = enIdioma(TEXTOS_ESPERA_PUNTOS, idioma);
  const dinero = (c: number) => formatearMonto(c, 'USD', idioma);
  return (
    <View
      testID="espera-contador"
      accessibilityRole="summary"
      style={{
        borderWidth: 1,
        borderColor: '#2a2a2a',
        borderRadius: 16,
        padding: 16,
        gap: 8,
        backgroundColor: COLOR.blanco,
      }}
    >
      <Text
        testID="espera-acumulado"
        style={{ fontFamily: 'Poppins_700Bold', fontSize: 17, color: COLOR.texto }}
      >
        {t.acumulado(cuenta.minutos, dinero(cuenta.centavos))}
      </Text>
      <Text testID="espera-faltan" style={{ color: GRIS, lineHeight: 20 }}>
        {t.faltanPara(cuenta.faltanMinutos, cuenta.siguienteDolar)}
      </Text>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(cuenta.avance * 100) }}
        style={{
          height: 10,
          borderRadius: 5,
          backgroundColor: COLOR.superficieFuerte,
          marginTop: 4,
        }}
      >
        <View
          style={{
            width: `${Math.round(cuenta.avance * 100)}%`,
            height: 10,
            borderRadius: 5,
            backgroundColor: VERDE,
          }}
        />
      </View>
      <View style={{ flexDirection: 'row' }}>
        {cuenta.hitos.map((d) => (
          <Text
            key={d}
            style={{
              flex: 1,
              textAlign: 'right',
              fontFamily: 'Poppins_700Bold',
              fontSize: 13,
              color: cuenta.centavos >= d * 100 ? VERDE : GRIS,
            }}
          >
            {dinero(d * 100).replace(/\.00$/, '')}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Un reloj de arena dibujado (sin emojis: regla de diseño de Divoox). */
function RelojDeArena() {
  return (
    <Svg width={44} height={44} viewBox="0 0 44 44" accessibilityElementsHidden>
      <Circle cx={22} cy={22} r={22} fill={COLOR.exitoSuave} />
      <Path
        d="M14 11h16M14 33h16M16 11c0 6 6 8 6 11s-6 5-6 11M28 11c0 6-6 8-6 11s6 5 6 11"
        stroke={VERDE}
        strokeWidth={2.2}
        strokeLinecap="round"
        fill="none"
      />
      <Path d="M18.5 30.5c1.5-2 5.5-2 7 0z" fill={VERDE} />
    </Svg>
  );
}

/**
 * «¡Ya casi! No te vayas»: lo que se ve al tocar «Cancelar» mientras busca conductor y, con puntos en
 * juego, mientras el conductor va en camino (C-COBRA-POR-ESPERAR).
 */
export function VentanaNoTeVayas({
  visible,
  segundos,
  regla = REGLA_ESPERA_PUNTOS,
  conPuntos,
  enCamino = false,
  idioma,
  cancelando,
  alSeguir,
  alCancelar,
}: {
  visible: boolean;
  segundos: number;
  regla?: ReglaEsperaPuntos;
  /** Este viaje gana puntos (si no, la ventana no habla de puntos). */
  conPuntos: boolean;
  /** El conductor ya aceptó y va en camino (si no, se está buscando). */
  enCamino?: boolean;
  idioma: Idioma;
  cancelando: boolean;
  alSeguir: () => void;
  alCancelar: () => void;
}) {
  const t = enIdioma(TEXTOS_ESPERA_PUNTOS, idioma);
  const puntos = puntosPorEspera(segundos, regla);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={alSeguir}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(16,16,16,0.55)',
          justifyContent: 'flex-end',
        }}
      >
        <View
          testID="ventana-no-te-vayas"
          accessibilityViewIsModal
          style={{
            backgroundColor: COLOR.blanco,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingHorizontal: 20,
            paddingTop: 24,
            paddingBottom: 32,
            gap: 10,
            alignItems: 'center',
            width: '100%',
            maxWidth: 560,
            alignSelf: 'center',
          }}
        >
          <RelojDeArena />
          <Text
            accessibilityRole="header"
            style={[LETRA.titulo, { fontSize: 22, lineHeight: 28, textAlign: 'center' }]}
          >
            {t.yaCasiTitulo}
          </Text>
          <Text style={{ color: GRIS, textAlign: 'center', lineHeight: 21 }}>
            {enCamino ? t.yaCasiEnCamino : t.yaCasiAvisando}
            {conPuntos ? ' ' : ''}
            {conPuntos
              ? puntos > 0
                ? t.yaCasiLlevas(
                    puntos,
                    formatearMonto(valorPuntosEspera(puntos, regla), 'USD', idioma),
                  )
                : t.yaCasiAntes(regla)
              : ''}
          </Text>
          {conPuntos && puntos > 0 ? (
            <Text style={{ color: GRIS, textAlign: 'center', lineHeight: 21 }}>
              {t.yaCasiPierdes}
            </Text>
          ) : null}
          <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 8 }}>
            <Boton testID="seguir-esperando" texto={t.seguirEsperando} alTocar={alSeguir} />
            <Boton
              testID="si-cancelar-viaje"
              tipo="borde"
              texto={t.siCancelar}
              alTocar={alCancelar}
              cargando={cancelando}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** El «Cancelar» discreto de la espera: texto gris, sin caja de botón. */
export function CancelarDiscreto({
  idioma,
  alTocar,
  texto,
}: {
  idioma: Idioma;
  alTocar: () => void;
  texto?: string;
}) {
  const t = enIdioma(TEXTOS_ESPERA_PUNTOS, idioma);
  return (
    <Pressable
      testID="cancelar-discreto"
      accessibilityRole="button"
      onPress={alTocar}
      hitSlop={12}
      style={{
        alignSelf: 'center',
        minHeight: 44,
        justifyContent: 'center',
        paddingHorizontal: 16,
      }}
    >
      <Text style={{ color: GRIS, textDecorationLine: 'underline', fontSize: 15 }}>
        {texto ?? t.cancelar}
      </Text>
    </Pressable>
  );
}

/** Una fila del desglose: etiqueta a la izquierda; dólares y, debajo, bolívares a la derecha. */
function Fila({
  etiqueta,
  monto,
  menos = false,
  verde = false,
  fuerte = false,
  moneda,
  tasa,
  idioma,
  testID,
}: {
  etiqueta: string;
  monto: number;
  menos?: boolean;
  verde?: boolean;
  fuerte?: boolean;
  moneda: string;
  tasa: CotizacionViaje['tasaLocal'];
  idioma: Idioma;
  testID?: string;
}) {
  const signo = menos ? '−' : '';
  const color = verde ? VERDE : COLOR.texto;
  const bs = tasa ? textoLocal({ ...tasa, monto: equivalenteLocal(monto, tasa.tasa) }, idioma) : '';
  return (
    <View
      testID={testID}
      style={{
        flexDirection: 'row',
        gap: 10,
        paddingVertical: 10,
        borderBottomWidth: fuerte ? 0 : 1,
        borderBottomColor: COLOR.borde,
      }}
    >
      <Text
        style={{
          flex: 1,
          color: COLOR.texto,
          fontSize: fuerte ? 20 : 15,
          fontFamily: fuerte ? 'Poppins_700Bold' : 'Montserrat_500Medium',
        }}
      >
        {etiqueta}
      </Text>
      <View style={{ alignItems: 'flex-end' }}>
        <Text
          style={{
            color,
            fontSize: fuerte ? 20 : 15,
            fontFamily: fuerte || verde ? 'Poppins_700Bold' : 'Montserrat_500Medium',
          }}
        >
          {signo}
          {formatearMonto(monto, moneda, idioma)}
        </Text>
        {bs ? (
          <Text style={{ color: verde ? VERDE : GRIS, fontSize: 12 }}>
            {signo}
            {bs}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** Las líneas del precio cuando los puntos pagan el servicio, y los puntos que le quedan. */
export function DesgloseConPuntos({
  cotizacion,
  idioma,
}: {
  cotizacion: CotizacionViaje;
  idioma: Idioma;
}) {
  const p = cotizacion.puntosEspera;
  const usados = p?.usados;
  if (!p || !usados) return null;
  const t = enIdioma(TEXTOS_ESPERA_PUNTOS, idioma);
  const moneda = cotizacion.moneda;
  const tasa = cotizacion.tasaLocal ?? null;
  const precio =
    cotizacion.desglose.precioViaje ?? cotizacion.total - (cotizacion.tarifaServicio ?? 0);
  const conBs = (m: number) =>
    tasa ? textoLocal({ ...tasa, monto: equivalenteLocal(m, tasa.tasa) }, idioma) : '';
  return (
    <View testID="desglose-con-puntos" style={{ gap: 8, marginTop: 4 }}>
      <View
        testID="puntos-tienes"
        style={{
          alignSelf: 'flex-start',
          backgroundColor: COLOR.exitoSuave,
          borderRadius: 999,
          paddingHorizontal: 12,
          paddingVertical: 6,
        }}
      >
        <Text style={{ color: VERDE, fontFamily: 'Poppins_700Bold', fontSize: 13 }}>
          {t.tienes(p.saldo, formatearMonto(p.valor ?? 0, moneda, idioma))}
        </Text>
      </View>
      <View>
        <Fila
          testID="linea-viaje"
          etiqueta={t.viajeConductor}
          monto={precio}
          moneda={moneda}
          tasa={tasa}
          idioma={idioma}
        />
        <Fila
          testID="linea-servicio"
          etiqueta={t.servicio}
          monto={usados.servicio}
          moneda={moneda}
          tasa={tasa}
          idioma={idioma}
        />
        <Fila
          testID="linea-puntos"
          etiqueta={t.puntosPagan}
          monto={usados.monto}
          menos
          verde
          moneda={moneda}
          tasa={tasa}
          idioma={idioma}
        />
        <Fila
          testID="linea-pagas"
          etiqueta={t.pagas}
          monto={cotizacion.total}
          fuerte
          moneda={moneda}
          tasa={tasa}
          idioma={idioma}
        />
      </View>
      <View
        testID="puntos-quedan"
        style={{ backgroundColor: VERDE, borderRadius: 14, padding: 14, gap: 2 }}
      >
        <Text style={{ color: COLOR.blanco, fontFamily: 'Poppins_700Bold', fontSize: 15 }}>
          {t.teQuedan(
            p.quedan,
            [formatearMonto(p.quedanMonto, moneda, idioma), conBs(p.quedanMonto)]
              .filter(Boolean)
              .join(' · '),
          )}
        </Text>
        <Text style={{ color: COLOR.blanco, fontSize: 13 }}>{t.seUsanSolos}</Text>
      </View>
    </View>
  );
}

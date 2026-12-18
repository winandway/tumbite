import { useEffect, useState } from 'react';
import { avisoViajeLargo } from './viajeLargo';
import { Image, View } from 'react-native';
import {
  type Idioma,
  type MontoEnMano as Monto,
  enIdioma,
  formatearMonto,
  textoMultiplicador,
  SERVICIO_MOTOCARRO,
} from '@tumbite/compartido';
import {
  BotonDriver,
  C,
  CuentaAtrasDriver,
  DK,
  DatosTresDriver,
  EtiquetaServicioDriver,
  HojaOferta,
  LineaInfoDriver,
  MontoEnMano,
  RechazarDriver,
  RelojOfertaDriver,
  RutaDriver,
  TOPE_LETRA_OFERTA,
  Text,
} from '@tumbite/movil';
import { TEXTOS_VIAJE } from './textos';
import { type SectorDelPunto, zonaDelPunto } from './sectorPunto';
import { type TerceroOferta, lineasOfertaTercero } from './tercero';
import { Mapa } from '../piezas/Mapa';
import { rotuloClienteFijo, textoOfertaConfianza } from './agendaFijos';
import {
  type OfertaProgramadaInfo,
  TEXTOS_PROGRAMADAS,
  cuandoProgramada,
  lugarDe,
} from './agendaProgramadas';
import { useAlarmaOferta } from '../sonidoOferta';
import { totalDeLaOferta, venceOferta } from './ofertaTiempo';
import { CuentaTarifa } from './CuentaTarifa';
import {
  DIBUJO_VEHICULO_CARGA,
  detalleCarga,
  esServicioConEnvio,
  etiquetaServicioViaje,
  textosOfertaDe,
} from './carga';

/** Lo que manda GET /datos/conductor/operaciones/ofertas (C-OFERTA-COMPLETA). */
export type OfertaViaje = {
  operacionId: string;
  gananciaCentavos: number;
  /** C-QUIEN-PAGA-VIAJES: la tarifa de servicio del pasajero y la comisión entera de Divoox. */
  tarifaServicio?: number;
  comisionDivoox?: number;
  moneda: string | null;
  expiraEn: string;
  /** C-OFERTA-TIEMPO-REAL: los segundos que le quedan, contados por el servidor. */
  segundosRestantes?: number;
  /** C-OFERTA-SEGUNDOS-PANEL: lo que dura la oferta entera (Configuración del panel). */
  segundosTotales?: number;
  origen: string;
  destino: string;
  recogidaM: number | null;
  viajeM: number | null;
  viajeS: number | null;
  metodoPago: string;
  /** C-MAPA-VIAJE-DRIVER: los puntos de recogida y destino (los manda el servidor). */
  origenPunto?: { lat: number; lng: number };
  destinoPunto?: { lat: number; lng: number };
  /**
   * C-SECTOR-EN-OFERTA: la ciudad y el sector de cada punto, sacados del punto del mapa por el
   * servidor («San Félix · El Tubo»). Un servidor viejo no los manda: la ruta se ve como antes.
   */
  origenSector?: SectorDelPunto;
  destinoSector?: SectorDelPunto;
  paradasSector?: SectorDelPunto[];
  /** C-CUPON-DIVOOX: lo que paga Divoox por el regalo del pasajero (0 sin regalo). */
  regaloDivoox?: number;
  /** C-SALDO-CLIENTE: lo que el pasajero paga con su Saldo Divoox (Divoox te lo paga). */
  saldoDivoox?: number;
  /** C-BS-EN-MANO: lo que cobra en mano, en dólares y en bolívares con la tasa fijada del viaje. */
  enMano?: Monto | null;
  /** C-PAGO-DIVIDIDO: cuánto por Pago Móvil y cuánto en efectivo (centavos). */
  partes?: { pagoMovil: number; efectivo: number } | null;
  /** C-CARRO-PRUEBAS: «moto» o «carro». */
  servicioId?: string;
  /** C-VIAJE-PROGRAMADO: si es una reserva, para cuándo (ISO). */
  programadoPara?: string | null;
  /** C-CARRO-CATEGORIAS: estandar, comfort, premium o xl. C-CARGA: el vehículo pedido (camion_350…). */
  categoria?: string;
  /** C-CARGA: cuántos ayudantes pidió el cliente (0 a 3). */
  ayudantes?: number;
  /** C-CARGA-REFRIGERADA: temperatura y mercancía de la carga en frío (null si no es en frío). */
  frio?: { rango: string; mercancia: string } | null;
  /** C-CARRO-DINAMICA: el multiplicador del viaje (10 000 = precio normal). */
  multiplicadorPb?: number;
  /** C-PRECIO-ZONA: el viaje va con el precio fijo de la zona; y si es de ida y vuelta. */
  precioZona?: boolean;
  idaVuelta?: boolean;
  /** C-VIAJE-PARADAS: las direcciones de las paradas intermedias, en orden. */
  paradas?: string[];
  /** C-CONDUCTOR-CONFIANZA: el cliente lo eligió de confianza (solo para él, por un minuto). */
  deConfianza?: boolean;
  /** C-VIAJE-DIRECTO: el pasajero que tiene al lado lo pidió con su código. */
  directo?: boolean;
  /** C-CLIENTE-FIJO-ROTULO: el primer nombre de su cliente fijo (solo en la oferta exclusiva). */
  clienteNombre?: string | null;
  /** C-VIAJES-FIJOS: sale de un viaje fijo, y el nombre del menor si lleva a uno. */
  viajeFijo?: boolean;
  menor?: string | null;
  /** C-VIAJE-TERCERO: el viaje es para otra persona (y, en efectivo, el nombre de quien paga). */
  paraOtro?: (TerceroOferta & { pide?: string | null }) | null;
  /** C-PROGRAMADA-ANTICIPADA: la oferta de una carrera programada (se muestra en grande). */
  programada?: OfertaProgramadaInfo | null;
  /** C-PROGRAMADA-ANTICIPADA: la confirmación de SU carrera programada al nacer el viaje. */
  programadaTuya?: boolean;
};

const distancia = (m: number, i: Idioma) =>
  i === 'en' ? `${((m / 1000) * 0.621371).toFixed(1)} mi` : `${(m / 1000).toFixed(1)} km`;

/**
 * La oferta de un viaje de Moto, igual que la de Comida y que la de Uber Moto: ganancia grande,
 * distancia a la recogida, distancia y minutos del viaje, cómo paga el pasajero, a dónde va, y la
 * cuenta regresiva real del servidor. Vencer o rechazar pasa el viaje al siguiente conductor.
 */
export function OfertaViajeModal({
  oferta,
  idioma,
  alAceptar,
  alRechazar,
  alVencer,
  yo = null,
}: {
  oferta: OfertaViaje;
  idioma: Idioma;
  /** C-MAPA-VIAJE-DRIVER: dónde está el conductor, para el mapa de la oferta. */
  yo?: { lat: number; lng: number } | null;
  alAceptar: () => void;
  alRechazar: () => void;
  /** C-OFERTA-VENCIDA-SE-CIERRA: en 0 s la tarjeta se cierra sola. */
  alVencer: () => void;
}) {
  const textos = enIdioma(TEXTOS_VIAJE, idioma);
  // C-OFERTA-SIN-COBRO: el regalo cubre todo el viaje (nada que cobrar en mano).
  const sinCobro = oferta.metodoPago !== 'tarjeta' && oferta.enMano?.monto === 0;
  // C-SALDO-CLIENTE: «Divoox te paga» suma el regalo y el Saldo Divoox del pasajero.
  const divooxPaga = (oferta.regaloDivoox ?? 0) + (oferta.saldoDivoox ?? 0);
  const conSaldo = (oferta.saldoDivoox ?? 0) > 0;
  // C-ENVIO-TEXTOS: la oferta de un envío dice «envío de paquete», no «viaje»; C-CARGA: la de una
  // carga dice «carga», con el vehículo pedido y los ayudantes.
  const t = textosOfertaDe(textos, oferta.servicioId);
  const esEnvio = esServicioConEnvio(oferta.servicioId);
  const carga = detalleCarga(
    {
      servicio: oferta.servicioId,
      categoria: oferta.categoria,
      ayudantes: oferta.ayudantes,
      frio: oferta.frio,
    },
    idioma,
  );
  const dibujoCarga = carga ? DIBUJO_VEHICULO_CARGA.get(carga.vehiculo) : undefined;
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 500);
    return () => clearInterval(reloj);
  }, [oferta.operacionId]);
  // C-OFERTA-TIEMPO-REAL: el vencimiento se cuenta desde que llegó la oferta con los segundos que
  // dio el servidor; el reloj del teléfono (a veces corrido) no la da por vencida antes de tiempo.
  const [vence] = useState(() => venceOferta(oferta, Date.now()));
  // C-OFERTA-SUENA-EN-BUCLE: tono en bucle y vibración repetida hasta responder o vencer.
  const callar = useAlarmaOferta(oferta.operacionId, vence);
  const aceptar = () => {
    callar('aceptada');
    alAceptar();
  };
  const rechazar = () => {
    callar('rechazada');
    alRechazar();
  };
  const quedan = Math.max(0, Math.ceil((vence - ahora) / 1000));
  const tercero = lineasOfertaTercero(oferta.paraOtro, idioma, oferta.paraOtro?.pide ?? '');
  useEffect(() => {
    if (quedan === 0) alVencer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quedan]);
  // C-OFERTA-SEGUNDOS-PANEL: la barra se vacía en lo que dura ESTA oferta (lo manda el servidor).
  const total = totalDeLaOferta(oferta);
  const lineas = textoOfertaConfianza(oferta, idioma === 'en' ? 'en' : 'es');
  const rotulo = rotuloClienteFijo(oferta, idioma === 'en' ? 'en' : 'es');
  return (
    // C-HOJA-OFERTA: arriba (título, cuenta atrás y lo que gana) y abajo (Aceptar y Rechazar) siempre
    // a la vista; el medio se desplaza si no cabe. Nunca encima de la barra de estado.
    <HojaOferta
      testID="oferta-viaje"
      arriba={
        <>
          {rotulo ? (
            // C-CLIENTE-FIJO-ROTULO: «Cliente fijo: Marta», grande y arriba de todo.
            <Text
              testID="oferta-cliente-fijo"
              accessibilityRole="header"
              style={{ fontSize: 24, fontWeight: '900', color: C.secundario }}
            >
              {rotulo}
            </Text>
          ) : null}
          {oferta.programada ? (
            // C-PROGRAMADA-ANTICIPADA: el anuncio grande (Richard): de dónde a dónde, qué día, la
            // fecha, la hora y el precio fijo, para que revise su agenda antes de aceptar.
            <OfertaProgramadaGrande oferta={oferta} info={oferta.programada} idioma={idioma} />
          ) : null}
          {oferta.programadaTuya ? (
            <View
              testID="oferta-programada-tuya"
              style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 12, padding: 12 }}
            >
              <Text style={{ fontSize: 22, fontWeight: '900', color: C.secundario }}>
                {enIdioma(TEXTOS_PROGRAMADAS, idioma).ofertaTuya}
              </Text>
              <Text style={{ fontSize: 16, fontWeight: '700', color: C.secundario }}>
                {enIdioma(TEXTOS_PROGRAMADAS, idioma).ofertaTuyaAyuda}
              </Text>
            </View>
          ) : null}
          {/* C-REDISENO-DRIVER: la etiqueta del servicio (envíos en azul petróleo), el reloj y la
              barra que se vacía; en los últimos 10 s, en rojo. */}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <EtiquetaServicioDriver
              topeLetra={TOPE_LETRA_OFERTA}
              tipo={esEnvio ? 'envio' : rotulo || oferta.viajeFijo ? 'fijo' : 'viaje'}
              icono={
                oferta.servicioId === 'moto'
                  ? 'bicycle-outline'
                  : oferta.servicioId === 'carga'
                    ? 'bus-outline'
                    : esEnvio
                      ? 'cube-outline'
                      : undefined
              }
              texto={
                oferta.servicioId === 'carro'
                  ? (new Map(Object.entries(textos.oferta.tituloCategoria)).get(
                      oferta.categoria ?? 'estandar',
                    ) ?? t.tituloCarro)
                  : // C-MOTOCARRO: el viaje dice que es de Motocarro.
                    oferta.servicioId === SERVICIO_MOTOCARRO
                    ? etiquetaServicioViaje({ servicio: SERVICIO_MOTOCARRO }, idioma)
                    : t.titulo
              }
            />
            <RelojOfertaDriver quedan={quedan} segundos={t.segundos} />
          </View>
          <CuentaAtrasDriver quedan={quedan} total={total} />
          {/* C-PRECIO-PROTAGONISTA: lo que gana, grande, en negrita y en verde, arriba de todo. */}
          <MontoEnMano
            testID="oferta-viaje-ganancia"
            monto={{
              monto: oferta.gananciaCentavos,
              moneda: oferta.moneda ?? 'USD',
              local: null,
              sinTasa: false,
            }}
            idioma={idioma === 'en' ? 'en' : 'es'}
            quien="conductor"
            etiqueta={t.ganas}
            color={C.exito}
            tamano="grande"
          />
          {(() => {
            // C-VIAJE-LARGO-A-LA-VISTA: un viaje largo se avisa en grande antes de aceptar.
            const largo = avisoViajeLargo(
              oferta.viajeM,
              oferta.destino,
              idioma === 'en' ? 'en' : 'es',
            );
            return largo ? (
              <View
                testID="oferta-viaje-largo"
                accessibilityRole="alert"
                style={{
                  borderWidth: 1,
                  borderColor: '#2a2a2a',
                  borderRadius: 12,
                  padding: 12,
                  gap: 4,
                }}
              >
                <Text style={{ fontSize: 22, fontWeight: '900', color: C.secundario }}>
                  {largo.titulo}
                </Text>
                {largo.hasta ? (
                  <Text
                    numberOfLines={2}
                    style={{ fontSize: 16, fontWeight: '700', color: C.secundario }}
                  >
                    {largo.hasta}
                  </Text>
                ) : null}
              </View>
            ) : null;
          })()}
          {oferta.metodoPago !== 'tarjeta' && oferta.enMano ? (
            oferta.enMano.monto > 0 ? (
              // C-PRECIO-PROTAGONISTA y C-BS-EN-MANO: lo que cobra en mano, tan grande como lo que gana,
              // con los bolívares debajo donde el país los usa (en EE. UU., solo dólares).
              <View
                testID="oferta-viaje-en-mano"
                style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 12, padding: 12 }}
              >
                <MontoEnMano
                  testID="oferta-en-mano"
                  monto={oferta.enMano}
                  idioma={idioma === 'en' ? 'en' : 'es'}
                  quien="conductor"
                  etiqueta={oferta.metodoPago === 'efectivo' ? t.enEfectivo : t.cobraEnMano}
                  topeEtiqueta={TOPE_LETRA_OFERTA}
                  color={C.exito}
                  tamano="grande"
                />
                {oferta.partes && oferta.partes.pagoMovil > 0 && oferta.partes.efectivo > 0 ? (
                  // C-PAGO-DIVIDIDO: el cobro va en dos partes.
                  <Text testID="oferta-partes" style={{ color: C.secundario, fontWeight: '700' }}>
                    {`${t.partePagoMovil}: ${formatearMonto(oferta.partes.pagoMovil, oferta.moneda ?? 'USD', idioma)} · ${t.parteEfectivo}: ${formatearMonto(oferta.partes.efectivo, oferta.moneda ?? 'USD', idioma)}`}
                  </Text>
                ) : null}
                <CuentaTarifa
                  testID="oferta-cuenta-tarifa"
                  total={oferta.gananciaCentavos + (oferta.comisionDivoox ?? 0)}
                  deDivoox={oferta.comisionDivoox ?? 0}
                  tarifaServicio={oferta.tarifaServicio ?? 0}
                  conRegalo={(oferta.regaloDivoox ?? 0) > 0}
                  moneda={oferta.moneda ?? 'USD'}
                  idioma={idioma}
                />
              </View>
            ) : (
              // C-OFERTA-SIN-COBRO: el regalo cubre todo; se dice en palabras, sin un cero grande.
              <View
                testID="oferta-viaje-sin-cobro"
                style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 10, padding: 10 }}
              >
                <Text style={{ fontWeight: '800', color: C.exito }}>{t.noCobrasEnMano}</Text>
              </View>
            )
          ) : oferta.metodoPago === 'efectivo' ? (
            <View
              testID="oferta-viaje-efectivo"
              style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 10, padding: 10 }}
            >
              <Text
                maxFontSizeMultiplier={TOPE_LETRA_OFERTA}
                style={{ fontWeight: '800', color: C.secundario }}
              >
                {t.enEfectivo}
              </Text>
            </View>
          ) : null}
        </>
      }
      abajo={
        <>
          <BotonDriver
            texto={t.aceptar}
            alTocar={aceptar}
            variante={esEnvio ? 'petroleo' : 'negro'}
            testID="oferta-aceptar"
          />
          <RechazarDriver texto={t.rechazar} alTocar={rechazar} testID="oferta-rechazar" />
          <Text style={{ color: '#6B7078', fontSize: 12, textAlign: 'center' }} testID="oferta-pie">
            {/* C-PROGRAMADA-ANTICIPADA: la programada no pasa al siguiente: queda en la lista. */}
            {oferta.programada ? enIdioma(TEXTOS_PROGRAMADAS, idioma).ofertaQueda : t.sinCastigo}
          </Text>
        </>
      }
    >
      {carga ? (
        // C-CARGA: qué vehículo pidió el cliente (su dibujo, nombre y capacidad) y cuántos ayudantes.
        <View
          testID="oferta-carga"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            borderWidth: 1,
            borderColor: '#2a2a2a',
            borderRadius: 12,
            padding: 12,
          }}
        >
          {dibujoCarga ? (
            <Image
              source={dibujoCarga}
              style={{ width: 64, height: 40 }}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
              accessible={false}
            />
          ) : null}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 20, fontWeight: '900', color: C.secundario }}>
              {carga.nombre}
            </Text>
            <Text style={{ color: DK.gris, fontSize: 14 }}>{carga.capacidad}</Text>
            {carga.ayudantes ? (
              <Text
                testID="oferta-carga-ayudantes"
                style={{ fontSize: 16, fontWeight: '800', color: C.secundario }}
              >
                {carga.ayudantes}
              </Text>
            ) : null}
            {carga.frio ? (
              // C-CARGA-REFRIGERADA: a qué temperatura va y qué es, antes de aceptar.
              <Text
                testID="oferta-carga-frio"
                style={{ fontSize: 15, fontWeight: '800', color: C.secundario }}
              >
                {carga.frio}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}
      {tercero ? (
        // C-VIAJE-TERCERO: quién viaja y si ya está pagado o se cobra en efectivo a quien pidió.
        <View
          testID="oferta-viaje-tercero"
          style={{
            borderWidth: 1,
            borderColor: '#2a2a2a',
            borderRadius: 10,
            padding: 10,
            gap: 6,
          }}
        >
          <Text style={{ fontWeight: '800', color: C.secundario }}>{tercero.pasajero}</Text>
          {tercero.pagado ? (
            <View
              testID="oferta-viaje-tercero-pagado"
              style={{
                alignSelf: 'flex-start',
                backgroundColor: C.exito,
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 3,
              }}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{tercero.pago}</Text>
            </View>
          ) : (
            <Text testID="oferta-viaje-tercero-efectivo" style={{ color: C.secundario }}>
              {tercero.pago}
            </Text>
          )}
        </View>
      ) : null}
      {lineas.length ? (
        // C-CONDUCTOR-CONFIANZA y C-VIAJES-FIJOS: confianza, viaje fijo y menor, arriba de todo.
        <View
          testID="oferta-viaje-confianza"
          style={{
            borderWidth: 1,
            borderColor: '#2a2a2a',
            borderRadius: 10,
            padding: 10,
            gap: 4,
          }}
        >
          {lineas.map((l) => (
            <Text key={l} style={{ fontWeight: '800', color: C.secundario }}>
              {l}
            </Text>
          ))}
        </View>
      ) : null}
      {oferta.programadoPara && !oferta.programada ? (
        <View
          testID="oferta-viaje-programado"
          style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 10, padding: 10 }}
        >
          <Text style={{ fontWeight: '800', color: C.secundario }}>
            {t.programado}{' '}
            {new Date(oferta.programadoPara).toLocaleString(idioma === 'en' ? 'en-US' : 'es', {
              weekday: 'short',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </Text>
        </View>
      ) : null}
      {divooxPaga > 0 ? (
        <View
          testID="oferta-viaje-regalo"
          style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 10, padding: 10 }}
        >
          <Text style={{ fontWeight: '800', color: C.exito }}>
            {(conSaldo
              ? sinCobro
                ? textos.oferta.saldoOfertaTodo
                : textos.oferta.saldoOferta
              : sinCobro
                ? t.regaloOfertaTodo
                : t.regaloOferta
            ).replace('{monto}', formatearMonto(divooxPaga, oferta.moneda ?? 'USD', idioma))}
          </Text>
        </View>
      ) : null}
      {(oferta.multiplicadorPb ?? 10_000) > 10_000 ? (
        // C-CARRO-DINAMICA: el conductor ve que el viaje lleva tarifa dinámica y de cuánto.
        <View
          testID="oferta-viaje-dinamica"
          style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 10, padding: 10 }}
        >
          <Text style={{ fontWeight: '800', color: C.secundario }}>
            {textos.oferta.dinamica} {textoMultiplicador(oferta.multiplicadorPb ?? 10_000, idioma)}
          </Text>
          <Text style={{ color: '#666B73', fontSize: 12 }}>{textos.oferta.dinamicaAyuda}</Text>
        </View>
      ) : null}
      {oferta.precioZona ? (
        // C-PRECIO-ZONA: el conductor sabe que es el precio fijo de la zona (y si es ida y vuelta).
        <View
          testID="oferta-viaje-precio-zona"
          style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 10, padding: 10 }}
        >
          <Text style={{ fontWeight: '800', color: C.secundario }}>{textos.oferta.precioZona}</Text>
          <Text style={{ color: '#666B73', fontSize: 12 }}>
            {oferta.idaVuelta ? textos.oferta.idaVuelta : textos.oferta.precioZonaAyuda}
          </Text>
        </View>
      ) : null}
      {/* C-OFERTA-RUTA-A-LA-VISTA (16 dic 2026, auditor de tiendas): de dónde a dónde, arriba del
          mapa, como DoorDash y Uber: con el cobro en efectivo debajo del monto, el botón la tapaba. */}
      <View testID="oferta-viaje-paradas-y-ruta">
        {oferta.paradas?.length ? (
          // C-VIAJE-PARADAS: por dónde para el viaje antes del destino.
          <View testID="oferta-viaje-paradas" style={{ marginBottom: 4 }}>
            <Text style={{ color: DK.gris, fontSize: 12 }}>
              {textos.oferta.conParadas(oferta.paradas.length)}
            </Text>
          </View>
        ) : null}
        {/* C-SECTOR-EN-OFERTA: «Recoger: San Félix · El Tubo» en grande y la calle debajo. */}
        <RutaDriver
          puntos={[
            {
              etiqueta: oferta.origenSector ? t.rotuloRecoger : t.recoger,
              lugar: oferta.origen,
              zona: zonaDelPunto(oferta.origenSector),
              testID: 'oferta-recoger',
            },
            ...(oferta.paradas ?? []).map((d, i) => {
              const zona = zonaDelPunto(oferta.paradasSector?.at(i));
              return {
                etiqueta: zona ? `${t.rotuloParada} ${i + 1}` : `${i + 1}.`,
                lugar: d,
                zona,
                testID: `oferta-parada-${i + 1}`,
              };
            }),
            {
              etiqueta: oferta.destinoSector ? t.rotuloLlevar : t.llevar,
              lugar: oferta.destino,
              zona: zonaDelPunto(oferta.destinoSector),
              testID: 'oferta-llevar',
            },
          ]}
        />
      </View>
      {oferta.origenPunto && oferta.destinoPunto ? (
        // C-MAPA-VIAJE-DRIVER: como las apps de conductores, el recorrido a la vista antes de
        // aceptar (pequeño: lo que gana sigue siendo lo primero).
        <View
          testID="oferta-viaje-mapa"
          style={{ borderRadius: 12, overflow: 'hidden', marginTop: 6 }}
        >
          <Mapa
            yo={yo}
            restaurante={oferta.origenPunto}
            casa={oferta.destinoPunto}
            vistaPrevia
            alto={150}
            etiquetas={{
              yo: textos.activo.mapaYo,
              restaurante: textos.activo.mapaRecogida,
              casa: textos.activo.mapaDestino,
            }}
          />
        </View>
      ) : null}
      {/* C-REDISENO-DRIVER: tres datos en cajitas y la ruta recoger → paradas → llevar. */}
      <DatosTresDriver
        datos={[
          ...(oferta.recogidaM != null
            ? [{ valor: distancia(oferta.recogidaM, idioma), nombre: t.recogida }]
            : []),
          ...(oferta.viajeM != null
            ? [{ valor: distancia(oferta.viajeM, idioma), nombre: t.viaje }]
            : []),
          ...(oferta.viajeS != null
            ? [{ valor: `${Math.max(1, Math.round(oferta.viajeS / 60))}`, nombre: t.minutos }]
            : []),
        ]}
      />
      {oferta.metodoPago === 'tarjeta' ? (
        <LineaInfoDriver
          icono="card-outline"
          texto={idioma === 'en' ? 'Paid by card in the app' : 'Pago con tarjeta en la app'}
        />
      ) : null}
    </HojaOferta>
  );
}

/**
 * C-PROGRAMADA-ANTICIPADA: el anuncio grande de la oferta de una carrera programada. El día y la
 * hora van en la hora de la ciudad de la carrera, de sector a sector, y el precio fijo.
 */
function OfertaProgramadaGrande({
  oferta,
  info,
  idioma,
}: {
  oferta: OfertaViaje;
  info: OfertaProgramadaInfo;
  idioma: Idioma;
}) {
  const t = enIdioma(TEXTOS_PROGRAMADAS, idioma);
  const lengua = idioma === 'en' ? 'en' : 'es';
  const cuando = cuandoProgramada(info.programadoPara, info.zonaHoraria, lengua);
  return (
    <View
      testID="oferta-programada"
      accessibilityRole="summary"
      style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 12, padding: 14, gap: 4 }}
    >
      <Text style={{ fontSize: 15, fontWeight: '800', color: DK.gris }}>{t.ofertaTitulo}</Text>
      <Text
        testID="oferta-programada-dia"
        maxFontSizeMultiplier={TOPE_LETRA_OFERTA}
        style={{ fontSize: 24, fontWeight: '900', color: C.secundario }}
      >
        {cuando.dia}
      </Text>
      <Text
        testID="oferta-programada-hora"
        maxFontSizeMultiplier={TOPE_LETRA_OFERTA}
        style={{ fontSize: 34, fontWeight: '900', color: C.secundario }}
      >
        {cuando.hora}
      </Text>
      <Text
        numberOfLines={2}
        maxFontSizeMultiplier={TOPE_LETRA_OFERTA}
        style={{ fontSize: 19, fontWeight: '800', color: C.secundario }}
      >
        {lugarDe(oferta.origenSector, oferta.origen)}
      </Text>
      <Text style={{ fontSize: 16, color: DK.gris }}>↓</Text>
      <Text
        numberOfLines={2}
        maxFontSizeMultiplier={TOPE_LETRA_OFERTA}
        style={{ fontSize: 19, fontWeight: '800', color: C.secundario }}
      >
        {lugarDe(oferta.destinoSector, oferta.destino)}
      </Text>
      <Text style={{ fontSize: 16, fontWeight: '700', color: C.secundario, marginTop: 4 }}>
        {t.precioFijo}: {formatearMonto(info.precio, oferta.moneda ?? 'USD', idioma)}
      </Text>
      <Text style={{ fontSize: 14, color: DK.gris }}>{t.ofertaRevisa}</Text>
    </View>
  );
}

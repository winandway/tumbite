import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { type AcuerdoDeCamion, ErrorApi, type Idioma, formatearMonto } from '@tumbite/compartido';
import {
  Boton,
  COLOR,
  Campo,
  Icono,
  LETRA,
  RADIO,
  Text,
  useFotoPrivada,
  useSesion,
} from '@tumbite/movil';
import { PantallaDeCamiones } from './Armazon';
import {
  AvisoVerde,
  DiasQueFaltan,
  FranjaPasos,
  Renglones,
  ResumenAcuerdo,
  TarjetaConductor,
} from './piezas';
import { cargaConPeso, nombreDePaso, textosCamiones } from './textos';

export type ContratoVivo = AcuerdoDeCamion & {
  pesoKg?: number | null;
  conductorId: string;
  pagoMovil: { banco: string; titular: string; identificador: string } | null;
  calificado: boolean;
};

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard): la tarjeta viva del flete, en el inicio
 * (arriba de la cuadrícula) y en la portada de Camiones. Desde que el cliente acepta el precio corre la
 * franja verde de cinco pasos; al tocarla abre «Tu camión».
 * C-CAMIONES-DISENO-APROBADO: la tarjeta «Contrataste un camión» de la pantalla `inicio`.
 */
export function TarjetaViva({ contrato: a, idioma }: { contrato: ContratoVivo; idioma: Idioma }) {
  const t = textosCamiones(idioma);
  const paso = a.paso ?? 'contratado';
  const chica = { fontSize: 12.5, lineHeight: 17, color: COLOR.textoSuave };
  return (
    <Pressable
      onPress={() => router.push(`/haul/${a.cargaId}`)}
      accessibilityRole="button"
      accessibilityLabel={`${t.contrataste}. ${a.conductor}. ${nombreDePaso(idioma, paso)}`}
      testID={`camiones-viva-${a.id}`}
      style={{
        backgroundColor: COLOR.blanco,
        borderWidth: 1,
        borderColor: COLOR.exitoBorde,
        borderRadius: RADIO.l,
        paddingVertical: 12,
        paddingHorizontal: 14,
        gap: 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View
          style={{
            width: 58,
            height: 48,
            borderRadius: RADIO.m,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: COLOR.superficie,
          }}
        >
          <Icono nombre="bus-outline" tamano={28} color={COLOR.texto} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[LETRA.tarjeta, { lineHeight: 19 }]}>{t.contrataste}</Text>
          <Text style={chica}>{t.lleva(a.conductor, cargaConPeso(a, idioma))}</Text>
          <Text style={chica}>{t.desdeHasta(a.recoger, a.entregar)}</Text>
        </View>
      </View>
      <FranjaPasos paso={paso} idioma={idioma} />
      {paso === 'contratado' ? <DiasQueFaltan dia={a.dia} idioma={idioma} /> : null}
    </Pressable>
  );
}

/**
 * «Tu camión»: el flete contratado, paso a paso. Al entregar salen los datos para pagarle al conductor
 * (el pago es entre ellos) y, al quedar pagado, el recibo y la calificación.
 * C-CAMIONES-DISENO-APROBADO: pantallas `recogida`, `viaje`, `pago` y `recibo` de la demostración.
 */
export function PantallaFlete({
  contrato,
  idioma,
  alCambiar,
}: {
  contrato: ContratoVivo;
  idioma: Idioma;
  alCambiar: () => void;
}) {
  const t = textosCamiones(idioma);
  const { api } = useSesion();
  const [ocupado, setOcupado] = useState('');
  const [error, setError] = useState('');
  const [cancelando, setCancelando] = useState(false);
  const paso = contrato.paso ?? 'contratado';

  const hacer = async (clave: string, ruta: string, cuerpo: object = {}) => {
    if (ocupado) return;
    setOcupado(clave);
    setError('');
    try {
      await api.pedir('POST', `/datos/camiones/acuerdos/${contrato.id}/${ruta}`, cuerpo);
      alCambiar();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : t.sinRed);
    } finally {
      setOcupado('');
    }
  };
  const elError = error ? (
    <Text style={[LETRA.secundario, { color: COLOR.error }]} accessibilityRole="alert">
      {error}
    </Text>
  ) : null;
  const porPagar = paso === 'entregado' && !contrato.pagoAvisado;

  return (
    <PantallaDeCamiones
      titulo={t.tuCamion}
      idioma={idioma}
      testID="pantalla-carga"
      pie={
        porPagar ? (
          <>
            {elError}
            <Boton
              texto={t.yaPague}
              cargando={ocupado === 'pague'}
              alTocar={() => void hacer('pague', 'pague')}
              testID="camiones-ya-pague"
            />
          </>
        ) : undefined
      }
    >
      <View style={{ gap: 12 }} testID={`camiones-viva-${contrato.id}`}>
        <FranjaPasos paso={paso} idioma={idioma} />

        {paso === 'contratado' ? <DiasQueFaltan dia={contrato.dia} idioma={idioma} /> : null}
        {paso === 'contratado' || paso === 'recogida' || paso === 'en_viaje' ? (
          <Text style={LETRA.titulo} accessibilityRole="header">
            {paso === 'contratado'
              ? t.contrataste
              : paso === 'recogida'
                ? t.yaRecogio(contrato.conductor)
                : t.vaEnCamino}
          </Text>
        ) : null}
        {paso === 'contratado' ? <ResumenAcuerdo acuerdo={contrato} idioma={idioma} /> : null}
        {paso === 'recogida' ? (
          <Text style={LETRA.secundario}>
            {t.saleDe(cargaConPeso(contrato, idioma), contrato.recoger, contrato.entregar)}
          </Text>
        ) : null}
        {contrato.fotoRecogida && (paso === 'recogida' || paso === 'en_viaje') ? (
          <FotoRecogida ruta={contrato.fotoRecogida} idioma={idioma} />
        ) : null}

        {paso === 'entregado' ? (
          <View testID="camiones-pago" style={{ gap: 12 }}>
            <AvisoVerde texto={t.entregadaEn(contrato.entregar)} />
            <View>
              <Text style={[LETRA.pequeno, { fontWeight: '700' }]}>
                {t.precioCon(contrato.conductor)}
              </Text>
              <Text style={[LETRA.cifraGrande, { fontSize: 34, lineHeight: 40 }]}>
                {formatearMonto(contrato.precio, contrato.moneda, idioma)}
              </Text>
            </View>
            {contrato.pagoMovil ? (
              <>
                <Text style={LETRA.subtitulo} accessibilityRole="header">
                  {t.pagaPor}
                </Text>
                <Renglones
                  filas={[
                    [t.banco, contrato.pagoMovil.banco],
                    [t.titular, contrato.pagoMovil.titular],
                    [t.pagoMovil, contrato.pagoMovil.identificador],
                  ]}
                />
                <Text style={LETRA.secundario}>{t.pagaSub}</Text>
              </>
            ) : (
              <Text style={LETRA.cuerpo}>{t.sinPagoMovil(contrato.conductor)}</Text>
            )}
            {contrato.pagoAvisado ? (
              <Text style={LETRA.cuerpo} testID="camiones-pago-avisado">
                {t.esperandoConfirme(contrato.conductor)}
              </Text>
            ) : null}
          </View>
        ) : null}

        {paso === 'pagado' ? <ReciboDelViaje acuerdo={contrato} idioma={idioma} /> : null}
        {(paso === 'entregado' || paso === 'pagado') && !contrato.calificado && !porPagar ? (
          <Calificar
            nombre={contrato.conductor}
            idioma={idioma}
            enviando={ocupado === 'calificar'}
            enviar={(estrellas, comentario) =>
              void hacer('calificar', 'calificar', { estrellas, comentario })
            }
          />
        ) : null}
        {(paso === 'entregado' || paso === 'pagado') && contrato.calificado ? (
          <Text style={[LETRA.tarjeta, { textAlign: 'center' }]} testID="camiones-gracias">
            {t.calificaste(contrato.conductor)}
          </Text>
        ) : null}

        {paso === 'pagado' ? null : (
          <TarjetaConductor
            nombre={contrato.conductor}
            detalle={contrato.camion}
            etiquetaChat={t.abrirChat(contrato.conductor)}
            alChat={() =>
              router.push({
                pathname: '/haul/chat',
                params: {
                  carga: contrato.cargaId,
                  conductor: contrato.conductorId,
                  nombre: contrato.conductor,
                  camion: contrato.camion,
                },
              })
            }
          />
        )}

        {paso === 'contratado' ? (
          cancelando ? (
            <View style={{ gap: 8 }}>
              <Text style={LETRA.cuerpo}>{t.cancelarSeguro(contrato.conductor)}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Boton
                    secundario
                    texto={t.no}
                    alTocar={() => setCancelando(false)}
                    testID="camiones-cancelar-no"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Boton
                    secundario
                    texto={t.siCancelar}
                    cargando={ocupado === 'cancelar'}
                    alTocar={() => void hacer('cancelar', 'cancelar')}
                    testID="camiones-cancelar-si"
                  />
                </View>
              </View>
            </View>
          ) : (
            <Pressable
              onPress={() => setCancelando(true)}
              accessibilityRole="button"
              testID="camiones-cancelar"
              style={{ alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 }}
            >
              <Text style={[LETRA.secundario, { textDecorationLine: 'underline' }]}>
                {t.cancelarFlete}
              </Text>
            </Pressable>
          )
        ) : null}
        {porPagar ? null : elError}
      </View>
    </PantallaDeCamiones>
  );
}

/** El recibo: el conductor ya confirmó que recibió el pago. */
export function ReciboDelViaje({
  acuerdo: a,
  idioma,
}: {
  acuerdo: AcuerdoDeCamion & {
    pesoKg?: number | null;
    pagoMovil?: ContratoVivo['pagoMovil'];
  };
  idioma: Idioma;
}) {
  const t = textosCamiones(idioma);
  return (
    <>
      <AvisoVerde texto={t.confirmoPago(a.conductor)} />
      <Text style={LETRA.titulo} accessibilityRole="header">
        {t.recibo}
      </Text>
      <Renglones
        testID="camiones-recibo"
        filas={[
          [t.camion, `${a.camion} · ${a.conductor}`],
          [t.queSeLlevo, cargaConPeso(a, idioma)],
          [t.ruta, t.deA(a.recoger, a.entregar)],
          [t.precioAcordado, formatearMonto(a.precio, a.moneda, idioma)],
          [t.pago, t.pagoConfirmado(Boolean(a.pagoMovil))],
        ]}
      />
    </>
  );
}

/** La foto que tomó el conductor al recoger la carga (privada: solo la ven ellos dos). */
function FotoRecogida({ ruta, idioma }: { ruta: string; idioma: Idioma }) {
  const foto = useFotoPrivada(ruta);
  if (!foto) return null;
  return (
    <Image
      source={{ uri: foto }}
      accessibilityLabel={textosCamiones(idioma).fotoRecogida}
      style={{ width: '100%', height: 150, borderRadius: RADIO.l }}
      resizeMode="cover"
      testID="camiones-foto-recogida"
    />
  );
}

const AMARILLO_ESTRELLA = '#E0A100';

/** Cinco estrellas y un comentario opcional. Se califica una vez. */
function Calificar({
  nombre,
  idioma,
  enviando,
  enviar,
}: {
  nombre: string;
  idioma: Idioma;
  enviando: boolean;
  enviar: (estrellas: number, comentario: string) => void;
}) {
  const t = textosCamiones(idioma);
  const [estrellas, setEstrellas] = useState(0);
  const [comentario, setComentario] = useState('');
  return (
    <View
      testID="camiones-calificar"
      style={{
        gap: 6,
        borderWidth: 1,
        borderColor: COLOR.borde,
        borderRadius: RADIO.l,
        paddingVertical: 12,
        paddingHorizontal: 14,
      }}
    >
      <Text style={[LETRA.tarjeta, { textAlign: 'center' }]}>{t.califica(nombre)}</Text>
      <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => setEstrellas(n)}
            accessibilityRole="button"
            accessibilityLabel={t.estrellas(n)}
            accessibilityState={{ selected: estrellas >= n }}
            testID={`camiones-estrella-${n}`}
            style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icono
              nombre="star"
              tamano={34}
              color={estrellas >= n ? AMARILLO_ESTRELLA : COLOR.bordeFuerte}
            />
          </Pressable>
        ))}
      </View>
      {estrellas > 0 ? (
        <>
          <Campo
            etiqueta={t.comentario}
            value={comentario}
            onChangeText={setComentario}
            maxLength={300}
            testID="camiones-calificar-comentario"
          />
          <Boton
            texto={t.calificar(nombre)}
            cargando={enviando}
            alTocar={() => enviar(estrellas, comentario.trim())}
            testID="camiones-calificar-enviar"
          />
        </>
      ) : null}
    </View>
  );
}

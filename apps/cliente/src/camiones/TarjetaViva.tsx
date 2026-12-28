import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import {
  type AcuerdoDeCamion,
  ErrorApi,
  FRASE_PAGO,
  FRASE_PAGO_DESDE_FUERA,
  type Idioma,
  LARGO_PROBLEMA,
  diasParaElViaje,
  formatearMonto,
  pagoQueToca,
  partesDePago,
  useBorrador,
} from '@tumbite/compartido';
import {
  Boton,
  COLOR,
  Campo,
  Icono,
  LETRA,
  MoverElDia,
  RADIO,
  Text,
  alSalirTelefono,
  almacenTelefono,
  useFotoPrivada,
  useSesion,
} from '@tumbite/movil';
import { LlamadaPorApp } from '@tumbite/movil/src/LlamadaPorApp';
import type { LlamadaAppDelViaje } from '@tumbite/movil/src/llamadaApp';
import { HojaAbajo } from '../inicio/HojaAbajo';
import { PantallaDeCamiones } from './Armazon';
import { EntradaDocumentos } from './PantallaDocumentos';
import {
  AvisoVerde,
  DiasQueFaltan,
  FranjaPasos,
  Renglones,
  ResumenAcuerdo,
  TarjetaConductor,
} from './piezas';
import { hoyEn } from './logica';
import { cargaConPeso, diaTitulo, hoyDelTelefono, nombreDePaso, textosCamiones } from './textos';

export type ContratoVivo = AcuerdoDeCamion & {
  conductorId: string;
  pagoMovil: { banco: string; titular: string; identificador: string } | null;
  calificado: boolean;
  /** Está pidiendo desde fuera de Venezuela: puede pagar un familiar allá. */
  desdeFuera?: boolean;
  llamada?: LlamadaAppDelViaje;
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
            overflow: 'hidden',
            backgroundColor: COLOR.superficie,
          }}
        >
          <FotoDelContratado ruta={a.fotoCamion ?? ''} camion={a.camion} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[LETRA.tarjeta, { lineHeight: 19 }]}>{t.contrataste}</Text>
          <Text style={chica}>{t.lleva(a.conductor, cargaConPeso(a, idioma))}</Text>
          <Text style={chica}>{t.desdeHasta(a.recoger, a.entregar)}</Text>
        </View>
      </View>
      <FranjaPasos paso={paso} idioma={idioma} />
      {paso === 'contratado' ? (
        <DiasQueFaltan dia={a.dia} hora={a.hora} idioma={idioma} zonaHoraria={a.zonaHoraria} />
      ) : null}
    </Pressable>
  );
}

/** La foto del aviso del camión contratado; si no tiene, el ícono de siempre. */
function FotoDelContratado({ ruta, camion }: { ruta: string; camion: string }) {
  const foto = useFotoPrivada(ruta || null);
  if (!foto) return <Icono nombre="bus-outline" tamano={28} color={COLOR.texto} />;
  return (
    <Image
      source={{ uri: foto }}
      accessibilityLabel={camion}
      style={{ width: '100%', height: '100%' }}
      resizeMode="cover"
      accessibilityIgnoresInvertColors
      testID="camiones-viva-foto"
    />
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
      // Cambió mientras miraba (el equipo lo puso en revisión, el conductor avanzó): se pone al día.
      if (e instanceof ErrorApi && e.estado === 409) alCambiar();
    } finally {
      setOcupado('');
    }
  };
  const elError = error ? (
    <Text style={[LETRA.secundario, { color: COLOR.error }]} accessibilityRole="alert">
      {error}
    </Text>
  ) : null;
  // C-CAMIONES-CUANDO-PAGA: el pago que le toca ahora, al cargar o al entregar; nunca antes.
  const porPagar = pagoQueToca(contrato, 'cliente');
  const avisado =
    contrato.pagoCarga.avisado ||
    (paso === 'entregado' && Boolean(contrato.clienteDicePagado || contrato.pagoAvisado));

  const pago =
    porPagar || avisado ? (
      <PagoDelFlete
        contrato={contrato}
        monto={porPagar?.monto ?? null}
        avisado={avisado}
        idioma={idioma}
      />
    ) : (
      <LoQueVasAPagar contrato={contrato} idioma={idioma} />
    );

  return (
    <PantallaDeCamiones
      titulo={t.tuCamion}
      idioma={idioma}
      testID="pantalla-carga"
      ayuda
      pie={
        porPagar ? (
          <>
            {elError}
            <Boton
              texto={t.yaPague}
              cargando={ocupado === 'pague'}
              alTocar={() => void hacer('pague', 'pague', { parte: porPagar.parte })}
              testID="camiones-ya-pague"
            />
          </>
        ) : undefined
      }
    >
      <View style={{ gap: 12 }} testID={`camiones-viva-${contrato.id}`}>
        <FranjaPasos paso={paso} idioma={idioma} />

        {contrato.enDisputa ? (
          <Text style={LETRA.cuerpoFuerte} testID="camiones-en-disputa">
            {t.enDisputa}
          </Text>
        ) : null}
        {paso === 'contratado' ? (
          <DiasQueFaltan
            dia={contrato.dia}
            hora={contrato.hora}
            idioma={idioma}
            zonaHoraria={contrato.zonaHoraria}
          />
        ) : null}
        {paso === 'contratado' || paso === 'recogida' || paso === 'en_viaje' ? (
          <Text style={LETRA.titulo} accessibilityRole="header">
            {paso === 'contratado'
              ? t.contrataste
              : paso === 'recogida'
                ? t.yaRecogio(contrato.conductor)
                : t.vaEnCamino}
          </Text>
        ) : null}
        {paso === 'contratado' ? pago : null}
        {paso === 'contratado' ? <ResumenAcuerdo acuerdo={contrato} idioma={idioma} /> : null}
        <MoverElDia acuerdo={contrato} soy="cliente" idioma={idioma} alCambiar={alCambiar} />
        {paso === 'recogida' ? (
          <Text style={LETRA.secundario}>
            {t.saleDe(cargaConPeso(contrato, idioma), contrato.recoger, contrato.entregar)}
          </Text>
        ) : null}
        {contrato.fotoRecogida && (paso === 'recogida' || paso === 'en_viaje') ? (
          <FotoRecogida ruta={contrato.fotoRecogida} idioma={idioma} />
        ) : null}

        {paso === 'recogida' || paso === 'en_viaje' ? pago : null}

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
            {pago}
          </View>
        ) : null}

        {paso === 'pagado' ? <ReciboDelViaje acuerdo={contrato} idioma={idioma} /> : null}
        {(paso === 'entregado' || paso === 'pagado') && !contrato.calificado ? (
          <Calificar
            id={contrato.id}
            nombre={contrato.conductor}
            idioma={idioma}
            enviando={ocupado === 'calificar'}
            enviar={(estrellas, comentario) =>
              void hacer('calificar', 'calificar', { estrellas, comentario })
            }
          />
        ) : null}
        {(paso === 'entregado' || paso === 'pagado') && contrato.calificado ? (
          <View style={TARJETA_ESTRELLAS} testID="camiones-gracias">
            <Text style={[LETRA.tarjeta, { textAlign: 'center' }]}>
              {t.calificaste(contrato.conductor)}
            </Text>
            {contrato.miCalificacion ? (
              <CincoEstrellas estrellas={contrato.miCalificacion} idioma={idioma} />
            ) : null}
            {contrato.calificacionRecibida ? (
              <Text
                style={[LETRA.secundario, { textAlign: 'center' }]}
                testID="camiones-calificacion-recibida"
              >
                {t.tambienTeCalifico(contrato.conductor, contrato.calificacionRecibida)}
              </Text>
            ) : null}
          </View>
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
        {contrato.llamada?.disponible ? (
          <LlamadaPorApp
            viajeId={contrato.id}
            ruta={`/datos/camiones/acuerdos/${contrato.id}/llamada-app`}
            llamada={contrato.llamada}
            soy="cliente"
            nombreOtro={contrato.conductor}
            idioma={idioma}
            alCambiar={alCambiar}
          />
        ) : null}

        {(paso !== 'entregado' && paso !== 'pagado') || contrato.documentos?.length ? (
          <EntradaDocumentos
            hay={contrato.documentos?.length ?? 0}
            idioma={idioma === 'en' ? 'en' : 'es'}
            alTocar={() =>
              router.push({ pathname: '/haul/documents', params: { id: contrato.id } })
            }
          />
        ) : null}

        {contrato.enDisputa ? null : paso === 'contratado' ? (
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
        <ProblemaDelFlete
          key={contrato.id}
          contrato={contrato}
          idioma={idioma}
          alEnviar={alCambiar}
        />
      </View>
    </PantallaDeCamiones>
  );
}

/**
 * C-CAMIONES-CUANDO-PAGA (27 dic 2026, Richard en su mudanza: «debería haber un botón acá»): mientras no
 * toca pagar, dice cuánto, cuándo, cómo y qué falta para que salga el botón.
 */
function LoQueVasAPagar({ contrato: c, idioma }: { contrato: ContratoVivo; idioma: Idioma }) {
  const t = textosCamiones(idioma);
  const { carga, entrega } = partesDePago(c.cuandoPaga, c.precio);
  const monto = (n: number) => (n ? formatearMonto(n, c.moneda, idioma) : '');
  const frase = c.desdeFuera ? FRASE_PAGO_DESDE_FUERA : FRASE_PAGO;
  const dias = diasParaElViaje(c.dia, hoyEn(c.zonaHoraria) ?? hoyDelTelefono());
  return (
    <View
      testID="camiones-lo-que-vas-a-pagar"
      style={{
        gap: 6,
        borderWidth: 1,
        borderColor: COLOR.borde,
        borderRadius: RADIO.l,
        padding: 14,
      }}
    >
      <Text style={[LETRA.pequeno, { fontWeight: '700' }]}>{t.tuPago}</Text>
      <Text style={LETRA.subtitulo}>
        {t.pagaras({
          nombre: c.conductor,
          carga: monto(carga),
          entrega: monto(entrega),
          dia: t.diaDePago(dias, diaTitulo(c.dia, idioma)),
        })}
      </Text>
      <Text style={LETRA.secundario}>{idioma === 'en' ? frase.en : frase.es}</Text>
      <Text style={LETRA.secundario}>{t.cuandoSalePagar(c.conductor, carga > 0)}</Text>
    </View>
  );
}

/** A quién y cuánto se paga ahora, o que ya se avisó. El pago es entre ellos: Divoox no lo recibe. */
function PagoDelFlete({
  contrato: c,
  monto,
  avisado,
  idioma,
}: {
  contrato: ContratoVivo;
  monto: number | null;
  avisado: boolean;
  idioma: Idioma;
}) {
  const t = textosCamiones(idioma);
  return (
    <View style={{ gap: 12 }} testID="camiones-datos-pago">
      {monto === null ? null : c.pagoMovil ? (
        <>
          <Text style={LETRA.subtitulo} accessibilityRole="header">
            {t.pagaPor(formatearMonto(monto, c.moneda, idioma))}
          </Text>
          <Renglones
            filas={[
              [t.banco, c.pagoMovil.banco],
              [t.titular, c.pagoMovil.titular],
              [t.pagoMovil, c.pagoMovil.identificador],
            ]}
          />
          <Text style={LETRA.secundario}>{t.pagaSub}</Text>
        </>
      ) : (
        <Text style={LETRA.cuerpo}>{t.sinPagoMovil(c.conductor)}</Text>
      )}
      {monto !== null && c.desdeFuera ? (
        <Text style={LETRA.secundario} testID="camiones-pago-desde-fuera">
          {idioma === 'es' ? FRASE_PAGO_DESDE_FUERA.es : FRASE_PAGO_DESDE_FUERA.en}
        </Text>
      ) : null}
      {avisado && monto === null ? (
        <View testID="camiones-pago-avisado">
          <Text style={LETRA.cuerpoFuerte}>{t.leAvisamosPago(c.conductor)}</Text>
          <Text style={LETRA.secundario}>{t.esperandoConfirme(c.conductor)}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** El recibo: el conductor ya confirmó que recibió el pago. */
export function ReciboDelViaje({
  acuerdo: a,
  idioma,
}: {
  acuerdo: AcuerdoDeCamion & { pagoMovil?: ContratoVivo['pagoMovil'] };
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
      <Text style={LETRA.secundario}>{t.quedaEnPedidos}</Text>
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
const TARJETA_ESTRELLAS = {
  gap: 6,
  borderWidth: 1,
  borderColor: COLOR.borde,
  borderRadius: RADIO.l,
  paddingVertical: 12,
  paddingHorizontal: 14,
} as const;

/** Cinco estrellas y un comentario opcional. Se califica una vez. */
function Calificar({
  id,
  nombre,
  idioma,
  enviando,
  enviar,
}: {
  id: string;
  nombre: string;
  idioma: Idioma;
  enviando: boolean;
  enviar: (estrellas: number, comentario: string) => void;
}) {
  const t = textosCamiones(idioma);
  const { usuario } = useSesion();
  // C-CAMIONES-SEGUIR-LA-CARGA: las estrellas y el comentario vuelven si sale antes de enviarlos.
  const b = useBorrador({
    formulario: `camiones-calificar-${id}`,
    cuenta: usuario?.id,
    inicial: { estrellas: 0, comentario: '' },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const { estrellas, comentario } = b.valores;
  return (
    <View testID="camiones-calificar" style={TARJETA_ESTRELLAS}>
      <Text style={[LETRA.tarjeta, { textAlign: 'center' }]}>{t.califica(nombre)}</Text>
      <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => b.cambiar('estrellas', n)}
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
            onChangeText={(x) => b.cambiar('comentario', x)}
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

/** Las que puso, quietas (ya no se cambian). */
function CincoEstrellas({ estrellas, idioma }: { estrellas: number; idioma: Idioma }) {
  return (
    <View
      accessible
      accessibilityLabel={textosCamiones(idioma).estrellas(estrellas)}
      style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Icono
          key={n}
          nombre="star"
          tamano={34}
          color={estrellas >= n ? AMARILLO_ESTRELLA : COLOR.bordeFuerte}
        />
      ))}
    </View>
  );
}

/**
 * «Tengo un problema con este flete», en todos los pasos (casos 15, 18 y 19): lo cuenta con sus palabras
 * y le llega al equipo de soporte con el flete adentro. No cambia el paso ni cobra nada. Lo escrito no
 * se pierde si sale de la hoja.
 */
function ProblemaDelFlete({
  contrato,
  idioma,
  alEnviar,
}: {
  contrato: ContratoVivo;
  idioma: Idioma;
  alEnviar: () => void;
}) {
  const t = textosCamiones(idioma);
  const { api, usuario } = useSesion();
  const [abierta, setAbierta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  // Lo dice apenas se envía, sin esperar a que la pantalla se refresque.
  const [enviado, setEnviado] = useState(false);
  const b = useBorrador({
    formulario: `camiones-problema-${contrato.id}`,
    cuenta: usuario?.id,
    inicial: { texto: '' },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const { problema } = contrato;
  const mio = enviado || problema?.de === 'cliente';

  async function enviar() {
    if (enviando) return;
    const texto = b.valores.texto.trim();
    if (texto.length < 3) return setError(t.faltaQuePaso);
    setEnviando(true);
    setError('');
    try {
      await api.pedir('POST', `/datos/camiones/acuerdos/${contrato.id}/problema`, { texto });
      await b.limpiar();
      setEnviado(true);
      setAbierta(false);
      alEnviar();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : t.sinRed);
    } finally {
      setEnviando(false);
    }
  }

  if (mio)
    return (
      <Text
        style={[LETRA.secundario, { textAlign: 'center' }]}
        testID="camiones-problema-recibido"
        accessibilityLiveRegion="polite"
      >
        {t.problemaRecibido}
      </Text>
    );
  return (
    <View>
      {problema ? (
        <Text style={[LETRA.secundario, { textAlign: 'center' }]}>
          {t.problemaDelOtro(contrato.conductor)}
        </Text>
      ) : null}
      <Pressable
        onPress={() => setAbierta(true)}
        accessibilityRole="button"
        testID="camiones-problema"
        style={{ alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 }}
      >
        <Text style={[LETRA.secundario, { textDecorationLine: 'underline' }]}>{t.problema}</Text>
      </Pressable>
      <HojaAbajo
        visible={abierta}
        alCerrar={() => setAbierta(false)}
        titulo={t.problema}
        testID="camiones-problema-hoja"
      >
        <View style={{ gap: 12 }}>
          <Campo
            etiqueta={t.quePaso}
            placeholder={t.quePasoEjemplo}
            value={b.valores.texto}
            onChangeText={(texto) => {
              b.cambiar('texto', texto);
              setError('');
            }}
            maxLength={LARGO_PROBLEMA}
            multiline
            error={error}
            testID="camiones-problema-texto"
          />
          <Boton
            texto={t.enviarProblema}
            cargando={enviando}
            alTocar={() => void enviar()}
            testID="camiones-problema-enviar"
          />
        </View>
      </HojaAbajo>
    </View>
  );
}

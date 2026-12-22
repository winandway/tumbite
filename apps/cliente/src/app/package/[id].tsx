import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ErrorApi,
  MARCA,
  enIdioma,
  leerIdPaquete,
  lineaReferencia,
  textoProblema,
  type EtapaComprador,
  type LineaComprador,
  type ProblemaComprador,
} from '@tumbite/compartido';
import {
  Boton,
  C,
  ChatPedido,
  Modal,
  TarjetaChatViaje,
  Text,
  useFotoPrivada,
  useSesion,
  useSondeo,
} from '@tumbite/movil';
import { LlamadaPorApp } from '@tumbite/movil/src/LlamadaPorApp';
import type { LlamadaAppDelViaje } from '@tumbite/movil/src/llamadaApp';
import { ANCHO_MAX, Encabezado, Tarjeta } from '../../comida/piezas';
import { textosComida } from '../../comida/textos';
import { MapaEntrega } from '../../MapaEntrega';
import { PuntoExacto } from '../../PuntoExacto';
import type { Punto } from '../../ubicacion';
import { conCuenta } from '../../ConCuenta';

const T = {
  es: {
    titulo: 'Tu paquete',
    de: 'De',
    guia: 'Número de seguimiento',
    llega: (h: string) => `Llega hoy cerca de las ${h}`,
    llegaDia: (d: string) => `Llega el ${d}`,
    paradasAntes: (n: number) =>
      n === 1 ? 'Hay 1 entrega antes de la tuya' : `Hay ${n} entregas antes de la tuya`,
    conductor: 'Tu conductor',
    elConductor: 'El conductor',
    tuCasa: 'Tu casa',
    elCentro: 'El centro',
    sinSenal: 'Esperando la señal del conductor.',
    actualizado: (m: number) =>
      m < 1 ? 'Ubicación de hace un momento' : `Ubicación de hace ${m} min`,
    recorrido: 'Recorrido del paquete',
    entregado: 'Entregado',
    fotoEntrega: 'Foto de la entrega',
    dejadoEn: 'Dónde se dejó',
    destino: 'Dónde lo recibes',
    retiro: 'Lo retiras en el punto de retiro que eligió la empresa.',
    confirmada: 'Ubicación confirmada',
    pendiente: 'Confirma el punto exacto para que el conductor llegue directo a tu puerta.',
    sinPunto: 'Solo con la dirección escrita',
    confirmar: 'Confirmar mi ubicación',
    cambiar: 'Cambiar la ubicación',
    yaSalio: 'Ya va en camino: la ubicación ya no se cambia.',
    guardado: 'Listo: el conductor llega a ese punto.',
    contacto: 'Habla con tu conductor',
    contactoAyuda: 'Escríbele o llámalo por la app, sin compartir tu número.',
    chatTitulo: 'Mensajes con tu conductor',
    chatCerrado: 'El chat se cierra cuando el paquete se entrega.',
    otros: (n: number) =>
      n === 1 ? '1 paquete más en este envío' : `${n} paquetes más en este envío`,
    noEncontrado: 'No encontramos ese paquete en tu cuenta.',
    reintentar: 'Volver a intentar',
    misPaquetes: 'Ver mis paquetes',
    publico:
      'Este paquete no está a tu nombre: ves su recorrido y te avisamos en cada paso. Si es tuyo, la empresa tiene que enviarlo a tu celular o tu correo.',
  },
  en: {
    titulo: 'Your package',
    de: 'From',
    guia: 'Tracking number',
    llega: (h: string) => `Arrives today around ${h}`,
    llegaDia: (d: string) => `Arrives ${d}`,
    paradasAntes: (n: number) =>
      n === 1 ? '1 delivery before yours' : `${n} deliveries before yours`,
    conductor: 'Your driver',
    elConductor: 'The driver',
    tuCasa: 'Your home',
    elCentro: 'The hub',
    sinSenal: 'Waiting for the driver’s signal.',
    actualizado: (m: number) =>
      m < 1 ? 'Location from a moment ago' : `Location from ${m} min ago`,
    recorrido: 'Package journey',
    entregado: 'Delivered',
    fotoEntrega: 'Delivery photo',
    dejadoEn: 'Where it was left',
    destino: 'Where you receive it',
    retiro: 'You pick it up at the pickup point the company chose.',
    confirmada: 'Location confirmed',
    pendiente: 'Confirm the exact spot so the driver comes straight to your door.',
    sinPunto: 'Written address only',
    confirmar: 'Confirm my location',
    cambiar: 'Change location',
    yaSalio: 'It’s on its way: the location can no longer change.',
    guardado: 'Done: the driver will come to that spot.',
    contacto: 'Talk to your driver',
    contactoAyuda: 'Message or call through the app, without sharing your number.',
    chatTitulo: 'Messages with your driver',
    chatCerrado: 'The chat closes once the package is delivered.',
    otros: (n: number) =>
      n === 1 ? '1 more package in this shipment' : `${n} more packages in this shipment`,
    noEncontrado: 'We couldn’t find that package in your account.',
    reintentar: 'Try again',
    misPaquetes: 'See my packages',
    publico:
      'This package isn’t in your name: you see its journey and we’ll notify you at every step. If it’s yours, the company has to send it to your phone or email.',
  },
};

type Paso = LineaComprador['pasos'][number] & { titulo: string };
type Linea = Omit<LineaComprador, 'pasos'> & { pasos: Paso[] };
type Ficha = {
  envioId: string;
  empresa: string;
  codigo: string | null;
  codigos: string[];
  descripcion: string | null;
  estadoPaquete: string;
  final: boolean;
  fotoProducto: boolean;
  titulo: string | null;
  linea: Linea;
  llegadaEstimada: string | null;
  paradasAntes: number | null;
  conductor: {
    nombre: string;
    vehiculo: string | null;
    placa: string | null;
    ubicacion: { lat: number; lng: number; actualizadoEn: string } | null;
  } | null;
  entrega: { lugar: string | null; entregadoEn: string | null; foto: boolean } | null;
  destino: {
    direccion: string;
    referencias: string;
    punto: Punto | null;
    ubicacion: string;
    puedeCambiar: boolean;
    referenciasObligatorias: boolean;
    seRetira: boolean;
  };
  contacto: {
    abierto: boolean;
    noLeidos: number;
    ultimo: { texto: string; en: string; mio: boolean } | null;
    llamada: LlamadaAppDelViaje;
  };
};
type Publico = {
  codigo: string;
  empresa: string;
  estadoPaquete: string;
  linea: Linea;
  llegadaEstimada: string | null;
  paradasAntes: number | null;
};

const fechaBase = (s: string) => new Date(`${s.replace(' ', 'T')}${s.endsWith('Z') ? '' : 'Z'}`);

/**
 * C-FLEX-COMPRADOR (21 dic 2026, orden de Richard): la ficha del paquete para quien lo recibe, como
 * Amazon, DHL o Mercado Libre. Foto del producto, la empresa, la línea de tiempo completa (de China a
 * tu puerta), la llegada estimada, el conductor en el mapa cuando ya está cerca, la foto de la
 * entrega, la ubicación con el pin (C-FLEX-UBICACION) y el chat y la llamada por la app sin números.
 * Se abre con el id del envío o con el número de seguimiento (el enlace del SMS o la etiqueta).
 * Todos los países.
 */
function FichaPaquete() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, idioma } = useSesion();
  const t = enIdioma(T, idioma);
  const tc = textosComida(idioma);
  // El número de guía (DVX…) o el id del envío, que conserva sus guiones.
  const leido = leerIdPaquete(String(id ?? ''));
  const esCodigo = 'codigo' in leido;
  const clave = 'codigo' in leido ? leido.codigo : '';
  const [envioId, setEnvioId] = useState<string | null>('envioId' in leido ? leido.envioId : null);
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [publico, setPublico] = useState<Publico | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [verChat, setVerChat] = useState(false);
  const [marcando, setMarcando] = useState(false);
  // La hora de la última lectura: para decir hace cuánto se vio al conductor (sin Date.now al dibujar).
  const [cargadoEn, setCargadoEn] = useState(0);

  // Con el número de seguimiento: se sigue (avisos) y, si es suyo, se abre su ficha completa.
  useEffect(() => {
    if (!esCodigo) return;
    const codigo = clave;
    let vivo = true;
    api
      .pedir('POST', '/datos/v1/flex/mis-paquetes/seguir', { codigo })
      .catch(() => undefined)
      .then(() =>
        api.pedir<{ envioId: string | null; publico: Publico | null }>(
          'GET',
          `/datos/v1/flex/comprador/codigo/${codigo}`,
        ),
      )
      .then((r) => {
        if (!vivo) return;
        if (r.envioId) setEnvioId(r.envioId);
        else setPublico(r.publico);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : t.noEncontrado);
      });
    return () => {
      vivo = false;
    };
  }, [api, clave, esCodigo, t.noEncontrado]);

  const cargar = useCallback(async () => {
    if (!envioId) return;
    try {
      const r = await api.pedir<{ paquete: Ficha }>(
        'GET',
        `/datos/v1/flex/comprador/envios/${envioId}`,
      );
      setFicha(r.paquete);
      setCargadoEn(Date.now());
      setError('');
    } catch (x) {
      if (x instanceof ErrorApi && x.estado === 404) setError(t.noEncontrado);
      else if (!ficha) setError(x instanceof ErrorApi ? x.message : String(x));
      return false;
    }
  }, [api, envioId, ficha, t.noEncontrado]);
  // En camino se refresca cada 10 s (el mapa y el chat); ya entregado, no hace falta.
  useSondeo(cargar, ficha?.contacto.abierto ? 10_000 : 30_000, Boolean(envioId) && !ficha?.final);

  const fotoProducto = useFotoPrivada(
    ficha?.fotoProducto ? `/datos/v1/flex/comprador/envios/${ficha.envioId}/foto/producto` : null,
  );
  const fotoEntrega = useFotoPrivada(
    ficha?.entrega?.foto ? `/datos/v1/flex/comprador/envios/${ficha.envioId}/foto/entrega` : null,
  );

  async function guardarPunto(punto: Punto, refs: string, direccion?: string) {
    if (!ficha) return;
    setError('');
    setAviso('');
    try {
      await api.pedir('POST', `/datos/v1/flex/mis-paquetes/${ficha.envioId}/ubicacion`, {
        ...punto,
        referencias: refs,
        ...(direccion ? { direccion } : {}),
      });
      setAviso(t.guardado);
      void cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  const volver = () => (router.canGoBack() ? router.back() : router.replace('/packages'));
  const linea = ficha?.linea ?? publico?.linea ?? null;
  const llegada = ficha?.llegadaEstimada ?? publico?.llegadaEstimada ?? null;
  const antes = ficha ? ficha.paradasAntes : (publico?.paradasAntes ?? null);
  const final = ficha?.final ?? false;
  const conductor = ficha?.conductor ?? null;
  const minutosUbicacion = conductor?.ubicacion
    ? Math.max(
        0,
        Math.round((cargadoEn - fechaBase(conductor.ubicacion.actualizadoEn).getTime()) / 60_000),
      )
    : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#F6F6F6' }} edges={['top', 'left', 'right']}>
      <Encabezado titulo={t.titulo} alVolver={volver} etiquetaVolver={tc.volver} />
      <ScrollView
        testID="ficha-paquete"
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 40,
          width: '100%',
          maxWidth: ANCHO_MAX,
          alignSelf: 'center',
          gap: 12,
        }}
      >
        {error && !ficha && !publico ? (
          <Tarjeta>
            <View style={{ gap: 10 }}>
              <Text accessibilityRole="alert" style={{ color: C.secundario, fontWeight: '700' }}>
                {error}
              </Text>
              <Boton texto={t.misPaquetes} logistica alTocar={() => router.replace('/packages')} />
            </View>
          </Tarjeta>
        ) : !ficha && !publico ? (
          <ActivityIndicator color={MARCA.colores.logistica} style={{ marginTop: 40 }} />
        ) : null}

        {ficha || publico ? (
          <Tarjeta>
            <View testID="ficha-paquete-cabecera" style={{ gap: 10 }}>
              {fotoProducto ? (
                <Image
                  testID="ficha-paquete-foto"
                  source={{ uri: fotoProducto }}
                  accessibilityLabel={ficha?.descripcion ?? t.titulo}
                  style={{
                    width: '100%',
                    aspectRatio: 4 / 3,
                    borderRadius: 12,
                    backgroundColor: '#EEE',
                  }}
                  resizeMode="cover"
                />
              ) : null}
              <Text style={{ color: '#666B73', fontWeight: '700' }}>
                {t.de} {ficha?.empresa ?? publico?.empresa}
              </Text>
              {ficha?.descripcion ? (
                <Text style={{ color: C.secundario, fontSize: 15 }}>{ficha.descripcion}</Text>
              ) : null}
              <Text
                testID="ficha-paquete-titulo"
                style={{
                  fontSize: 24,
                  fontWeight: '700',
                  color: linea?.problema ? C.secundario : MARCA.colores.logisticaTexto,
                }}
              >
                {linea?.problema
                  ? textoProblema(linea.problema.tipo as ProblemaComprador, idioma)
                  : (ficha?.titulo ?? tituloActual(linea))}
              </Text>
              {!final && llegada ? (
                <Text
                  testID="ficha-paquete-llegada"
                  style={{ color: C.exito, fontWeight: '700', fontSize: 16 }}
                >
                  {textoLlegada(llegada, idioma, t)}
                </Text>
              ) : null}
              {/* Con 0 paradas antes el título ya dice «Eres la próxima parada». */}
              {!final && antes != null && antes > 0 ? (
                <Text style={{ color: MARCA.colores.logistica, fontWeight: '700' }}>
                  {t.paradasAntes(antes)}
                </Text>
              ) : null}
              <Text selectable style={{ color: '#666B73' }}>
                {t.guia}: {ficha?.codigo ?? publico?.codigo}
              </Text>
              {ficha && ficha.codigos.length > 1 ? (
                <Text style={{ color: '#666B73' }}>{t.otros(ficha.codigos.length - 1)}</Text>
              ) : null}
            </View>
          </Tarjeta>
        ) : null}

        {publico ? (
          <Tarjeta>
            <Text style={{ color: '#666B73' }}>{t.publico}</Text>
          </Tarjeta>
        ) : null}

        {/* El conductor en el mapa cuando ya viene (pocas paradas antes y señal fresca). */}
        {ficha && conductor && !final ? (
          <Tarjeta>
            <View testID="ficha-paquete-conductor" style={{ gap: 8 }}>
              <Text style={{ fontWeight: '700', fontSize: 17, color: C.secundario }}>
                {t.conductor}: {conductor.nombre}
              </Text>
              {conductor.vehiculo || conductor.placa ? (
                <Text style={{ color: '#666B73' }}>
                  {[conductor.vehiculo, conductor.placa].filter(Boolean).join(' · ')}
                </Text>
              ) : null}
              {conductor.ubicacion ? (
                <View style={{ borderRadius: 18, overflow: 'hidden' }}>
                  <MapaEntrega
                    restaurante={null}
                    casa={ficha.destino.punto}
                    repartidor={{ lat: conductor.ubicacion.lat, lng: conductor.ubicacion.lng }}
                    nombreRepartidor={conductor.nombre}
                    etiquetas={{
                      restaurante: t.elCentro,
                      casa: t.tuCasa,
                      repartidor: t.elConductor,
                    }}
                    sinSenal={(minutosUbicacion ?? 0) > 3}
                    direccion={ficha.destino.direccion}
                  />
                </View>
              ) : null}
              {minutosUbicacion != null ? (
                <Text style={{ color: '#666B73', fontSize: 13, textAlign: 'center' }}>
                  {minutosUbicacion > 3 ? t.sinSenal : t.actualizado(minutosUbicacion)}
                </Text>
              ) : null}
            </View>
          </Tarjeta>
        ) : null}

        {/* Chat y llamada por la app, sin números: solo con la ruta en la calle y tu parada pendiente. */}
        {ficha?.contacto.abierto ? (
          <Tarjeta>
            <View testID="ficha-paquete-contacto" style={{ gap: 10 }}>
              <Text style={{ fontWeight: '700', fontSize: 17, color: C.secundario }}>
                {t.contacto}
              </Text>
              <Text style={{ color: '#666B73' }}>{t.contactoAyuda}</Text>
              <TarjetaChatViaje
                idioma={idioma}
                sinLeer={ficha.contacto.noLeidos}
                ultimo={
                  ficha.contacto.ultimo
                    ? { ...ficha.contacto.ultimo, nombre: conductor?.nombre ?? t.elConductor }
                    : null
                }
                abierto={verChat}
                alTocar={() => setVerChat((x) => !x)}
              />
              {verChat ? (
                <ChatPedido
                  pedidoId={ficha.envioId}
                  ruta={`/datos/v1/flex/comprador/envios/${ficha.envioId}`}
                  titulo={t.chatTitulo}
                  cerrado={t.chatCerrado}
                  nombreOtro={conductor?.nombre}
                />
              ) : null}
              <LlamadaPorApp
                viajeId={ficha.envioId}
                ruta={`/datos/v1/flex/comprador/envios/${ficha.envioId}/llamada-app`}
                llamada={ficha.contacto.llamada}
                soy="cliente"
                nombreOtro={conductor?.nombre ?? null}
                idioma={idioma}
                alCambiar={() => void cargar()}
              />
            </View>
          </Tarjeta>
        ) : null}

        {/* La entrega: foto y dónde quedó (prueba de entrega, como Amazon). */}
        {ficha?.entrega ? (
          <Tarjeta>
            <View testID="ficha-paquete-entrega" style={{ gap: 8 }}>
              <Text style={{ fontWeight: '700', fontSize: 17, color: C.exito }}>
                {t.entregado}
                {ficha.entrega.entregadoEn
                  ? ` · ${fechaCorta(ficha.entrega.entregadoEn, idioma)}`
                  : ''}
              </Text>
              {ficha.entrega.lugar ? (
                <Text style={{ color: C.secundario }}>
                  {t.dejadoEn}: {ficha.entrega.lugar}
                </Text>
              ) : null}
              {fotoEntrega ? (
                <Image
                  testID="ficha-paquete-foto-entrega"
                  source={{ uri: fotoEntrega }}
                  accessibilityLabel={t.fotoEntrega}
                  style={{
                    width: '100%',
                    aspectRatio: 3 / 4,
                    borderRadius: 12,
                    backgroundColor: '#EEE',
                  }}
                  resizeMode="cover"
                />
              ) : null}
            </View>
          </Tarjeta>
        ) : null}

        {/* La línea de tiempo completa, con el color de logística. */}
        {linea ? (
          <Tarjeta>
            <View testID="ficha-paquete-linea" style={{ gap: 2 }}>
              <Text
                style={{ fontWeight: '700', fontSize: 17, color: C.secundario, marginBottom: 8 }}
              >
                {t.recorrido}
              </Text>
              {linea.pasos.map((p, i) => (
                <PasoLinea
                  key={p.etapa}
                  paso={p}
                  ultimo={i === linea.pasos.length - 1}
                  idioma={idioma}
                />
              ))}
            </View>
          </Tarjeta>
        ) : null}

        {/* Dónde lo recibe: el pin exacto (C-FLEX-UBICACION), sin el enlace de WhatsApp. */}
        {ficha && !final ? (
          <Tarjeta>
            <View testID="ficha-paquete-destino" style={{ gap: 6 }}>
              <Text style={{ fontWeight: '700', fontSize: 17, color: C.secundario }}>
                {t.destino}
              </Text>
              {ficha.destino.seRetira ? (
                <Text style={{ color: '#666B73' }}>{t.retiro}</Text>
              ) : (
                <>
                  <Text style={{ color: C.secundario }}>{ficha.destino.direccion}</Text>
                  {ficha.destino.referencias ? (
                    <Text style={{ color: '#666B73' }}>{ficha.destino.referencias}</Text>
                  ) : null}
                  <Text
                    style={{
                      fontWeight: '700',
                      color: ficha.destino.ubicacion === 'confirmada' ? C.exito : C.secundario,
                    }}
                  >
                    {ficha.destino.ubicacion === 'confirmada'
                      ? t.confirmada
                      : ficha.destino.ubicacion === 'pendiente'
                        ? t.pendiente
                        : t.sinPunto}
                  </Text>
                  {ficha.destino.puedeCambiar ? (
                    <Boton
                      texto={ficha.destino.ubicacion === 'confirmada' ? t.cambiar : t.confirmar}
                      tipo={ficha.destino.ubicacion === 'confirmada' ? 'borde' : 'principal'}
                      logistica
                      icono="location-outline"
                      testID="ficha-paquete-confirmar"
                      alTocar={() => setMarcando(true)}
                    />
                  ) : (
                    <Text style={{ color: '#666B73' }}>{t.yaSalio}</Text>
                  )}
                </>
              )}
              {aviso ? <Text style={{ color: C.exito, fontWeight: '700' }}>{aviso}</Text> : null}
              {error && ficha ? (
                <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
                  {error}
                </Text>
              ) : null}
            </View>
          </Tarjeta>
        ) : null}
      </ScrollView>
      <Modal
        visible={marcando}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setMarcando(false)}
        testID="ficha-paquete-punto"
      >
        {marcando && ficha ? (
          <PuntoExacto
            tipo="envio"
            inicial={{
              punto: ficha.destino.punto,
              direccion: ficha.destino.direccion,
              referencia: ficha.destino.referencias,
            }}
            volver={() => setMarcando(false)}
            confirmar={(c) => {
              setMarcando(false);
              void guardarPunto(c.punto, lineaReferencia(c), c.direccion);
            }}
          />
        ) : null}
      </Modal>
    </SafeAreaView>
  );
}

function tituloActual(linea: Linea | null): string {
  const actual = linea?.pasos.find((p) => p.estado === 'actual');
  return actual?.titulo ?? linea?.pasos[linea.pasos.length - 1]?.titulo ?? '';
}

function fechaCorta(s: string, idioma: string) {
  const d = fechaBase(s);
  const loc = idioma === 'en' ? 'en-US' : 'es-US';
  return `${d.toLocaleDateString(loc, { day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' })}`;
}

function textoLlegada(s: string, idioma: string, t: (typeof T)['es']) {
  const d = fechaBase(s);
  const loc = idioma === 'en' ? 'en-US' : 'es-US';
  const hoy = new Date();
  const mismoDia = d.toDateString() === hoy.toDateString();
  return mismoDia
    ? t.llega(d.toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' }))
    : t.llegaDia(d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' }));
}

/** Un paso de la línea: el punto (lleno si se cumplió), la raya hacia el siguiente y su hora. */
function PasoLinea({ paso, ultimo, idioma }: { paso: Paso; ultimo: boolean; idioma: string }) {
  const hecho = paso.estado !== 'pendiente';
  const actual = paso.estado === 'actual';
  const color = hecho ? MARCA.colores.logistica : '#C9CDD2';
  return (
    <View testID={`paso-${paso.etapa as EtapaComprador}`} style={{ flexDirection: 'row', gap: 12 }}>
      <View style={{ alignItems: 'center', width: 18 }}>
        <View
          style={{
            width: actual ? 18 : 12,
            height: actual ? 18 : 12,
            borderRadius: 9,
            marginTop: actual ? 1 : 4,
            backgroundColor: hecho ? color : '#FFFFFF',
            borderWidth: 2,
            borderColor: actual ? MARCA.colores.logisticaAccion : color,
          }}
        />
        {!ultimo ? (
          <View style={{ flex: 1, width: 2, minHeight: 22, backgroundColor: color }} />
        ) : null}
      </View>
      <View style={{ flex: 1, paddingBottom: ultimo ? 0 : 14 }}>
        <Text
          style={{
            fontWeight: actual ? '800' : '600',
            color: hecho ? MARCA.colores.logisticaTexto : '#8A9099',
            fontSize: actual ? 16 : 15,
          }}
        >
          {paso.titulo}
        </Text>
        {paso.detalle ? (
          <Text style={{ color: '#666B73', fontSize: 13 }}>{paso.detalle}</Text>
        ) : null}
        {paso.en ? (
          <Text style={{ color: '#666B73', fontSize: 13 }}>{fechaCorta(paso.en, idioma)}</Text>
        ) : null}
      </View>
    </View>
  );
}

export default conCuenta(FichaPaquete);

import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  type CotizacionViaje,
  ErrorApi,
  ONE_HISTORIAL_MAX,
  ONE_NOTA_MAX_S,
  ONE_TEXTO_MAX,
  type OneOpcion,
  type OneRespuesta,
  type OneServicio,
  paisDelCodigoZona,
  textoDistancia,
  formatearMonto,
} from '@tumbite/compartido';
import {
  C,
  COLOR,
  Icono,
  Modal,
  Text,
  almacenTelefono,
  medirViajePedido,
  useSesion,
} from '@tumbite/movil';
import { ANCHO_MAX, Encabezado, Tarjeta } from '../comida/piezas';
import { HojaAbajo } from '../inicio/HojaAbajo';
import { BotonGrande } from '../viajes/BotonGrande';
import { MetodoPago } from '../viajes/MetodoPago';
import { carreraActivaDe } from '../viajes/AvisoCarreraActiva';
import { PagoTarjeta } from '../PagoTarjeta';
import type { Cobro } from '../pagoTipos';
import { miUbicacion, ultimaUbicacionConocida, type Punto } from '../ubicacion';
import { textosOne } from './textos';
import { useNotaDeVoz } from './useNotaDeVoz';
import { callar, decir } from './voz';
import { CamilaCara } from './CamilaCara';
import { InicioCamila, type Sugerencia } from './InicioCamila';
import { PostalesViaje } from './PostalesViaje';
import type { EstadoCamila } from './camila';

/**
 * C-DIVOOX-ONE (13 dic 2026, roadmap aprobado por Richard) — todos los países; se ve solo donde el
 * equipo lo encendió. La persona dice o escribe a dónde va; Divoox One prepara la tarjeta con el precio
 * del servidor, y el viaje SOLO se pide al tocar «Confirmar viaje» (C-DIVOOX-ONE-TOQUE). «Pedir a mano»
 * está siempre a un toque.
 */
type Mensaje = { rol: 'yo' | 'one'; texto: string };
const ACEPTO = 'divoox-one-acepto-v1';
const VOZ = 'divoox-one-voz';
const METODO = 'divoox-one-metodo';
/** Intentos de enviar un mensaje con mala señal, antes de dejarlo listo para reintentar a mano. */
const INTENTOS = 3;

const clave = () => `one${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

export function PantallaOne({ servicio }: { servicio: OneServicio }) {
  const { api, idioma, usuario } = useSesion();
  const t = textosOne(idioma);
  const nombre = (usuario?.nombre ?? '').trim().split(/\s+/)[0] ?? '';
  const [acepto, setAcepto] = useState<boolean | null>(null);
  const [mensajes, setMensajes] = useState<Mensaje[]>([{ rol: 'one', texto: t.saludo }]);
  const [ultima, setUltima] = useState<OneRespuesta | null>(null);
  const [escrito, setEscrito] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [reintento, setReintento] = useState(0);
  const [pendiente, setPendiente] = useState<{ cuerpo: object; canal: string } | null>(null);
  const [voz, setVoz] = useState(true);
  // C-DIVOOX-ONE-CAMILA: mientras la voz suena, Camila «habla» en la pantalla.
  const [hablando, setHablando] = useState(false);
  const caja = useRef<null | TextInput>(null);
  const [metodo, setMetodo] = useState('efectivo');
  const [usarSaldo, setUsarSaldo] = useState(false);
  const [verPago, setVerPago] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [errorPago, setErrorPago] = useState('');
  const [cobro, setCobro] = useState<(Cobro & { viajeId: string }) | null>(null);
  const ubicacion = useRef<Punto | null>(null);
  const scroll = useRef<ScrollView>(null);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    void (async () => {
      const [a, v, m] = await Promise.all([
        almacenTelefono.leer(ACEPTO),
        almacenTelefono.leer(VOZ),
        almacenTelefono.leer(METODO),
      ]);
      if (!vivo.current) return;
      setAcepto(a === '1');
      setVoz(v !== '0');
      if (m) setMetodo(m);
      ubicacion.current = (await ultimaUbicacionConocida()) ?? (await miUbicacion());
    })();
    return () => {
      vivo.current = false;
      callar();
    };
  }, []);

  const hablar = (texto: string) => {
    if (voz && texto)
      decir(texto, idioma, {
        alEmpezar: () => {
          if (vivo.current) setHablando(true);
        },
        alTerminar: () => {
          if (vivo.current) setHablando(false);
        },
      });
  };

  const responder = (r: OneRespuesta) => {
    setUltima(r);
    setMensajes((ms) => [...ms, { rol: 'one', texto: r.texto }]);
    hablar(r.texto);
    if (r.tarjeta) {
      const metodos = (r.tarjeta.cotizacion.metodosPago as string[] | undefined) ?? ['efectivo'];
      setMetodo((m) => (metodos.includes(m) ? m : (metodos[0] ?? 'efectivo')));
      setUsarSaldo(false);
      setErrorPago('');
    }
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  };

  const mandar = async (cuerpo: object, canal: string) => {
    setEnviando(true);
    setPendiente(null);
    for (let i = 1; i <= INTENTOS; i++) {
      try {
        const u = ubicacion.current;
        const r = await api.pedir<OneRespuesta>('POST', '/datos/one/mensaje', {
          ...cuerpo,
          canal,
          ...(u ? { ubicacion: { lat: u.lat, lng: u.lng } } : {}),
        });
        if (!vivo.current) return;
        setReintento(0);
        setEnviando(false);
        responder(r);
        return;
      } catch (x) {
        const sinRed = x instanceof ErrorApi ? x.sinConexion : true;
        if (!sinRed) {
          setEnviando(false);
          setReintento(0);
          responder({ texto: x instanceof ErrorApi ? x.message : t.noSeEnvio });
          return;
        }
        setReintento(i);
        await new Promise((ok) => setTimeout(ok, 1500 * i));
        if (!vivo.current) return;
      }
    }
    // Sin señal: el mensaje queda listo para reintentar y escribir sigue disponible.
    setEnviando(false);
    setReintento(0);
    setPendiente({ cuerpo, canal });
  };

  const enviarTexto = (texto: string, canal: 'voz' | 'texto') => {
    const limpio = texto.trim().slice(0, ONE_TEXTO_MAX);
    if (!limpio || enviando) return;
    callar();
    setHablando(false);
    const historial = mensajes.slice(1).slice(-ONE_HISTORIAL_MAX);
    setMensajes((ms) => [...ms, { rol: 'yo', texto: limpio }]);
    setEscrito('');
    setUltima(null);
    void mandar({ texto: limpio, historial }, canal);
  };

  // La nota de voz: al terminar, el texto queda en la casilla para verlo y corregirlo antes de enviar.
  const nota = useNotaDeVoz(idioma, (texto) => setEscrito(texto));

  const elegir = (campo: 'origen' | 'destino', o: OneOpcion) => {
    const p = ultima?.botones?.pendiente;
    if (!p || enviando) return;
    setMensajes((ms) => [...ms, { rol: 'yo', texto: o.texto }]);
    setUltima(null);
    void mandar({ eleccion: { campo, id: o.id, texto: o.texto, pendiente: p } }, 'texto');
  };

  const tarjeta = ultima?.tarjeta ?? null;
  const cotizacion: CotizacionViaje | null = tarjeta
    ? ({ ...tarjeta.cotizacion, id: tarjeta.propuestaId } as unknown as CotizacionViaje)
    : null;

  async function confirmar(pago: {
    metodoPago: string;
    usarSaldo?: boolean;
    pagoMovilParte?: number;
  }) {
    if (!tarjeta || !cotizacion || trabajando) return;
    setTrabajando(true);
    setErrorPago('');
    try {
      const r = await api.pedir<{ viaje: { id: string }; pago?: Omit<Cobro, 'pedidoId'> }>(
        'POST',
        '/datos/one/confirmar',
        {
          propuestaId: tarjeta.propuestaId,
          metodoPago: pago.metodoPago,
          usarSaldo: pago.usarSaldo === true,
          ...(pago.pagoMovilParte ? { pagoMovilParte: pago.pagoMovilParte } : {}),
          ...(cotizacion.regalo && pago.metodoPago !== 'tarjeta'
            ? { regalo: cotizacion.regalo.codigo }
            : {}),
        },
        { cabeceras: { 'idempotency-key': clave() } },
      );
      void almacenTelefono.guardar(METODO, pago.metodoPago);
      medirViajePedido(servicio);
      setVerPago(false);
      callar();
      if (r.pago) {
        setCobro({ ...r.pago, pedidoId: r.viaje.id, viajeId: r.viaje.id });
        return;
      }
      router.replace({ pathname: '/ride', params: { servicio, viaje: r.viaje.id } });
    } catch (x) {
      const activa = carreraActivaDe(x);
      if (activa) {
        router.replace({ pathname: '/ride', params: { servicio, viaje: activa.id } });
        return;
      }
      if (x instanceof ErrorApi && x.estado === 409) {
        setVerPago(false);
        responder({ texto: t.vencio });
        return;
      }
      setErrorPago(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setTrabajando(false);
    }
  }

  const aMano = () => {
    callar();
    setHablando(false);
    nota.cancelar();
    router.replace({ pathname: '/ride', params: { servicio } });
  };

  const aceptar = async (conVoz: boolean) => {
    await almacenTelefono.guardar(ACEPTO, '1');
    setAcepto(true);
    if (conVoz) void nota.empezar();
  };

  const cambiarVoz = () => {
    const nueva = !voz;
    setVoz(nueva);
    if (!nueva) {
      callar();
      setHablando(false);
    }
    void almacenTelefono.guardar(VOZ, nueva ? '1' : '0');
  };

  const escuchando = nota.estado === 'escuchando';
  const estadoCamila: EstadoCamila = escuchando
    ? 'escuchando'
    : enviando
      ? 'pensando'
      : hablando
        ? 'hablando'
        : 'reposo';
  // El inicio a pantalla completa, hasta que la persona dice o toca algo (idea 3 de Richard).
  const inicio = mensajes.length === 1 && !enviando && !ultima && !pendiente && !reintento;
  const sugerencias: Sugerencia[] = [
    { id: 'casa', icono: 'home-outline', titulo: t.sugCasa, detalle: t.desdeAqui },
    { id: 'trabajo', icono: 'briefcase-outline', titulo: t.sugTrabajo, detalle: t.desdeAqui },
    { id: 'otro', icono: 'location-outline', titulo: t.sugOtro, detalle: t.sugOtroDetalle },
  ];
  const sugerir = (s: Sugerencia) => {
    if (s.id === 'casa') return enviarTexto(t.pideCasa(servicio), 'texto');
    if (s.id === 'trabajo') return enviarTexto(t.pideTrabajo(servicio), 'texto');
    if (acepto && nota.estado !== 'sin_voz' && !escuchando) return void nota.empezar();
    caja.current?.focus();
  };
  const ultimaDeCamila = mensajes.map((m) => m.rol).lastIndexOf('one');
  const fallo =
    nota.fallo === 'sin_permiso'
      ? t.sinPermiso
      : nota.fallo === 'sin_voz'
        ? t.sinVoz
        : nota.fallo === 'no_te_escuche'
          ? t.noTeEscuche
          : '';
  const dinero = (c: number) =>
    formatearMonto(c, String(tarjeta?.cotizacion.moneda ?? 'USD'), idioma);

  if (cobro?.clavePublica)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
        <Encabezado titulo={t.titulo} alVolver={aMano} etiquetaVolver={t.volver} />
        <View style={{ padding: 16 }}>
          <PagoTarjeta
            cobro={cobro}
            clavePublica={cobro.clavePublica}
            idioma={idioma}
            textos={{
              pagar: `${t.confirmar} ${cotizacion ? dinero(cotizacion.total) : ''}`,
              cargando: '…',
              sinFormulario: t.noSeEnvio,
              reintentar: t.reintentar,
            }}
            alPagar={() =>
              router.replace({ pathname: '/ride', params: { servicio, viaje: cobro.viajeId } })
            }
          />
        </View>
      </SafeAreaView>
    );

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: '#FFFFFF' }}
      edges={inicio ? ['bottom', 'left', 'right'] : undefined}
      testID="one-pantalla"
    >
      {inicio ? null : (
        <Encabezado
          titulo={t.titulo}
          alVolver={() => {
            callar();
            nota.cancelar();
            router.back();
          }}
          etiquetaVolver={t.volver}
          derecha={
            <Pressable
              onPress={cambiarVoz}
              accessibilityRole="button"
              accessibilityLabel={voz ? t.silenciar : t.activarVoz}
              testID="one-voz"
              hitSlop={8}
              style={{ padding: 8 }}
            >
              <Icono
                nombre={voz ? 'volume-high-outline' : 'volume-mute-outline'}
                tamano={22}
                color={C.secundario}
              />
            </Pressable>
          }
        />
      )}
      {pendiente || reintento > 0 ? (
        <View
          style={{
            backgroundColor: C.secundario,
            paddingVertical: 10,
            paddingHorizontal: 16,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
          }}
          testID="one-sin-conexion"
        >
          <Icono nombre="cloud-offline-outline" tamano={18} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', flex: 1 }}>
            {pendiente ? t.noSeEnvio : `${t.sinConexion} ${reintento}/${INTENTOS}`}
          </Text>
          {pendiente ? (
            <Pressable
              onPress={() => void mandar(pendiente.cuerpo, pendiente.canal)}
              accessibilityRole="button"
              testID="one-reintentar"
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{t.reintentar}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {inicio ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={{ paddingBottom: 16 }}
          >
            <InicioCamila
              hola={t.hola(nombre)}
              presentacion={t.soyCamila}
              dimeADonde={t.dimeADonde}
              titulo={t.titulo}
              volver={t.volver}
              pedirAMano={t.pedirAMano}
              estado={estadoCamila}
              sugerencias={sugerencias}
              alVolver={() => {
                callar();
                nota.cancelar();
                router.back();
              }}
              alPedirAMano={aMano}
              alElegir={sugerir}
              derecha={
                <Pressable
                  onPress={cambiarVoz}
                  accessibilityRole="button"
                  accessibilityLabel={voz ? t.silenciar : t.activarVoz}
                  testID="one-voz"
                  hitSlop={8}
                  style={{ padding: 8 }}
                >
                  <Icono
                    nombre={voz ? 'volume-high-outline' : 'volume-mute-outline'}
                    tamano={22}
                    color="#FFFFFF"
                  />
                </Pressable>
              }
            />
          </ScrollView>
        ) : (
          <ScrollView
            ref={scroll}
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={{
              padding: 16,
              gap: 10,
              width: '100%',
              maxWidth: ANCHO_MAX,
              alignSelf: 'center',
            }}
            keyboardShouldPersistTaps="handled"
          >
            {mensajes.map((m, i) => (
              <View
                key={`${i}-${m.rol}`}
                style={{
                  alignSelf: m.rol === 'yo' ? 'flex-end' : 'flex-start',
                  maxWidth: '88%',
                  flexDirection: 'row',
                  alignItems: 'flex-end',
                  gap: 8,
                }}
              >
                {m.rol === 'one' ? (
                  <CamilaCara
                    tamano={36}
                    mini
                    estado={i === ultimaDeCamila && !enviando ? estadoCamila : 'reposo'}
                    quieta={i !== ultimaDeCamila || enviando}
                  />
                ) : null}
                <View
                  style={{
                    flexShrink: 1,
                    backgroundColor: m.rol === 'yo' ? C.secundario : '#FDECEE',
                    borderRadius: 16,
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                  }}
                >
                  <Text style={{ color: m.rol === 'yo' ? '#FFFFFF' : C.secundario, fontSize: 16 }}>
                    {m.texto}
                  </Text>
                </View>
              </View>
            ))}
            {enviando ? (
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                testID="one-pensando"
              >
                <CamilaCara tamano={36} mini estado="pensando" />
                <Text style={{ color: COLOR.textoSuave, flexShrink: 1 }}>{t.pensando}</Text>
              </View>
            ) : null}
            {ultima?.botones ? (
              <View style={{ gap: 8 }} testID="one-botones">
                {ultima.botones.opciones.map((o) => (
                  <Pressable
                    key={o.id}
                    onPress={() => elegir(ultima.botones?.campo ?? 'destino', o)}
                    accessibilityRole="button"
                    style={({ pressed }) => ({
                      borderWidth: 1,
                      borderColor: '#2a2a2a',
                      borderRadius: 14,
                      padding: 14,
                      backgroundColor: pressed ? '#F6F6F6' : '#FFFFFF',
                    })}
                  >
                    <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>
                      {o.texto}
                    </Text>
                    {o.detalle ? (
                      <Text style={{ color: COLOR.textoSuave, fontSize: 14 }}>{o.detalle}</Text>
                    ) : null}
                  </Pressable>
                ))}
                <Pressable
                  onPress={() => {
                    setUltima(null);
                    responder({ texto: t.otroLugarTexto });
                  }}
                  accessibilityRole="button"
                  style={{ padding: 12 }}
                >
                  <Text style={{ color: C.primario, fontWeight: '700' }}>{t.otroLugar}</Text>
                </Pressable>
              </View>
            ) : null}
            {ultima?.falta ? (
              <BotonGrande
                texto={ultima.falta === 'casa' ? t.guardarCasa : t.guardarTrabajo}
                alTocar={aMano}
                testID="one-guardar-lugar"
              />
            ) : null}
            {tarjeta && cotizacion ? (
              <PostalesViaje
                servicio={tarjeta.servicio === 'carro' ? 'carro' : 'moto'}
                precio={dinero(cotizacion.total)}
                textoRuta={`${t.tuRuta} · ${Math.max(1, Math.round(Number(cotizacion.duracionS ?? 0) / 60))} ${t.minutos}`}
                textoVehiculo={tarjeta.servicio === 'carro' ? t.tuCarro : t.tuMoto}
              />
            ) : null}
            {tarjeta && cotizacion ? (
              <Tarjeta>
                <View style={{ gap: 12 }} testID="one-tarjeta">
                  <Text style={{ fontWeight: '700', fontSize: 18, color: C.secundario }}>
                    {t.tuViaje}
                  </Text>
                  <View style={{ gap: 6 }}>
                    <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>{t.desde}</Text>
                    <Text style={{ fontWeight: '700', fontSize: 16 }} numberOfLines={2}>
                      {tarjeta.origen.nombre}
                    </Text>
                    <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>{t.hasta}</Text>
                    <Text style={{ fontWeight: '700', fontSize: 16 }} numberOfLines={2}>
                      {tarjeta.destino.nombre}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'flex-end',
                    }}
                  >
                    <Text style={{ color: C.secundario, flex: 1 }}>
                      {tarjeta.servicio === 'carro' ? t.carro : t.moto} ·{' '}
                      {textoDistancia(
                        Number(cotizacion.distanciaM ?? 0) / 1000,
                        idioma,
                        paisDelCodigoZona(cotizacion.zona?.id),
                      )}{' '}
                      · {Math.max(1, Math.round(Number(cotizacion.duracionS ?? 0) / 60))}{' '}
                      {t.minutos}
                    </Text>
                    <Text
                      style={{
                        fontWeight: '700',
                        fontSize: 22,
                        color: C.secundario,
                        flexShrink: 0,
                      }}
                      testID="one-total"
                    >
                      {dinero(cotizacion.total)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setVerPago(true)}
                    accessibilityRole="button"
                    testID="one-cambiar-pago"
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                  >
                    <Icono nombre="cash-outline" tamano={18} color={C.secundario} />
                    <Text style={{ flex: 1, color: C.secundario }}>
                      {new Map<string, string>(Object.entries(t.metodos)).get(metodo) ?? metodo}
                    </Text>
                    <Text style={{ color: C.primario, fontWeight: '700' }}>{t.cambiarPago}</Text>
                  </Pressable>
                  {errorPago ? <Text style={{ color: C.primario }}>{errorPago}</Text> : null}
                  <BotonGrande
                    texto={t.confirmar}
                    alTocar={() => void confirmar({ metodoPago: metodo, usarSaldo })}
                    cargando={trabajando}
                    testID="one-confirmar"
                  />
                  <Pressable
                    onPress={() => {
                      void api
                        .pedir('POST', `/datos/one/propuestas/${tarjeta.propuestaId}/cambiar`, {})
                        .catch(() => undefined);
                      setUltima(null);
                      responder({ texto: t.cambiarTexto });
                    }}
                    accessibilityRole="button"
                    testID="one-cambiar"
                    style={{ alignItems: 'center', padding: 8 }}
                  >
                    <Text style={{ color: C.secundario, fontWeight: '700' }}>{t.cambiar}</Text>
                  </Pressable>
                </View>
              </Tarjeta>
            ) : null}
          </ScrollView>
        )}
        {ultima?.apagado ? (
          <View style={{ padding: 16, gap: 8 }} testID="one-apagado">
            <BotonGrande texto={t.pedirAMano} alTocar={aMano} testID="one-a-mano-grande" />
          </View>
        ) : (
          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: '#E6E7EA',
              padding: 12,
              gap: 8,
              width: '100%',
              maxWidth: ANCHO_MAX,
              alignSelf: 'center',
            }}
          >
            {escuchando ? (
              <Text style={{ color: C.secundario, fontWeight: '700' }} testID="one-escuchando">
                {t.teEscucho} 0:{String(nota.segundos).padStart(2, '0')} / 0:{ONE_NOTA_MAX_S} ·{' '}
                {nota.parcial || t.tocaParaEnviar}
              </Text>
            ) : fallo ? (
              <Text style={{ color: COLOR.textoSuave }}>{fallo}</Text>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <TextInput
                ref={caja}
                value={escrito}
                onChangeText={(x) => setEscrito(x.slice(0, ONE_TEXTO_MAX))}
                placeholder={t.escribe}
                placeholderTextColor={COLOR.textoSuave}
                multiline
                accessibilityLabel={t.escribe}
                testID="one-escribir"
                style={{
                  flex: 1,
                  minHeight: 48,
                  maxHeight: 120,
                  borderWidth: 1,
                  borderColor: '#2a2a2a',
                  borderRadius: 14,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  fontSize: 16,
                  color: C.secundario,
                }}
              />
              {escrito.trim() ? (
                <Pressable
                  onPress={() => enviarTexto(escrito, 'texto')}
                  accessibilityRole="button"
                  accessibilityLabel={t.enviar}
                  testID="one-enviar"
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 24,
                    backgroundColor: C.secundario,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icono nombre="arrow-up" tamano={22} color="#FFFFFF" />
                </Pressable>
              ) : nota.estado !== 'sin_voz' ? (
                <Pressable
                  onPress={() => (escuchando ? nota.parar() : void nota.empezar())}
                  accessibilityRole="button"
                  accessibilityLabel={escuchando ? t.parar : t.grabar}
                  testID="one-microfono"
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 24,
                    backgroundColor: C.primario,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icono nombre={escuchando ? 'stop' : 'mic'} tamano={22} color="#FFFFFF" />
                </Pressable>
              ) : null}
            </View>
            {inicio ? (
              <Text
                style={{ alignSelf: 'center', color: COLOR.textoSuave, fontSize: 13, padding: 6 }}
              >
                {nota.estado === 'sin_voz' ? t.escribe : t.tocaMicrofono}
              </Text>
            ) : (
              <Pressable
                onPress={aMano}
                accessibilityRole="button"
                testID="one-a-mano"
                style={{ alignSelf: 'center', padding: 6 }}
              >
                <Text
                  style={{
                    color: C.secundario,
                    fontWeight: '700',
                    textDecorationLine: 'underline',
                  }}
                >
                  {t.pedirAMano}
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </KeyboardAvoidingView>
      <HojaAbajo
        visible={acepto === false}
        alCerrar={aMano}
        titulo={t.permisoTitulo}
        testID="one-permiso"
      >
        <View style={{ gap: 12 }}>
          {t.permisoPuntos.map((p) => (
            <View key={p} style={{ flexDirection: 'row', gap: 10 }}>
              <Icono nombre="checkmark-circle" tamano={20} color={C.exito} />
              <Text style={{ flex: 1, fontSize: 15, color: C.secundario }}>{p}</Text>
            </View>
          ))}
          <BotonGrande texto={t.aceptar} alTocar={() => void aceptar(true)} testID="one-aceptar" />
          <Pressable
            onPress={() => void aceptar(false)}
            accessibilityRole="button"
            testID="one-prefiero-escribir"
            style={{ alignItems: 'center', padding: 10 }}
          >
            <Text style={{ color: C.secundario, fontWeight: '700' }}>{t.prefieroEscribir}</Text>
          </Pressable>
        </View>
      </HojaAbajo>
      <Modal
        visible={verPago}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setVerPago(false)}
      >
        {verPago && cotizacion ? (
          <MetodoPago
            cotizacion={cotizacion}
            idioma={idioma}
            metodo={metodo}
            cambiarMetodo={(m) => setMetodo(m)}
            usarSaldo={usarSaldo}
            cambiarUsarSaldo={setUsarSaldo}
            reserva={false}
            textoBoton={t.confirmar}
            trabajando={trabajando}
            error={errorPago}
            alSolicitar={(pago) => void confirmar(pago)}
            volver={() => setVerPago(false)}
          />
        ) : null}
      </Modal>
    </SafeAreaView>
  );
}

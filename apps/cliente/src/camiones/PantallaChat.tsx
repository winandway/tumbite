import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import {
  AVISO_CELULAR,
  type AcuerdoDeCamion,
  ErrorApi,
  LARGO_MENSAJE,
  LINEA_RESPALDO,
  type MensajeDeCamion,
  useBorrador,
} from '@tumbite/compartido';
import {
  Boton,
  BotonReportar,
  COLOR,
  Campo,
  ESPACIO,
  Icono,
  LETRA,
  MARGEN,
  MenuBloquear,
  RADIO,
  Text,
  alSalirTelefono,
  almacenTelefono,
  useSesion,
  useSondeo,
} from '@tumbite/movil';
import { ANCHO_MAX, Encabezado } from '../comida/piezas';
import { Caja, EstadoDeCarga, volverDeCamiones } from './Armazon';
import { ResumenAcuerdo } from './piezas';
import { textosCamiones } from './textos';

type Chat = {
  mensajes: MensajeDeCamion[];
  acuerdo: AcuerdoDeCamion | null;
  bloqueaste?: boolean;
  puedenLlamarse?: boolean;
};

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard) — Venezuela, visible desde cualquier país.
 * El chat del cliente con un conductor. Arriba, fija y discreta, la línea del respaldo. Debajo de un
 * mensaje con un celular, el aviso amarillo: informa y no frena nada. Cuando el conductor manda su
 * tarjeta de acuerdo, el cliente la acepta con un toque («Aceptar precio») o le pide un cambio.
 * C-CAMIONES-DISENO-APROBADO: pantalla `chat` de la demostración.
 */
export function PantallaChat() {
  const { api, idioma, usuario } = useSesion();
  const t = textosCamiones(idioma);
  const {
    carga,
    conductor,
    nombre: nombreRuta,
    camion: camionRuta,
  } = useLocalSearchParams<{
    carga: string;
    conductor: string;
    nombre?: string;
    camion?: string;
  }>();
  const ruta = `/datos/camiones/cargas/${carga}/chat/${conductor}`;
  const [chat, setChat] = useState<Chat | null>(null);
  const [fallo, setFallo] = useState(false);
  const [noEsta, setNoEsta] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState('');
  const [pidiendo, setPidiendo] = useState(false);
  const lista = useRef<ScrollView>(null);
  const cuantos = useRef(0);
  const b = useBorrador({
    formulario: `camiones-chat-${carga}-${conductor}`,
    cuenta: usuario?.id,
    inicial: { texto: '' },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });

  // C-CAMIONES-SEGUIR-LA-CARGA: el cambio que pide tampoco se pierde si sale de la pantalla.
  const cambio = useBorrador({
    formulario: `camiones-cambio-${carga}-${conductor}`,
    cuenta: usuario?.id,
    inicial: { nota: '' },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const { nota } = cambio.valores;

  const cargar = useCallback(async () => {
    try {
      setChat(await api.pedir<Chat>('GET', ruta));
      setFallo(false);
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 404) setNoEsta(e.message);
      else setFallo(true);
      return false;
    }
  }, [api, ruta]);
  useSondeo(cargar, 5_000, !noEsta);

  async function enviar() {
    const texto = b.valores.texto.trim();
    if (!texto || ocupado) return;
    setOcupado('enviar');
    setError('');
    try {
      const { mensaje } = await api.pedir<{ mensaje: MensajeDeCamion }>('POST', ruta, { texto });
      await b.limpiar();
      setChat((c) =>
        c && !c.mensajes.some((m) => m.id === mensaje.id)
          ? { ...c, mensajes: [...c.mensajes, mensaje] }
          : c,
      );
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : t.sinRed);
    } finally {
      setOcupado('');
    }
  }

  async function conAcuerdo(clave: 'aceptar' | 'pedir-cambio', cuerpo: object = {}) {
    const a = chat?.acuerdo;
    if (!a || ocupado) return;
    setOcupado(clave);
    setError('');
    try {
      await api.pedir('POST', `/datos/camiones/acuerdos/${a.id}/${clave}`, cuerpo);
      setPidiendo(false);
      await cambio.limpiar();
      if (clave === 'aceptar') router.dismissTo(`/haul/${carga}`);
      else await cargar();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : t.sinRed);
    } finally {
      setOcupado('');
    }
  }

  const a = chat?.acuerdo ?? null;
  const nombre = a?.conductor ?? nombreRuta ?? '';
  const aviso = idioma === 'en' ? AVISO_CELULAR.en : AVISO_CELULAR.es;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLOR.fondo }} testID="pantalla-chat-camion">
      <Encabezado
        titulo={[nombre, a?.camion || camionRuta].filter(Boolean).join(' · ') || t.titulo}
        alVolver={() => volverDeCamiones()}
        etiquetaVolver={t.volver}
      />
      <View
        style={{
          backgroundColor: COLOR.superficie,
          borderBottomWidth: 1,
          borderBottomColor: COLOR.borde,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 16,
            paddingVertical: 8,
            width: '100%',
            maxWidth: ANCHO_MAX,
            alignSelf: 'center',
          }}
        >
          <Icono nombre="shield-checkmark-outline" tamano={16} color={COLOR.exito} />
          <Text style={[LETRA.pequeno, { flex: 1 }]} testID="camiones-respaldo">
            {idioma === 'en' ? LINEA_RESPALDO.en : LINEA_RESPALDO.es}
          </Text>
          {chat ? (
            <MenuBloquear
              rutaBloqueo={ruta}
              ayudaBloqueo="camiones"
              nombre={nombre}
              bloqueaste={chat.bloqueaste === true}
              alBloquear={() => void cargar()}
            />
          ) : null}
        </View>
      </View>
      <ScrollView
        ref={lista}
        style={{ flex: 1 }}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        onContentSizeChange={() => {
          // Baja solo cuando llega un mensaje: leer lo de arriba no se interrumpe.
          const n = chat?.mensajes.length ?? 0;
          if (n === cuantos.current) return;
          cuantos.current = n;
          lista.current?.scrollToEnd({ animated: true });
        }}
        contentContainerStyle={{
          paddingHorizontal: MARGEN.pantalla,
          paddingVertical: ESPACIO.l,
          width: '100%',
          maxWidth: ANCHO_MAX,
          alignSelf: 'center',
          gap: 10,
        }}
      >
        {noEsta ? (
          <Text style={LETRA.cuerpo}>{noEsta}</Text>
        ) : !chat ? (
          <EstadoDeCarga idioma={idioma} fallo={fallo} reintentar={() => void cargar()} />
        ) : (
          <>
            {!chat.mensajes.length && !a ? (
              <Text style={LETRA.secundario} testID="camiones-chat-vacio">
                {t.sinMensajes}
              </Text>
            ) : null}
            <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
              {chat.mensajes.map((m) => {
                const mio = m.de === 'cliente';
                return (
                  <View key={m.id} style={{ gap: 8 }}>
                    <View
                      testID={`camiones-mensaje-${m.id}`}
                      style={{
                        alignSelf: mio ? 'flex-end' : 'flex-start',
                        maxWidth: '80%',
                        backgroundColor: mio ? COLOR.texto : COLOR.superficie,
                        borderRadius: 16,
                        borderBottomRightRadius: mio ? 6 : 16,
                        borderBottomLeftRadius: mio ? 16 : 6,
                        paddingHorizontal: 13,
                        paddingVertical: 9,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 14.5,
                          lineHeight: 20,
                          color: mio ? COLOR.blanco : COLOR.texto,
                        }}
                      >
                        {m.texto}
                      </Text>
                    </View>
                    {!mio ? <BotonReportar tipo="mensaje_camion" id={m.id} /> : null}
                    {m.avisoCelular ? (
                      <View
                        testID={`camiones-aviso-celular-${m.id}`}
                        accessibilityRole="text"
                        style={{
                          backgroundColor: COLOR.avisoSuave,
                          borderRadius: RADIO.m,
                          paddingVertical: 10,
                          paddingHorizontal: 12,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 13,
                            lineHeight: 18,
                            fontWeight: '700',
                            color: COLOR.aviso,
                          }}
                        >
                          {aviso.titulo}
                        </Text>
                        <Text style={{ fontSize: 13, lineHeight: 18, color: COLOR.aviso }}>
                          {aviso.cuerpo}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>

            {a && (a.estado === 'propuesto' || a.estado === 'cambio_pedido') ? (
              <Caja testID="camiones-acuerdo">
                <Text style={LETRA.tarjeta}>{t.acuerdoDe(a.conductor)}</Text>
                <ResumenAcuerdo acuerdo={a} idioma={idioma} suelto />
                {a.estado === 'cambio_pedido' ? (
                  <Text style={LETRA.secundario} testID="camiones-cambio-pedido">
                    {t.cambioPedido(a.conductor)}
                  </Text>
                ) : pidiendo ? (
                  <>
                    <Campo
                      etiqueta={t.queCambiar}
                      placeholder={t.queCambiarEjemplo}
                      value={nota}
                      onChangeText={(x) => cambio.cambiar('nota', x)}
                      maxLength={200}
                      multiline
                      testID="camiones-cambio-nota"
                    />
                    <Text style={LETRA.secundario}>{t.otraDireccion}</Text>
                    <Boton
                      texto={t.enviarCambio(a.conductor)}
                      cargando={ocupado === 'pedir-cambio'}
                      alTocar={() =>
                        nota.trim() ? void conAcuerdo('pedir-cambio', { nota: nota.trim() }) : null
                      }
                      testID="camiones-cambio-enviar"
                    />
                  </>
                ) : (
                  <>
                    <Boton
                      texto={t.aceptar}
                      cargando={ocupado === 'aceptar'}
                      alTocar={() => void conAcuerdo('aceptar')}
                      testID="camiones-aceptar"
                    />
                    <Pressable
                      onPress={() => setPidiendo(true)}
                      accessibilityRole="button"
                      testID="camiones-pedir-cambio"
                      style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Text style={LETRA.tarjeta}>{t.pedirCambio}</Text>
                    </Pressable>
                  </>
                )}
              </Caja>
            ) : null}
            {a?.estado === 'aceptado' ? (
              <Caja verde testID="camiones-acordado">
                <Text style={[LETRA.tarjeta, { color: COLOR.exito }]}>{t.acordado}</Text>
                <ResumenAcuerdo acuerdo={a} idioma={idioma} suelto />
                <Text style={[LETRA.secundario, { color: COLOR.texto }]}>
                  {t.acordadoSub(a.cuandoPaga, Boolean(chat?.puedenLlamarse))}
                </Text>
                <Boton
                  texto={t.verFlete}
                  alTocar={() => router.dismissTo(`/haul/${carga}`)}
                  testID="camiones-ver-flete"
                />
              </Caja>
            ) : null}
            {error ? (
              <Text style={[LETRA.secundario, { color: COLOR.error }]} accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
          </>
        )}
      </ScrollView>
      {chat && !noEsta ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: 8,
            paddingHorizontal: MARGEN.pantalla,
            paddingVertical: 8,
            borderTopWidth: 1,
            borderTopColor: COLOR.borde,
            width: '100%',
            maxWidth: ANCHO_MAX,
            alignSelf: 'center',
          }}
        >
          <TextInput
            value={b.valores.texto}
            onChangeText={(x) => b.cambiar('texto', x)}
            placeholder={t.escribe}
            placeholderTextColor={COLOR.textoSuave}
            accessibilityLabel={t.escribe}
            maxLength={LARGO_MENSAJE}
            multiline
            style={[
              LETRA.cuerpo,
              {
                flex: 1,
                minWidth: 0,
                minHeight: 46,
                maxHeight: 120,
                borderWidth: 1,
                borderColor: COLOR.bordeFuerte,
                borderRadius: RADIO.m,
                paddingHorizontal: 12,
                paddingVertical: 10,
              },
            ]}
            testID="camiones-chat-casilla"
          />
          <Pressable
            onPress={() => void enviar()}
            disabled={ocupado === 'enviar'}
            accessibilityRole="button"
            accessibilityState={{ busy: ocupado === 'enviar' }}
            testID="camiones-chat-enviar"
            style={({ pressed }) => ({
              minHeight: 46,
              justifyContent: 'center',
              paddingHorizontal: 16,
              borderRadius: RADIO.pildora,
              backgroundColor: COLOR.exito,
              opacity: pressed || ocupado === 'enviar' ? 0.7 : 1,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            })}
          >
            <Text style={[LETRA.tarjeta, { fontSize: 14, color: COLOR.blanco }]}>{t.enviar}</Text>
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

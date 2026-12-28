import { useCallback, useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import {
  AVISO_CELULAR,
  LARGO_MENSAJE,
  LINEA_RESPALDO,
  type MensajeDeCamion,
  useBorrador,
} from '@tumbite/compartido';
import {
  AnchoDriver,
  Boton,
  BotonDriver,
  CASILLA_EN_FILA,
  COLOR,
  BotonReportar,
  COLOR_TEXTO_DE_FONDO,
  DK,
  FilaConBoton,
  Icono,
  LETRA,
  MenuBloquear,
  Text,
  alSalirTelefono,
  almacenTelefono,
  e,
  useSesion,
  useSondeo,
} from '@tumbite/movil';
import { FormularioAcuerdo } from './FormularioAcuerdo';
import { type RespuestaChat, acuerdoInicial, cargaConPeso, diaLargo } from './logica';
import { AvisoSuave, type Fallo, LineaFallo, falloDe, useTextos } from './piezas';
import { CasillaSobreTeclado, EncimaDelTeclado, usePocoSitio } from './teclado';

const CADA_MS = 5_000;

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. La conversación con el cliente. Arriba, fija y discreta, la
 * línea del respaldo; debajo de un mensaje con un celular, el aviso amarillo, que no frena nada.
 */
export function ChatCarga({
  cargaId,
  miPrecio,
  moneda,
  enAcuerdo,
  alAcuerdo,
  alVerFlete,
  alRecargar,
  alCambiar,
}: {
  cargaId: string;
  miPrecio: number | null;
  /** `null` mientras no se sabe: sin moneda no se arma el acuerdo. */
  moneda: string | null;
  enAcuerdo: boolean;
  alAcuerdo: (abierto: boolean) => void;
  alVerFlete: (acuerdoId: string) => void;
  alRecargar: () => void;
  /** Algo cambió (acuerdo enviado): la lista de cargas se lee de nuevo. */
  alCambiar: () => void;
}) {
  const { api, idioma, usuario } = useSesion();
  const t = useTextos(idioma);
  const [chat, setChat] = useState<RespuestaChat | null>(null);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const [falloEnvio, setFalloEnvio] = useState<Fallo | null>(null);
  const [enviando, setEnviando] = useState(false);
  const lista = useRef<ScrollView>(null);
  const casilla = useRef<TextInput>(null);
  const pocoSitio = usePocoSitio();
  const cuantos = useRef(0);
  /** Está viendo el último mensaje: ahí se queda al abrir el teclado y al volver del acuerdo. */
  const alFinal = useRef(true);
  const ruta = `/datos/conductor/camiones/cargas/${encodeURIComponent(cargaId)}/chat`;
  const b = useBorrador({
    formulario: `camiones-chat-${cargaId}`,
    cuenta: usuario?.id,
    inicial: { texto: '' },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });

  const cargar = useCallback(async () => {
    try {
      setChat(await api.pedir<RespuestaChat>('GET', ruta));
      setFallo(null);
      return true;
    } catch (x) {
      setFallo(falloDe(x, idioma));
      return false;
    }
  }, [api, ruta, idioma]);
  useSondeo(cargar, CADA_MS);

  async function enviar() {
    const texto = b.valores.texto.trim();
    if (!texto || enviando) return;
    setEnviando(true);
    setFalloEnvio(null);
    try {
      const { mensaje } = await api.pedir<{ mensaje: MensajeDeCamion }>('POST', ruta, { texto });
      await b.limpiar();
      setChat((c) =>
        c && !c.mensajes.some((m) => m.id === mensaje.id)
          ? { ...c, mensajes: [...c.mensajes, mensaje] }
          : c,
      );
    } catch (x) {
      setFalloEnvio(falloDe(x, idioma));
    } finally {
      setEnviando(false);
    }
  }

  const a = chat?.acuerdo && chat.acuerdo.estado !== 'cancelado' ? chat.acuerdo : null;
  const monedaAcuerdo = a?.moneda ?? moneda;
  const cliente = chat?.cliente ?? '';
  const puedeAcordar =
    chat !== null &&
    !chat.bloqueaste &&
    monedaAcuerdo !== null &&
    a?.estado !== 'aceptado' &&
    chat.carga.estado === 'abierta';

  if (enAcuerdo && chat && monedaAcuerdo && puedeAcordar)
    return (
      <FormularioAcuerdo
        cargaId={cargaId}
        cliente={cliente}
        moneda={monedaAcuerdo}
        hora={chat.carga.hora}
        inicial={acuerdoInicial(chat.carga, a, miPrecio, monedaAcuerdo)}
        cambio={a?.estado === 'cambio_pedido' ? a.cambio : null}
        alRecargar={alRecargar}
        alEnviar={() => {
          alAcuerdo(false);
          alCambiar();
          void cargar();
        }}
      />
    );

  const aviso = idioma === 'en' ? AVISO_CELULAR.en : AVISO_CELULAR.es;
  return (
    <EncimaDelTeclado enIphone>
      <View style={{ flex: 1 }} testID="camiones-chat">
        {pocoSitio ? null : (
          <View
            style={{
              backgroundColor: COLOR.superficie,
              borderBottomWidth: 1,
              borderBottomColor: DK.borde,
            }}
          >
            <AnchoDriver estilo={{ paddingHorizontal: 16, paddingVertical: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Icono nombre="shield-checkmark-outline" tamano={16} color={COLOR.exito} />
                <Text style={[LETRA.pequeno, { flex: 1 }]} testID="camiones-respaldo">
                  {idioma === 'en' ? LINEA_RESPALDO.en : LINEA_RESPALDO.es}
                </Text>
                {chat ? (
                  <MenuBloquear
                    rutaBloqueo={ruta}
                    ayudaBloqueo="camiones"
                    nombre={cliente}
                    bloqueaste={chat.bloqueaste === true}
                    alBloquear={() => void cargar()}
                  />
                ) : null}
              </View>
            </AnchoDriver>
          </View>
        )}
        <ScrollView
          ref={lista}
          style={{ flex: 1 }}
          // Aquí se encoge la pantalla entera (EncimaDelTeclado): correr también la lista dejaría un hueco.
          automaticallyAdjustKeyboardInsets={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onContentSizeChange={() => {
            // Baja cuando llega un mensaje; si no llegó ninguno, leer lo de arriba no se interrumpe.
            const n = chat?.mensajes.length ?? 0;
            if (n === cuantos.current && !alFinal.current) return;
            const nuevo = n !== cuantos.current;
            cuantos.current = n;
            lista.current?.scrollToEnd({ animated: nuevo });
          }}
          onLayout={() => {
            if (alFinal.current) lista.current?.scrollToEnd({ animated: false });
          }}
          onScroll={({ nativeEvent: v }) => {
            alFinal.current =
              v.contentOffset.y + v.layoutMeasurement.height >= v.contentSize.height - 40;
          }}
          scrollEventThrottle={100}
        >
          <AnchoDriver estilo={{ padding: 16, gap: 10, paddingBottom: 24 }}>
            <LineaFallo fallo={fallo} idioma={idioma} />
            {chat ? (
              <Text style={LETRA.secundario}>
                {`${cargaConPeso(chat.carga, idioma)} · ${diaLargo(chat.carga.dia, idioma, chat.carga.hora)}\n${t.deA(chat.carga.recoger, chat.carga.entregar)}${chat.carga.km ? ` · ${t.kilometros(chat.carga.km)}` : ''}`}
              </Text>
            ) : fallo ? null : (
              <Text style={LETRA.secundario}>{t.cargando}</Text>
            )}
            {chat && !chat.mensajes.length ? (
              <Text style={LETRA.secundario} testID="camiones-chat-vacio">
                {t.chatVacio(cliente)}
              </Text>
            ) : null}
            <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
              {(chat?.mensajes ?? []).map((m) => {
                const mio = m.de === 'conductor';
                return (
                  <View key={m.id} style={{ gap: 8 }}>
                    <View
                      testID={`camiones-mensaje-${m.id}`}
                      style={{
                        alignSelf: mio ? 'flex-end' : 'flex-start',
                        maxWidth: '80%',
                        backgroundColor: mio ? DK.negro : DK.blanco,
                        borderWidth: 1,
                        borderColor: mio ? DK.negro : DK.borde,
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
                          color: mio ? DK.blanco : DK.negro,
                        }}
                      >
                        {m.texto}
                      </Text>
                    </View>
                    {!mio ? <BotonReportar tipo="mensaje_camion" id={m.id} /> : null}
                    {m.avisoCelular ? (
                      <AvisoSuave titulo={aviso.titulo} testID={`camiones-aviso-celular-${m.id}`}>
                        {aviso.cuerpo}
                      </AvisoSuave>
                    ) : null}
                  </View>
                );
              })}
            </View>
            {a?.estado === 'cambio_pedido' && a.cambio ? (
              <AvisoSuave titulo={t.cambioPedido(cliente)} testID="camiones-chat-cambio">
                {a.cambio.nota}
              </AvisoSuave>
            ) : null}
          </AnchoDriver>
        </ScrollView>
        {/* Fija debajo de los mensajes: los que llegan mientras escribe no la empujan ni la tapan. */}
        {chat ? (
          <View testID="camiones-chat-pie">
            <AnchoDriver
              estilo={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, gap: 10 }}
            >
              <FilaConBoton>
                <CasillaSobreTeclado casilla={casilla} estilo={CASILLA_EN_FILA}>
                  <TextInput
                    ref={casilla}
                    value={b.valores.texto}
                    onChangeText={(x) => b.cambiar('texto', x)}
                    placeholder={t.escribe}
                    placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                    accessibilityLabel={t.escribe}
                    maxLength={LARGO_MENSAJE}
                    multiline
                    style={e.input}
                    testID="camiones-chat-casilla"
                  />
                </CasillaSobreTeclado>
                <Boton
                  enFila
                  exito
                  texto={t.enviar}
                  alTocar={() => void enviar()}
                  cargando={enviando}
                  testID="camiones-chat-enviar"
                />
              </FilaConBoton>
              <LineaFallo fallo={falloEnvio} idioma={idioma} testID="camiones-chat-error" />
              {a?.estado === 'propuesto' ? (
                <Text
                  style={[LETRA.secundario, { color: COLOR.texto }]}
                  testID="camiones-acuerdo-enviado"
                >
                  {t.acuerdoEnviado(cliente)}
                </Text>
              ) : null}
              {puedeAcordar ? (
                <BotonDriver
                  variante={a?.estado === 'propuesto' ? 'borde' : 'rojo'}
                  icono="document-text-outline"
                  texto={a ? t.enviarOtro : t.enviarAcuerdo}
                  alTocar={() => {
                    alFinal.current = true;
                    alAcuerdo(true);
                  }}
                  testID="camiones-chat-acuerdo"
                />
              ) : null}
              {a?.estado === 'aceptado' ? (
                <BotonDriver
                  variante="negro"
                  texto={t.verFlete}
                  alTocar={() => alVerFlete(a.id)}
                  testID="camiones-chat-flete"
                />
              ) : null}
            </AnchoDriver>
          </View>
        ) : null}
      </View>
    </EncimaDelTeclado>
  );
}

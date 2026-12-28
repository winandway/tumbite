import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import {
  type Idioma,
  estadoDeLaGuia,
  formatearMonto,
  useBorrador,
  textoCuandoPaga,
  textoMudanza,
} from '@tumbite/compartido';
import {
  AnchoDriver,
  BloqueDriver,
  Boton,
  BotonDriver,
  COLOR,
  Campo,
  EstadoVacio,
  FilaMonto,
  Icono,
  LETRA,
  MoverElDia,
  RutaDriver,
  Text,
  alSalirTelefono,
  almacenTelefono,
  confirmarConSistema,
  useSesion,
  useSondeo,
  FilasDeDocumentos,
  useAbrirDocumento,
} from '@tumbite/movil';
import { LlamadaPorApp } from '@tumbite/movil/src/LlamadaPorApp';
import { subirFotoDeCamion } from './foto';
import { HojaProblema } from './HojaProblema';
import {
  type AcuerdoMio,
  avisoDelProblema,
  botonDelPagoAlCargar,
  botonDelPaso,
  cargaConPeso,
  diaLargo,
  enMinuscula,
  fleteElMismoDia,
  hoyEnCiudad,
  seCancela,
  textoDias,
} from './logica';
import {
  AvisoSuave,
  EnlaceSuave,
  type Fallo,
  FranjaPasos,
  LineaFallo,
  TarjetaGanancia,
  falloDe,
  useTextos,
} from './piezas';

/** La llamada suena 45 segundos: con esta pantalla abierta tiene que verse enseguida. */
const CADA_MS = 10_000;

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. Sus fletes: la franja de cinco pasos, lo que gana y UN botón
 * para el paso que sigue.
 * C-CAMIONES-DISENO-APROBADO: pantalla `conductorViaje` de la demostración.
 */
export function MisFletes({
  primero,
  faltaSaldo,
  alEscribir,
  alCargas,
  alRecargar,
}: {
  /** El flete del aviso que tocó. */
  primero?: string;
  /** El acuerdo que el cliente quiso aceptar y no le alcanzó el saldo. */
  faltaSaldo?: string;
  alEscribir: (a: { cargaId: string; acuerdo?: boolean }) => void;
  alCargas: () => void;
  alRecargar: () => void;
}) {
  const { api, idioma } = useSesion();
  const t = useTextos(idioma);
  const [fletes, setFletes] = useState<AcuerdoMio[] | null>(null);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const cargar = useCallback(async () => {
    try {
      const r = await api.pedir<{ contratos: AcuerdoMio[] }>(
        'GET',
        '/datos/conductor/camiones/contratos',
      );
      setFletes(r.contratos);
      setFallo(null);
      return true;
    } catch (x) {
      setFallo(falloDe(x, idioma));
      return false;
    }
  }, [api, idioma]);
  useSondeo(cargar, CADA_MS);

  const buscado = primero;
  const lista = fletes ?? [];
  const orden = buscado
    ? [...lista.filter((a) => a.id === buscado), ...lista.filter((a) => a.id !== buscado)]
    : lista;
  const perdido = Boolean(buscado && fletes && !fletes.some((a) => a.id === buscado));
  return (
    <ScrollView
      testID="camiones-fletes"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <AnchoDriver estilo={{ padding: 16, gap: 12, paddingBottom: 32 }}>
        <LineaFallo fallo={fallo} idioma={idioma} />
        {perdido ? <AvisoSuave testID="camiones-flete-fuera">{t.fleteFuera}</AvisoSuave> : null}
        {!fletes ? (
          fallo ? null : (
            <Text style={LETRA.secundario}>{t.cargando}</Text>
          )
        ) : !orden.length ? (
          <EstadoVacio
            icono="document-text-outline"
            titulo={t.sinFletes}
            texto={t.sinFletesTexto}
            accion={
              <BotonDriver texto={t.verCargas} alTocar={alCargas} testID="camiones-ver-cargas" />
            }
          />
        ) : (
          orden.map((a) => (
            <TarjetaFlete
              key={a.id}
              a={a}
              fletes={lista}
              idioma={idioma}
              recargar={cargar}
              sinSaldo={a.id === faltaSaldo}
              alEscribir={(acuerdo) => alEscribir({ cargaId: a.cargaId, acuerdo })}
              alRecargar={alRecargar}
            />
          ))
        )}
      </AnchoDriver>
    </ScrollView>
  );
}

/** C-CAMIONES-ENCARGADO: a quién buscar en cada punta. El servidor lo manda solo con el flete contratado. */
function QuienRecibe({ a, idioma }: { a: AcuerdoMio; idioma: Idioma }) {
  const t = useTextos(idioma);
  const puntas = [
    [t.teRecibe, a.encargados?.recoger],
    [t.recibeLaCarga, a.encargados?.entregar],
  ] as const;
  return puntas.map(([titulo, quien]) =>
    quien ? (
      <View key={titulo} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={LETRA.secundario}>{titulo}</Text>
          <Text style={LETRA.cuerpoFuerte}>{quien.nombre || quien.telefono}</Text>
        </View>
        {quien.telefono ? (
          <EnlaceSuave
            texto={t.llamarle}
            alTocar={() => void Linking.openURL(`tel:${quien.telefono}`)}
            testID={`camiones-llamar-${quien === a.encargados?.recoger ? 'recoger' : 'entregar'}`}
          />
        ) : null}
      </View>
    ) : null,
  );
}

function TarjetaFlete({
  a,
  fletes,
  idioma,
  recargar,
  sinSaldo,
  alEscribir,
  alRecargar,
}: {
  a: AcuerdoMio;
  fletes: readonly AcuerdoMio[];
  idioma: Idioma;
  sinSaldo: boolean;
  recargar: () => Promise<unknown>;
  alEscribir: (acuerdo: boolean) => void;
  alRecargar: () => void;
}) {
  const { api } = useSesion();
  const t = useTextos(idioma);
  const mudanza = textoMudanza(a, 'conductor', idioma);
  const papeles = useAbrirDocumento(idioma);
  const guia = estadoDeLaGuia(a);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const [opciones, setOpciones] = useState(false);
  const [contando, setContando] = useState(false);
  const problema = avisoDelProblema(a);
  const calificado = a.calificado || a.miCalificacion != null;
  const ruta = `/datos/conductor/camiones/acuerdos/${encodeURIComponent(a.id)}`;
  const boton = botonDelPaso(a, idioma);
  const pagoAlCargar = botonDelPagoAlCargar(a, idioma);
  // La cuenta de días vale hasta que sale de viaje; después manda el paso.
  const dias =
    a.estado !== 'aceptado' || a.paso === 'contratado' || a.paso === 'recogida'
      ? textoDias(a.dia, hoyEnCiudad(a.zonaHoraria), idioma)
      : '';

  async function hacer(orden: () => Promise<unknown>) {
    if (ocupado) return;
    setOcupado(true);
    setFallo(null);
    try {
      await orden();
      await recargar();
    } catch (x) {
      setFallo(falloDe(x, idioma));
    } finally {
      setOcupado(false);
    }
  }
  const cancelar = async () => {
    if (await confirmarConSistema(t.cancelarPregunta(a.cliente), t.cancelarSi, t.cancelarNo, true))
      await hacer(() => api.pedir('POST', `${ruta}/cancelar`, {}));
  };

  return (
    <BloqueDriver testID={`camiones-flete-${a.id}`} estilo={{ gap: 12 }}>
      {a.estado === 'aceptado' ? (
        <>
          <View style={{ gap: 2 }}>
            <Text style={[LETRA.titulo, { fontSize: 19, lineHeight: 25 }]}>{t.contratado}</Text>
            <Text style={LETRA.secundario}>
              {t.fleteDe(a.cliente, enMinuscula(cargaConPeso(a, idioma)), a.recoger, a.entregar)}
            </Text>
          </View>
          <FranjaPasos paso={a.paso} idioma={idioma} />
          {dias ? (
            <Text
              testID="camiones-dias"
              style={{ fontSize: 13, lineHeight: 18, fontWeight: '700', color: COLOR.exito }}
            >
              {`${dias} · ${diaLargo(a.dia, idioma, a.hora)}`}
            </Text>
          ) : null}
          {mudanza ? (
            <Text style={LETRA.secundario} testID="camiones-flete-mudanza">
              {mudanza}
            </Text>
          ) : null}
          <QuienRecibe a={a} idioma={idioma} />
        </>
      ) : (
        <>
          <View style={{ gap: 2 }}>
            <Text style={LETRA.subtitulo}>{cargaConPeso(a, idioma)}</Text>
            <Text style={LETRA.secundario}>
              {[a.cliente, diaLargo(a.dia, idioma, a.hora), dias].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {a.estado === 'propuesto' ? (
            <Text style={LETRA.cuerpoFuerte} testID="camiones-esperando">
              {t.esperando(a.cliente)}
            </Text>
          ) : (
            <AvisoSuave titulo={t.cambioPedido(a.cliente)} testID="camiones-flete-cambio">
              {[
                a.cambio?.nota,
                a.cambio?.precio
                  ? `${t.cambioPrecio}: ${formatearMonto(a.cambio.precio, a.moneda, idioma)}`
                  : '',
              ]
                .filter(Boolean)
                .join('\n')}
            </AvisoSuave>
          )}
          <RutaDriver
            puntos={[
              { etiqueta: t.recoger, lugar: a.recoger },
              { etiqueta: t.entregar, lugar: a.entregar },
            ]}
          />
        </>
      )}
      <TarjetaGanancia
        reparto={a}
        moneda={a.moneda}
        idioma={idioma}
        sinAcordar={a.estado !== 'aceptado'}
      />
      <FilaMonto
        etiqueta={t.cuandoTePagan}
        monto={textoCuandoPaga(a, idioma)}
        estiloEtiqueta={[LETRA.secundario, { color: COLOR.texto }]}
        estiloMonto={[LETRA.secundario, { color: COLOR.texto, flexShrink: 1, textAlign: 'right' }]}
      />
      {guia === 'adjunta' ? (
        <View
          testID="camiones-guia-adjunta"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            backgroundColor: COLOR.exitoSuave,
            borderRadius: 12,
            padding: 12,
          }}
        >
          <Icono nombre="checkmark" tamano={22} color={COLOR.exito} />
          <Text style={[LETRA.cuerpoFuerte, { flex: 1, color: COLOR.exito }]}>{t.guiaAdjunta}</Text>
        </View>
      ) : guia ? (
        <AvisoSuave titulo={t.faltaGuia} testID="camiones-guia-falta" />
      ) : null}
      {a.documentos?.length ? (
        <>
          <FilasDeDocumentos
            documentos={a.documentos}
            idioma={idioma}
            conAbrir
            alTocar={(d) => void papeles.abrir(d)}
          />
          {papeles.error ? (
            <Text style={[LETRA.secundario, { color: COLOR.error }]} accessibilityRole="alert">
              {papeles.error}
            </Text>
          ) : null}
          {papeles.vista}
        </>
      ) : null}
      {sinSaldo && a.estado === 'propuesto' ? (
        <View style={{ gap: 8 }} testID="camiones-saldo-corto">
          <Text style={LETRA.secundario}>{t.saldoCorto(a.cliente)}</Text>
          <BotonDriver
            variante="negro"
            texto={t.recargar}
            alTocar={alRecargar}
            testID="camiones-recargar-corto"
          />
        </View>
      ) : null}
      {a.pagoCarga.avisado || (a.paso === 'entregado' && (a.clienteDicePagado || a.pagoAvisado)) ? (
        <Text style={LETRA.cuerpoFuerte} testID="camiones-ya-pago">
          {t.yaPago(a.cliente)}
        </Text>
      ) : null}
      {a.estado === 'cambio_pedido' ? (
        <BotonDriver
          variante="rojo"
          texto={t.enviarOtro}
          alTocar={() => alEscribir(true)}
          testID={`camiones-otro-acuerdo-${a.id}`}
        />
      ) : null}
      {boton ? (
        <Boton
          exito
          texto={boton.texto}
          alTocar={() => void hacer(() => api.pedir('POST', `${ruta}/${boton.ruta}`))}
          cargando={ocupado}
          testID={`camiones-avanzar-${a.id}`}
        />
      ) : null}
      {pagoAlCargar && boton?.ruta !== pagoAlCargar.ruta ? (
        <BotonDriver
          texto={pagoAlCargar.texto}
          alTocar={() => void hacer(() => api.pedir('POST', `${ruta}/${pagoAlCargar.ruta}`))}
          cargando={ocupado}
          testID={`camiones-pago-carga-${a.id}`}
        />
      ) : null}
      <MoverElDia
        acuerdo={a}
        soy="conductor"
        idioma={idioma}
        alCambiar={recargar}
        nota={(dia) =>
          fleteElMismoDia(fletes, dia, a.cargaId) ? (
            <AvisoSuave titulo={t.mismoDia}>{t.mismoDiaTexto}</AvisoSuave>
          ) : null
        }
      />
      <EnlaceSuave
        texto={t.escribirle(a.cliente)}
        alTocar={() => alEscribir(false)}
        testID={`camiones-flete-escribir-${a.id}`}
      />
      {a.llamada?.disponible ? (
        <LlamadaPorApp
          viajeId={a.id}
          ruta={`/datos/camiones/acuerdos/${encodeURIComponent(a.id)}/llamada-app`}
          llamada={a.llamada}
          soy="conductor"
          quienOtro={t.cliente}
          nombreOtro={a.cliente}
          idioma={idioma}
          alCambiar={() => void recargar()}
        />
      ) : null}
      <LineaFallo fallo={fallo} idioma={idioma} alRecargar={alRecargar} />
      {problema === 'contar' || problema === 'del_cliente' ? (
        <>
          {problema === 'del_cliente' ? (
            <Text style={LETRA.secundario} testID="camiones-problema-cliente">
              {t.problemaDelCliente(a.cliente)}
            </Text>
          ) : null}
          <EnlaceSuave
            texto={t.problema}
            alTocar={() => setContando(true)}
            testID={`camiones-problema-${a.id}`}
          />
        </>
      ) : problema ? (
        <Text style={LETRA.secundario} testID="camiones-problema-estado">
          {problema === 'disputa' ? t.enDisputa : t.problemaRecibido}
        </Text>
      ) : null}
      {contando ? (
        <HojaProblema
          acuerdoId={a.id}
          idioma={idioma}
          alCerrar={() => setContando(false)}
          alEnviar={recargar}
        />
      ) : null}
      {a.paso === 'entregado' || a.paso === 'pagado' ? (
        <>
          {calificado ? (
            <Text style={LETRA.secundario} testID="camiones-calificado">
              {[t.calificado, a.miCalificacion ? t.miNota(a.cliente, a.miCalificacion) : '']
                .filter(Boolean)
                .join(' · ')}
            </Text>
          ) : (
            <CalificarFlete a={a} idioma={idioma} ruta={ruta} recargar={recargar} />
          )}
          {a.calificacionRecibida ? (
            <Text style={LETRA.secundario} testID="camiones-su-nota">
              {t.suNota(a.cliente, a.calificacionRecibida)}
            </Text>
          ) : null}
        </>
      ) : null}
      {a.estado === 'aceptado' && (a.paso === 'contratado' || a.paso === 'recogida') ? (
        a.fotoRecogida ? (
          <Text style={LETRA.secundario} testID="camiones-foto-carga-guardada">
            {t.fotoCargaLista}
          </Text>
        ) : (
          <EnlaceSuave
            icono="camera-outline"
            texto={t.fotoCarga}
            alTocar={() =>
              void hacer(() => subirFotoDeCamion(api, idioma, 'camara', `${ruta}/foto-recogida`))
            }
            testID={`camiones-foto-carga-${a.id}`}
          />
        )
      ) : null}
      {seCancela(a) && !a.enDisputa ? (
        opciones ? (
          <EnlaceSuave
            texto={t.cancelar}
            alTocar={() => void cancelar()}
            testID={`camiones-cancelar-${a.id}`}
          />
        ) : (
          <EnlaceSuave
            icono="ellipsis-horizontal"
            texto={t.opciones}
            alTocar={() => setOpciones(true)}
            testID={`camiones-opciones-${a.id}`}
          />
        )
      ) : null}
    </BloqueDriver>
  );
}

const ESTRELLAS = [1, 2, 3, 4, 5] as const;

function CalificarFlete({
  a,
  idioma,
  ruta,
  recargar,
}: {
  a: AcuerdoMio;
  idioma: Idioma;
  ruta: string;
  recargar: () => Promise<unknown>;
}) {
  const { api, usuario } = useSesion();
  const t = useTextos(idioma);
  const b = useBorrador({
    formulario: `camiones-calificar-${a.id}`,
    cuenta: usuario?.id,
    inicial: { estrellas: 0, comentario: '' },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const { estrellas, comentario } = b.valores;
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  async function enviar() {
    if (ocupado || !estrellas) return;
    setOcupado(true);
    setFallo(null);
    try {
      await api.pedir('POST', `${ruta}/calificar`, { estrellas, comentario: comentario.trim() });
      await b.limpiar();
      await recargar();
    } catch (x) {
      setFallo(falloDe(x, idioma));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <View style={{ gap: 10 }} testID={`camiones-calificar-${a.id}`}>
      <Text style={LETRA.cuerpoFuerte}>{t.califica(a.cliente)}</Text>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {ESTRELLAS.map((n) => (
          <Pressable
            key={n}
            onPress={() => b.cambiar('estrellas', n)}
            accessibilityRole="button"
            accessibilityLabel={t.estrellas(n)}
            accessibilityState={{ selected: estrellas >= n }}
            testID={`camiones-estrella-${n}`}
            style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icono
              nombre={estrellas >= n ? 'star' : 'star-outline'}
              tamano={30}
              color={estrellas >= n ? '#F5A623' : COLOR.textoSuave}
            />
          </Pressable>
        ))}
      </View>
      {estrellas ? (
        <>
          <Campo
            etiqueta={t.comentario}
            value={comentario}
            onChangeText={(x) => b.cambiar('comentario', x)}
            maxLength={300}
            multiline
            testID="camiones-comentario"
          />
          <BotonDriver
            texto={t.calificar(a.cliente)}
            alTocar={() => void enviar()}
            cargando={ocupado}
            testID="camiones-calificar-enviar"
          />
        </>
      ) : null}
      <LineaFallo fallo={fallo} idioma={idioma} />
    </View>
  );
}

import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  type AcuerdoDeCamion,
  type AcuerdoPorAceptar,
  type CamionPublico,
  type CargaPublicada,
  type CiudadConCamiones,
  ErrorApi,
  type PrecioReferencia,
  type RespuestaDeCamion,
  formatearMonto,
  nombreDeTipoDeCarga,
  textoMudanza,
  textoPrecioReferencia,
  textoValeHasta,
} from '@tumbite/compartido';
import {
  Boton,
  COLOR,
  CampoFecha,
  Icono,
  LETRA,
  RADIO,
  Text,
  useSesion,
  useSondeo,
} from '@tumbite/movil';
import { CambiarDia } from './CambiarDia';
import { HojaAbrir } from './HojaAbrir';
import { Caja, EstadoDeCarga, PantallaDeCamiones } from './Armazon';
import { type ContratoVivo, PantallaFlete } from './TarjetaViva';
import { useALaVista } from './useALaVista';
import { diaVale, fletePagado } from './logica';
import {
  AvisoVerde,
  EstadoConexion,
  Estrellas,
  FotoCamion,
  MarcaVerificado,
  Renglones,
  ResumenAcuerdo,
  Ruta,
} from './piezas';
import { cargaConPeso, diaLargo, diaTitulo, nombreDePaso, textosCamiones } from './textos';

type Detalle = {
  carga: CargaPublicada;
  /** A ningún camión le llegó: las ciudades cercanas que sí tienen. */
  sinCamiones?: boolean;
  ciudadesCercanas?: CiudadConCamiones[];
  respuestas: RespuestaDeCamion[];
  /** C-CAMIONES-REFERENCIA: una guía por su ruta. */
  referencia?: PrecioReferencia | null;
  avisado: { conductorId: string; camion: CamionPublico } | null;
  /** El camión al que le avisó y todavía no contesta. */
  sinContestar?: string[];
  acuerdo: AcuerdoDeCamion | null;
  /** El que espera a que el cliente lo acepte. Puede no ser `acuerdo`, que es el más reciente. */
  acuerdoPorAceptar: AcuerdoPorAceptar | null;
};

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard): la carga que publicó el cliente. Mientras
 * está abierta, los precios que le contestan (cada uno en su tarjeta, que al tocarla abre su chat).
 * Cuando aceptó un acuerdo, «Tu camión» con la franja de cinco pasos. Se refresca sola.
 * C-CAMIONES-DISENO-APROBADO: pantallas `publicada`, `espera` y `respuestas` de la demostración.
 */
export function PantallaCarga() {
  const { api, idioma } = useSesion();
  const t = textosCamiones(idioma);
  // `corregida`: la ciudad donde quedó publicada, si la recogida caía en otra.
  // `abierta`: quiso publicar otra y ya tenía esta; `pedido` y `enZona` son el camión y la ciudad que
  // había escogido.
  const {
    id,
    corregida,
    abierta: yaAbierta,
    pedido,
    enZona,
  } = useLocalSearchParams<{
    id: string;
    corregida?: string;
    abierta?: string;
    pedido?: string;
    enZona?: string;
  }>();
  const [d, setD] = useState<Detalle | null>(null);
  const [contrato, setContrato] = useState<ContratoVivo | null>(null);
  const [fallo, setFallo] = useState(false);
  const [noEsta, setNoEsta] = useState('');
  const [cerrando, setCerrando] = useState(false);
  const [falloCerrar, setFalloCerrar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [diaNuevo, setDiaNuevo] = useState<string | null>(null);
  // C-CAMIONES-SEGUIR-LA-CARGA: a cuántos camiones más les llega; con un número, la hoja está abierta.
  const [otros, setOtros] = useState<number | null>(null);
  const [cambiandoDia, setCambiandoDia] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const r = await api.pedir<Detalle>('GET', `/datos/camiones/cargas/${id}`);
      const v =
        r.acuerdo?.estado === 'aceptado'
          ? await api.pedir<{ contratos: ContratoVivo[] }>('GET', '/datos/camiones/contratos/vivo')
          : null;
      setD(r);
      setContrato(v?.contratos.find((c) => c.cargaId === id) ?? null);
      setFallo(false);
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 404) setNoEsta(e.message);
      else setFallo(true);
      return false;
    }
  }, [api, id]);
  // Se vuelve del chat a esta misma pantalla ya montada: se lee al llegar, no a los ocho segundos.
  const aLaVista = useALaVista();
  useSondeo(cargar, 8_000, aLaVista && !noEsta);

  const chat = (conductorId: string, camion: Pick<CamionPublico, 'conductor' | 'nombre'>) =>
    router.push({
      pathname: '/haul/chat',
      params: {
        carga: id,
        conductor: conductorId,
        nombre: camion.conductor,
        camion: camion.nombre,
      },
    });

  async function cerrar() {
    if (ocupado) return;
    setOcupado(true);
    try {
      await api.pedir('POST', `/datos/camiones/cargas/${id}/cerrar`, {});
      setCerrando(false);
      setFalloCerrar(false);
      await cargar();
    } catch {
      setFalloCerrar(true);
    } finally {
      setOcupado(false);
    }
  }

  const elFallo = (e: unknown) => setError(e instanceof ErrorApi ? e.message : t.sinRed);

  /** Primero dice a cuántos más les llega: un toque suelto no le avisa a nadie. */
  async function contarOtros() {
    if (ocupado) return;
    setOcupado(true);
    setError('');
    try {
      setOtros(
        (await api.pedir<{ otros: number }>('GET', `/datos/camiones/cargas/${id}/otros`)).otros,
      );
    } catch (e) {
      elFallo(e);
    } finally {
      setOcupado(false);
    }
  }

  /** La carga iba para un solo camión: ahora les llega a todos. Lo hablado con él no se pierde. */
  async function abrirATodos() {
    if (ocupado) return;
    setOcupado(true);
    setError('');
    try {
      await api.pedir('POST', `/datos/camiones/cargas/${id}/abrir`, {});
      await cargar();
    } catch (e) {
      elFallo(e);
    } finally {
      setOtros(null);
      setOcupado(false);
    }
  }

  /** Vencida o cerrada: los mismos datos con un día nuevo. */
  async function repetir(dia: string) {
    if (ocupado || !d) return;
    if (!diaVale(dia, d.carga.zonaHoraria)) return setError(t.faltaDia);
    setOcupado(true);
    setError('');
    try {
      const r = await api.pedir<{ id: string }>('POST', `/datos/camiones/cargas/${id}/repetir`, {
        dia,
      });
      router.replace(`/haul/${r.id}`);
    } catch (e) {
      elFallo(e);
    } finally {
      setOcupado(false);
    }
  }

  const acordado = d?.acuerdo?.estado === 'aceptado' ? d.acuerdo : null;
  const flete = acordado ? (contrato ?? fletePagado(acordado)) : null;
  if (flete)
    return <PantallaFlete contrato={flete} idioma={idioma} alCambiar={() => void cargar()} />;

  const g = d?.carga;
  const abierta = g?.estado === 'abierta';
  const respuestas = d?.respuestas ?? [];
  // El camión al que le avisó, mientras no haya contestado con su precio.
  const avisado =
    d?.avisado && !respuestas.some((r) => r.conductorId === d.avisado?.conductorId)
      ? d.avisado
      : null;
  const esperaAUno = abierta && !respuestas.length ? avisado : null;
  // El acuerdo que ya le mandaron y espera por él: lo primero de la pantalla (caso 1).
  // Todos los acuerdos de una carga van en la moneda de su ciudad: vale la de cualquiera de ellos.
  const espera =
    d?.acuerdo && d.acuerdoPorAceptar ? { ...d.acuerdoPorAceptar, moneda: d.acuerdo.moneda } : null;
  // Vencida o cerrada: se publica otra vez con solo el día. Si el suyo todavía sirve, va puesto.
  const seRepite = g?.estado === 'vencida' || g?.estado === 'cerrada';
  const diaPropuesto = diaNuevo ?? (g && diaVale(g.dia, g.zonaHoraria) ? g.dia : '');
  const cambiar = () => router.push({ pathname: '/haul/new', params: { cambiar: id } });
  const paraOtroCamion = Boolean(pedido && pedido !== g?.camionId);
  const otraCarga = () =>
    router.push({
      pathname: '/haul/new',
      params: {
        zona: enZona || (g?.zonaId ?? ''),
        carga: id,
        ...(enZona ? { otraCiudad: '1' } : {}),
        // La misma carga para otro camión conserva su día; una carga aparte pide el suyo.
        ...(paraOtroCamion ? { camion: pedido } : { otroDia: '1' }),
      },
    });
  // La fila del día se toca y se cambia ahí mismo; con la carga cerrada es solo un dato.
  const tocarDia = abierta
    ? {
        texto: t.cambiarDia,
        alTocar: () => setCambiandoDia((x) => !x),
        testID: 'camiones-cambiar-dia',
      }
    : undefined;
  const editorDia =
    g && abierta && cambiandoDia ? (
      <CambiarDia
        carga={g}
        idioma={idioma}
        aviso={d?.acuerdo ? t.retiraAcuerdo : respuestas.length ? t.siCambias : undefined}
        alGuardar={async () => {
          await cargar();
          setCambiandoDia(false);
        }}
      />
    ) : null;
  const enLinea = Boolean(esperaAUno?.camion.conectado);
  const sinCamiones = Boolean(d?.sinCamiones);
  const cercanas = sinCamiones ? (d?.ciudadesCercanas ?? []) : [];
  return (
    <PantallaDeCamiones
      titulo={acordado ? t.tuCamion : esperaAUno ? t.titulo : t.tuCarga}
      idioma={idioma}
      testID="pantalla-carga"
      pie={
        !g || acordado ? undefined : seRepite ? (
          <Boton
            texto={t.publicarOtraVez}
            cargando={ocupado}
            alTocar={() => void repetir(diaPropuesto)}
            testID="camiones-publicar-otra"
          />
        ) : !abierta ? (
          <Boton
            texto={t.publicar}
            alTocar={() => router.replace({ pathname: '/haul/new', params: { zona: g.zonaId } })}
            testID="camiones-publicar-otra"
          />
        ) : esperaAUno && enLinea ? (
          <Boton
            texto={t.abrirElChat}
            alTocar={() => chat(esperaAUno.conductorId, esperaAUno.camion)}
            testID="camiones-abrir-chat"
          />
        ) : esperaAUno ? (
          <Boton
            secundario
            texto={t.verOtros}
            alTocar={() =>
              router.push({ pathname: '/trucks', params: { zona: g.zonaId, carga: id } })
            }
            testID="camiones-ver-otros"
          />
        ) : respuestas.length ? undefined : (
          <View style={{ gap: 6 }}>
            <Boton
              secundario
              texto={t.cambiarCarga}
              alTocar={cambiar}
              testID="camiones-cambiar-carga"
            />
            <Text style={[LETRA.pequeno, { textAlign: 'center' }]}>{t.siCambiaTodo}</Text>
          </View>
        )
      }
    >
      {noEsta ? (
        <Text style={LETRA.cuerpo}>{noEsta}</Text>
      ) : !d || !g ? (
        <EstadoDeCarga idioma={idioma} fallo={fallo} reintentar={() => void cargar()} />
      ) : acordado ? (
        <Caja testID="camiones-flete-registrado">
          <Text style={[LETRA.tarjeta, { color: COLOR.exito }]}>
            {acordado.paso ? nombreDePaso(idioma, acordado.paso) : t.acordado}
          </Text>
          <ResumenAcuerdo acuerdo={acordado} idioma={idioma} suelto />
        </Caja>
      ) : (
        <>
          {yaAbierta && abierta ? (
            <Text style={LETRA.cuerpoFuerte} testID="camiones-ya-abierta">
              {t.yaAbierta}
            </Text>
          ) : null}
          {espera ? (
            <Pressable
              onPress={() =>
                chat(espera.conductorId, { conductor: espera.conductor, nombre: espera.camion })
              }
              accessibilityRole="button"
              testID="camiones-acuerdo-espera"
              style={TARJETA}
            >
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={LETRA.tarjeta}>{t.acuerdoEspera(espera.conductor)}</Text>
                <Text style={LETRA.secundario}>
                  {`${espera.camion} · ${formatearMonto(espera.precio, espera.moneda, idioma)}`}
                </Text>
                <Text style={LETRA.secundario}>{t.acuerdoEsperaSub}</Text>
              </View>
              <Icono nombre="chevron-forward" tamano={18} color={COLOR.textoSuave} />
            </Pressable>
          ) : null}

          {!abierta ? (
            <Text style={LETRA.cuerpo} testID="camiones-carga-estado">
              {g.estado === 'vencida'
                ? t.vencida
                : g.estado === 'contratada'
                  ? t.contratada
                  : t.cerrada}
            </Text>
          ) : null}
          {seRepite ? (
            <View style={{ gap: 6 }}>
              <CampoFecha
                key={id}
                etiqueta={t.diaNuevo}
                valor={diaPropuesto}
                cambiar={(dia) => {
                  setDiaNuevo(dia);
                  setError('');
                }}
                idioma={idioma}
                pais="VE"
                testID="camiones-dia-nuevo"
              />
              <Text style={LETRA.secundario}>{t.diaEnHora(g.ciudad)}</Text>
            </View>
          ) : null}
          {error ? (
            <Text
              style={[LETRA.secundario, { color: COLOR.error }]}
              accessibilityRole="alert"
              testID="camiones-carga-error"
            >
              {error}
            </Text>
          ) : null}

          {abierta && !respuestas.length ? (
            <>
              <AvisoVerde
                testID="camiones-avisados"
                texto={
                  esperaAUno
                    ? enLinea
                      ? t.seConecto(esperaAUno.camion.conductor)
                      : t.leAvisamos(esperaAUno.camion.conductor)
                    : t.avisados(g.avisados, g.ciudad, g.avisadosFuera ?? 0)
                }
              />
              {corregida ? (
                <Text style={LETRA.secundario} testID="camiones-ciudad-corregida">
                  {t.publicadaEn(corregida)}
                </Text>
              ) : null}
              <Text style={LETRA.titulo} accessibilityRole="header">
                {sinCamiones
                  ? t.sinCamionesEn(g.ciudad)
                  : !esperaAUno
                    ? t.cuandoContesten
                    : enLinea
                      ? t.enLinea
                      : t.apenasSeConecte}
              </Text>
              <Text style={LETRA.secundario}>
                {sinCamiones
                  ? cercanas.length
                    ? t.sinCamionesCerca
                    : t.sinCamionesSola(g.ciudad)
                  : !esperaAUno
                    ? t.cuandoContestenSub
                    : enLinea
                      ? t.enLineaSub
                      : t.apenasSeConecteSub}
              </Text>
              {/* Con él desconectado, el aviso queda puesto pero todavía no lo ha visto (caso 7). */}
              {esperaAUno && !enLinea ? (
                <Text style={LETRA.secundario} testID="camiones-aviso-dejado">
                  {t.leDejamosElAviso}
                </Text>
              ) : null}
              {cercanas.length ? (
                <View testID="camiones-cercanas">
                  {cercanas.map((c) => (
                    <Pressable
                      key={c.zonaId}
                      onPress={() =>
                        router.push({ pathname: '/trucks', params: { zona: c.zonaId, carga: id } })
                      }
                      accessibilityRole="button"
                      testID={`camiones-cercana-${c.zonaId}`}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        minHeight: 56,
                        paddingVertical: 14,
                        paddingHorizontal: 4,
                        borderBottomWidth: 1,
                        borderBottomColor: COLOR.borde,
                      }}
                    >
                      <Icono nombre="location-outline" tamano={22} color={COLOR.marca} />
                      <View style={{ flex: 1 }}>
                        <Text style={LETRA.cuerpoFuerte}>{c.nombre}</Text>
                        <Text style={[LETRA.secundario, { fontSize: 13 }]}>
                          {t.ciudadCon(c.estado, c.camiones)}
                        </Text>
                      </View>
                      <Icono nombre="chevron-forward" tamano={18} color={COLOR.textoSuave} />
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </>
          ) : null}

          {esperaAUno ? (
            <>
              {/* Tocarla abre el chat aunque esté desconectado: así no pierde esa salida. */}
              <Pressable
                onPress={() => chat(esperaAUno.conductorId, esperaAUno.camion)}
                accessibilityRole="button"
                accessibilityLabel={t.escribirle(esperaAUno.camion.conductor)}
                testID="camiones-escribirle-avisado"
                style={TARJETA}
              >
                <FotoCamion camion={esperaAUno.camion} estilo={{ width: 76, height: 60 }} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={LETRA.tarjeta}>{esperaAUno.camion.nombre}</Text>
                  <Text style={[LETRA.secundario, { marginBottom: 5 }]}>
                    {`${esperaAUno.camion.conductor} · ${esperaAUno.camion.ciudad}`}
                  </Text>
                  <EstadoConexion conectado={esperaAUno.camion.conectado} idioma={idioma} />
                </View>
              </Pressable>
              <Ruta recoger={g.recoger} entregar={g.entregar} idioma={idioma} />
              <Renglones
                filas={[[t.diaCorto, diaTitulo(g.dia, idioma, g.hora), undefined, tocarDia]]}
              />
              {editorDia}
            </>
          ) : respuestas.length ? (
            <>
              <View>
                <Text style={LETRA.titulo} accessibilityRole="header">
                  {t.contestaron(respuestas.length)}
                </Text>
                <Text style={[LETRA.secundario, { marginTop: 4 }]}>
                  {abierta
                    ? t.deA(g.recoger, g.entregar)
                    : `${t.deA(g.recoger, g.entregar)} · ${diaLargo(g.dia, idioma)}`}
                </Text>
              </View>
              {abierta ? (
                <Renglones
                  filas={[[t.diaCorto, diaTitulo(g.dia, idioma, g.hora), undefined, tocarDia]]}
                />
              ) : null}
              {editorDia}
            </>
          ) : (
            <>
              <Renglones
                testID="camiones-carga-resumen"
                filas={[
                  ...(g.tipoCarga
                    ? [
                        [
                          t.tipoDeCarga,
                          nombreDeTipoDeCarga(g.tipoCarga, idioma === 'en' ? 'en' : 'es'),
                        ] as [string, string],
                      ]
                    : []),
                  [t.queLlevas, cargaConPeso(g, idioma)],
                  ...[textoMudanza(g, 'cliente', idioma)]
                    .filter(Boolean)
                    .map((x): [string, string] => [t.cargaYPisos, x]),
                  [t.ruta, t.deA(g.recoger, g.entregar)],
                  [t.diaCorto, diaTitulo(g.dia, idioma, g.hora), undefined, tocarDia],
                ]}
              />
              {editorDia}
            </>
          )}
          {/* C-CAMIONES-REFERENCIA: una guía para comparar los precios que le contesten. */}
          {d.referencia ? (
            <Text style={LETRA.secundario} testID="camiones-referencia">
              {textoPrecioReferencia(d.referencia, 'cliente', idioma === 'en' ? 'en' : 'es')}
            </Text>
          ) : null}

          {abierta && g.venceEn && g.zonaHoraria ? (
            <Text style={LETRA.secundario} testID="camiones-vale-hasta">
              {(respuestas.length ? t.preciosHasta : t.publicadaHasta)(
                textoValeHasta(g.venceEn, g.zonaHoraria, idioma === 'en' ? 'en' : 'es'),
              )}
            </Text>
          ) : respuestas.length ? (
            <Text style={LETRA.secundario} testID="camiones-precios-vencidos">
              {t.preciosVencidos}
            </Text>
          ) : null}

          {respuestas.map((r) => (
            <View key={r.conductorId} testID={`camiones-respuesta-${r.conductorId}`}>
              <Pressable
                onPress={() => chat(r.conductorId, r.camion)}
                accessibilityRole="button"
                accessibilityLabel={`${t.escribirle(r.conductor)}. ${r.camion.nombre}. ${formatearMonto(
                  r.precio,
                  r.moneda,
                  idioma,
                )}`}
                testID={`camiones-escribirle-${r.conductorId}`}
                style={TARJETA}
              >
                <FotoCamion camion={r.camion} estilo={{ width: 72, height: 58 }} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[LETRA.tarjeta, { fontSize: 14.5, lineHeight: 19 }]}>
                    {r.camion.nombre}
                  </Text>
                  <Text style={[LETRA.secundario, { fontSize: 12.5, lineHeight: 18 }]}>
                    {t.deQuien(r.conductor, r.camion.capacidad)}
                  </Text>
                  {r.camion.verificado ? <MarcaVerificado idioma={idioma} /> : null}
                  <Estrellas promedio={r.estrellas} cuantas={r.calificaciones} idioma={idioma} />
                  {r.sinLeer > 0 ? (
                    <Text style={[LETRA.pequeno, { color: COLOR.marcaOscuro }]}>
                      {t.mensajesNuevos(r.sinLeer)}
                    </Text>
                  ) : null}
                </View>
                <Text
                  style={[LETRA.titulo, { fontSize: 19, lineHeight: 26 }]}
                  testID={`camiones-precio-${r.conductorId}`}
                >
                  {formatearMonto(r.precio, r.moneda, idioma)}
                </Text>
              </Pressable>
            </View>
          ))}
          {/* En la espera de un solo camión ya se dice arriba, con su tarjeta. */}
          {abierta && !esperaAUno
            ? (d.sinContestar ?? []).map((camion) => (
                <Text key={camion} style={LETRA.secundario} testID="camiones-no-contesta">
                  {t.noContesta(camion)}
                </Text>
              ))
            : null}
          {abierta && g.camionId && !respuestas.length && !d.acuerdo ? (
            <Boton
              secundario
              texto={t.abrirATodos}
              cargando={ocupado && !cerrando}
              alTocar={() => void contarOtros()}
              testID="camiones-abrir-a-todos"
            />
          ) : null}

          {!abierta ? null : cerrando ? (
            <View style={{ gap: 8 }}>
              <Text style={LETRA.cuerpo}>{t.cerrarCargaSeguro}</Text>
              {falloCerrar ? (
                <Text
                  style={[LETRA.secundario, { color: COLOR.error }]}
                  accessibilityRole="alert"
                  testID="camiones-cerrar-fallo"
                >
                  {t.noSeCerro}
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Boton
                    secundario
                    texto={t.no}
                    alTocar={() => setCerrando(false)}
                    testID="camiones-cerrar-no"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Boton
                    secundario
                    texto={t.siCerrar}
                    cargando={ocupado}
                    alTocar={() => void cerrar()}
                    testID="camiones-cerrar-si"
                  />
                </View>
              </View>
            </View>
          ) : (
            <View style={{ gap: 4 }}>
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  columnGap: 8,
                }}
              >
                {/* Con precios o esperando a uno, el pie es de otra cosa: aquí queda como enlace. */}
                {respuestas.length || esperaAUno ? (
                  <Pressable
                    onPress={cambiar}
                    accessibilityRole="button"
                    testID="camiones-cambiar-carga"
                    style={{ paddingVertical: 8, paddingHorizontal: 12 }}
                  >
                    <Text style={[LETRA.secundario, { textDecorationLine: 'underline' }]}>
                      {t.cambiarCarga}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={otraCarga}
                  accessibilityRole="button"
                  testID="camiones-otra-carga"
                  style={{ paddingVertical: 8, paddingHorizontal: 12 }}
                >
                  <Text style={[LETRA.secundario, { textDecorationLine: 'underline' }]}>
                    {paraOtroCamion ? t.otroCamion : t.otraCarga}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setCerrando(true)}
                  accessibilityRole="button"
                  testID="camiones-cerrar-carga"
                  style={{ paddingVertical: 8, paddingHorizontal: 12 }}
                >
                  <Text style={[LETRA.secundario, { textDecorationLine: 'underline' }]}>
                    {t.cerrarCarga}
                  </Text>
                </Pressable>
              </View>
              <Text style={[LETRA.pequeno, { textAlign: 'center' }]} testID="camiones-que-pasa">
                {[respuestas.length || esperaAUno ? t.siCambiaTodo : '', t.siCierras]
                  .filter(Boolean)
                  .join(' ')}
              </Text>
            </View>
          )}
          <HojaAbrir
            otros={otros}
            nombre={avisado?.camion.conductor ?? ''}
            ciudad={g.ciudad}
            idioma={idioma}
            ocupado={ocupado}
            alAvisar={() => void abrirATodos()}
            alDejar={() => setOtros(null)}
          />
        </>
      )}
    </PantallaDeCamiones>
  );
}

const TARJETA = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 12,
  padding: 10,
  borderWidth: 1,
  borderColor: COLOR.borde,
  borderRadius: RADIO.l,
  backgroundColor: COLOR.blanco,
} as const;

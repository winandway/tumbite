import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  type AcuerdoDeCamion,
  type CamionPublico,
  type CargaPublicada,
  ErrorApi,
  type RespuestaDeCamion,
  formatearMonto,
} from '@tumbite/compartido';
import { Boton, COLOR, LETRA, RADIO, Text, useSesion, useSondeo } from '@tumbite/movil';
import { Caja, EstadoDeCarga, PantallaDeCamiones } from './Armazon';
import { type ContratoVivo, PantallaFlete, ReciboDelViaje } from './TarjetaViva';
import {
  AvisoVerde,
  EstadoConexion,
  FotoCamion,
  MarcaVerificado,
  Renglones,
  ResumenAcuerdo,
  Ruta,
} from './piezas';
import { cargaConPeso, diaLargo, diaTitulo, nombreDePaso, textosCamiones } from './textos';

type Detalle = {
  carga: CargaPublicada & { pesoKg?: number | null };
  respuestas: RespuestaDeCamion[];
  avisado: { conductorId: string; camion: CamionPublico } | null;
  acuerdo: AcuerdoDeCamion | null;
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
  const { id } = useLocalSearchParams<{ id: string }>();
  const [d, setD] = useState<Detalle | null>(null);
  const [contrato, setContrato] = useState<ContratoVivo | null>(null);
  const [fallo, setFallo] = useState(false);
  const [noEsta, setNoEsta] = useState('');
  const [cerrando, setCerrando] = useState(false);
  const [falloCerrar, setFalloCerrar] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const r = await api.pedir<Detalle>('GET', `/datos/camiones/cargas/${id}`);
      setD(r);
      setFallo(false);
      if (r.acuerdo?.estado === 'aceptado') {
        const v = await api.pedir<{ contratos: ContratoVivo[] }>(
          'GET',
          '/datos/camiones/contratos/vivo',
        );
        setContrato(v.contratos.find((c) => c.cargaId === id) ?? null);
      } else setContrato(null);
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 404) setNoEsta(e.message);
      else setFallo(true);
      return false;
    }
  }, [api, id]);
  useSondeo(cargar, 8_000, !noEsta);

  const chat = (conductorId: string, camion: CamionPublico) =>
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

  const acordado = d?.acuerdo?.estado === 'aceptado' ? d.acuerdo : null;
  if (contrato && acordado)
    return <PantallaFlete contrato={contrato} idioma={idioma} alCambiar={() => void cargar()} />;

  const g = d?.carga;
  const abierta = g?.estado === 'abierta';
  const respuestas = d?.respuestas ?? [];
  // El camión al que le avisó, mientras no haya contestado con su precio.
  const avisado =
    d?.avisado && !respuestas.some((r) => r.conductorId === d.avisado?.conductorId)
      ? d.avisado
      : null;
  const esperaAUno = abierta && !respuestas.length ? avisado : null;
  const enLinea = Boolean(esperaAUno?.camion.conectado);
  return (
    <PantallaDeCamiones
      titulo={acordado ? t.tuCamion : esperaAUno ? t.titulo : t.tuCarga}
      idioma={idioma}
      testID="pantalla-carga"
      pie={
        !g || acordado ? undefined : !abierta ? (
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
            alTocar={() => router.push({ pathname: '/trucks', params: { zona: g.zonaId } })}
            testID="camiones-ver-otros"
          />
        ) : undefined
      }
    >
      {noEsta ? (
        <Text style={LETRA.cuerpo}>{noEsta}</Text>
      ) : !d || !g ? (
        <EstadoDeCarga idioma={idioma} fallo={fallo} reintentar={() => void cargar()} />
      ) : acordado ? (
        // Ya pagado y calificado: queda el recibo del viaje.
        acordado.paso === 'pagado' ? (
          <View style={{ gap: 12 }} testID="camiones-flete-registrado">
            <ReciboDelViaje acuerdo={acordado} idioma={idioma} />
          </View>
        ) : (
          <Caja testID="camiones-flete-registrado">
            <Text style={[LETRA.tarjeta, { color: COLOR.exito }]}>
              {acordado.paso ? nombreDePaso(idioma, acordado.paso) : t.acordado}
            </Text>
            <ResumenAcuerdo acuerdo={acordado} idioma={idioma} suelto />
          </Caja>
        )
      ) : (
        <>
          {!abierta ? (
            <Text style={LETRA.cuerpo} testID="camiones-carga-estado">
              {g.estado === 'vencida'
                ? t.vencida
                : g.estado === 'contratada'
                  ? t.contratada
                  : t.cerrada}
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
                    : t.avisados(g.avisados, g.ciudad)
                }
              />
              <Text style={LETRA.titulo} accessibilityRole="header">
                {!esperaAUno ? t.cuandoContesten : enLinea ? t.enLinea : t.apenasSeConecte}
              </Text>
              <Text style={LETRA.secundario}>
                {!esperaAUno ? t.cuandoContestenSub : enLinea ? t.enLineaSub : t.apenasSeConecteSub}
              </Text>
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
            </>
          ) : respuestas.length ? (
            <View>
              <Text style={LETRA.titulo} accessibilityRole="header">
                {t.contestaron(respuestas.length)}
              </Text>
              <Text style={[LETRA.secundario, { marginTop: 4 }]}>
                {`${t.deA(g.recoger, g.entregar)} · ${diaLargo(g.dia, idioma)}`}
              </Text>
            </View>
          ) : (
            <Renglones
              testID="camiones-carga-resumen"
              filas={[
                [t.queLlevas, cargaConPeso(g, idioma)],
                [t.ruta, t.deA(g.recoger, g.entregar)],
                [t.diaCorto, diaTitulo(g.dia, idioma)],
              ]}
            />
          )}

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
          {abierta && respuestas.length && avisado ? (
            <Text style={LETRA.secundario} testID="camiones-no-contesta">
              {t.noContesta(avisado.camion.nombre)}
            </Text>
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
            <Pressable
              onPress={() => setCerrando(true)}
              accessibilityRole="button"
              testID="camiones-cerrar-carga"
              style={{ alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 }}
            >
              <Text style={[LETRA.secundario, { textDecorationLine: 'underline' }]}>
                {t.cerrarCarga}
              </Text>
            </Pressable>
          )}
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

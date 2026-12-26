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
import { Boton, COLOR, LETRA, Text, useSesion, useSondeo } from '@tumbite/movil';
import { Caja, EstadoDeCarga, PantallaDeCamiones } from './Armazon';
import { type ContratoVivo, TarjetaViva } from './TarjetaViva';
import { FotoCamion, MarcaVerificado, Reputacion, ResumenAcuerdo, Ruta } from './piezas';
import { diaLargo, nombreDePaso, textosCamiones } from './textos';

type Detalle = {
  carga: CargaPublicada;
  respuestas: RespuestaDeCamion[];
  avisado: { conductorId: string; camion: CamionPublico } | null;
  acuerdo: AcuerdoDeCamion | null;
  referencia: { desde: number; hasta: number; acuerdos: number } | null;
};

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard): la carga que publicó el cliente. Mientras
 * está abierta, los precios que le contestan (cada uno en su tarjeta, con su botón para escribirle).
 * Cuando aceptó un acuerdo, la tarjeta viva con la franja de cinco pasos. Se refresca sola.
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

  const chat = (conductorId: string, nombre: string) =>
    router.push({ pathname: '/haul/chat', params: { carga: id, conductor: conductorId, nombre } });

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
  return (
    <PantallaDeCamiones titulo={t.tuCarga} idioma={idioma} testID="pantalla-carga">
      {noEsta ? (
        <Text style={LETRA.cuerpo}>{noEsta}</Text>
      ) : !d ? (
        <EstadoDeCarga idioma={idioma} fallo={fallo} reintentar={() => void cargar()} />
      ) : acordado ? (
        contrato ? (
          <TarjetaViva contrato={contrato} idioma={idioma} alCambiar={() => void cargar()} />
        ) : (
          // Ya pagado y calificado hace días: queda el registro del flete.
          <Caja testID="camiones-flete-registrado">
            <Text style={[LETRA.tarjeta, { color: COLOR.exito }]}>
              {acordado.paso ? nombreDePaso(idioma, acordado.paso) : t.acordado}
            </Text>
            <ResumenAcuerdo acuerdo={acordado} idioma={idioma} />
          </Caja>
        )
      ) : (
        <>
          <Caja testID="camiones-carga-resumen">
            <Text style={LETRA.cuerpoFuerte}>{d.carga.queLleva}</Text>
            <Ruta recoger={d.carga.recoger} entregar={d.carga.entregar} />
            <Text style={LETRA.secundario}>{diaLargo(d.carga.dia, idioma)}</Text>
          </Caja>

          {d.carga.estado !== 'abierta' ? (
            <Text style={LETRA.cuerpo} testID="camiones-carga-estado">
              {d.carga.estado === 'vencida'
                ? t.vencida
                : d.carga.estado === 'contratada'
                  ? t.contratada
                  : t.cerrada}
            </Text>
          ) : (
            <Text style={LETRA.secundario} testID="camiones-avisados">
              {d.avisado && !d.respuestas.length
                ? t.avisadoA(d.avisado.camion.conductor)
                : `${d.carga.avisados > 0 ? `${t.avisados(d.carga.avisados)} ` : ''}${
                    d.respuestas.length ? '' : t.esperando
                  }`.trim()}
            </Text>
          )}

          {d.referencia ? (
            <Text style={LETRA.secundario} testID="camiones-referencia">
              {t.referencia(
                formatearMonto(d.referencia.desde, d.respuestas[0]?.moneda ?? 'USD', idioma),
                formatearMonto(d.referencia.hasta, d.respuestas[0]?.moneda ?? 'USD', idioma),
              )}
            </Text>
          ) : null}

          {d.respuestas.length ? (
            <Text style={LETRA.subtitulo} accessibilityRole="header">
              {t.preciosRecibidos}
            </Text>
          ) : null}
          {d.respuestas.map((r) => (
            <Caja key={r.conductorId} testID={`camiones-respuesta-${r.conductorId}`}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <FotoCamion camion={r.camion} estilo={{ width: 84, height: 66 }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={LETRA.tarjeta} numberOfLines={1}>
                    {r.conductor}
                  </Text>
                  <Text style={LETRA.secundario} numberOfLines={1}>
                    {`${r.camion.nombre} · ${r.camion.capacidad}`}
                  </Text>
                  <Reputacion camion={r.camion} idioma={idioma} />
                  {r.camion.verificado ? <MarcaVerificado idioma={idioma} /> : null}
                </View>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                }}
              >
                <Text style={[LETRA.secundario, { flex: 1 }]}>{t.precio}</Text>
                <Text style={LETRA.cifra} testID={`camiones-precio-${r.conductorId}`}>
                  {formatearMonto(r.precio, r.moneda, idioma)}
                </Text>
              </View>
              {r.sinLeer > 0 ? (
                <Text style={[LETRA.pequeno, { color: COLOR.marcaOscuro }]}>
                  {t.mensajesNuevos(r.sinLeer)}
                </Text>
              ) : null}
              <Boton
                texto={t.escribirle(r.conductor)}
                alTocar={() => chat(r.conductorId, r.conductor)}
                testID={`camiones-escribirle-${r.conductorId}`}
              />
            </Caja>
          ))}

          {d.avisado && !d.respuestas.some((r) => r.conductorId === d.avisado?.conductorId) ? (
            <Caja testID="camiones-avisado">
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <FotoCamion camion={d.avisado.camion} estilo={{ width: 84, height: 66 }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={LETRA.tarjeta}>{d.avisado.camion.conductor}</Text>
                  <Text style={LETRA.secundario}>
                    {`${d.avisado.camion.nombre} · ${d.avisado.camion.capacidad}`}
                  </Text>
                  {d.avisado.camion.verificado ? <MarcaVerificado idioma={idioma} /> : null}
                </View>
              </View>
              <Boton
                secundario
                texto={t.escribirle(d.avisado.camion.conductor)}
                alTocar={() =>
                  chat(d.avisado?.conductorId ?? '', d.avisado?.camion.conductor ?? '')
                }
                testID="camiones-escribirle-avisado"
              />
            </Caja>
          ) : null}

          {d.carga.estado === 'abierta' ? (
            cerrando ? (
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
            )
          ) : (
            <Boton
              texto={t.publicar}
              alTocar={() =>
                router.replace({ pathname: '/haul/new', params: { zona: d.carga.zonaId } })
              }
              testID="camiones-publicar-otra"
            />
          )}
        </>
      )}
    </PantallaDeCamiones>
  );
}

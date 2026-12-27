import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { type CamionPublico, ErrorApi } from '@tumbite/compartido';
import {
  Boton,
  BotonReportar,
  COLOR,
  FotosEnGrande,
  LETRA,
  RADIO,
  Text,
  TiraDeFotos,
  useSesion,
} from '@tumbite/movil';
import { EstadoDeCarga, PantallaDeCamiones } from './Armazon';
import {
  EstadoConexion,
  FotoCamion,
  MarcaRotc,
  MarcaVerificado,
  Reputacion,
  TarjetaConductor,
} from './piezas';
import { textosCamiones } from './textos';

/**
 * C-CAMIONES-CLASIFICADOS: la ficha de un camión (la segunda entrada: escoger de la lista). Foto,
 * capacidad, ciudad, si está conectado y su marca de verificado. Un solo botón: avisarle que lo
 * necesitas. Nunca un número de teléfono: el trato va por el chat.
 * C-CAMIONES-DISENO-APROBADO: pantallas `fichaOn` y `fichaOff` de la demostración.
 */
export function PantallaCamion() {
  const { api, idioma } = useSesion();
  const t = textosCamiones(idioma);
  // `carga`: viene de una carga suya a la que nadie contesta; sus datos ya van puestos.
  const { id, carga } = useLocalSearchParams<{ id: string; carga?: string }>();
  const [camion, setCamion] = useState<CamionPublico | null>(null);
  const [error, setError] = useState('');
  const [fallo, setFallo] = useState(false);
  const [grande, setGrande] = useState<number | null>(null);

  const cargar = useCallback(
    () =>
      api
        .pedir<{ camion: CamionPublico }>('GET', `/datos/camiones/${id}`)
        .then((r) => {
          setCamion(r.camion);
          setFallo(false);
        })
        .catch((e: unknown) => {
          if (e instanceof ErrorApi && e.estado === 404) setError(e.message);
          else setFallo(true);
        }),
    [api, id],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  return (
    <PantallaDeCamiones
      titulo={t.titulo}
      idioma={idioma}
      testID="pantalla-camion"
      pie={
        camion ? (
          <Boton
            // Conectado: «Pedir este camión», como en el diseño aprobado. Le llega el pedido a ESE camión
            // (aviso y notificación) y se acuerda el precio por el chat. No pasa por el despacho de Carga.
            texto={camion.conectado ? t.pedirEste : t.avisarle}
            alTocar={() =>
              router.push({
                pathname: '/haul/new',
                params: { zona: camion.zonaId, camion: camion.id, ...(carga ? { carga } : {}) },
              })
            }
            testID="camiones-avisarle"
          />
        ) : undefined
      }
    >
      {error ? (
        <Text style={LETRA.cuerpo} testID="camiones-camion-no-esta">
          {error}
        </Text>
      ) : !camion ? (
        <EstadoDeCarga idioma={idioma} fallo={fallo} reintentar={() => void cargar()} />
      ) : (
        <>
          {camion.fotos?.length ? (
            <View style={{ borderRadius: RADIO.m, overflow: 'hidden' }}>
              <TiraDeFotos
                fotos={camion.fotos}
                alto={200}
                idioma={idioma}
                alTocar={setGrande}
                testID="camiones-galeria"
              />
            </View>
          ) : (
            <FotoCamion
              camion={camion}
              estilo={{ width: '100%', height: camion.conectado ? 180 : 150 }}
            />
          )}
          <FotosEnGrande
            fotos={camion.fotos ?? []}
            abierta={grande}
            idioma={idioma}
            alCerrar={() => setGrande(null)}
          />
          <Text style={LETRA.titulo} accessibilityRole="header">
            {camion.nombre}
          </Text>
          <Text style={LETRA.secundario}>
            {[t.carga(camion.capacidad), camion.volumen, camion.ciudad].filter(Boolean).join(' · ')}
          </Text>
          {camion.conectado ? (
            <EstadoConexion conectado idioma={idioma} />
          ) : (
            <View
              testID="camiones-aviso-desconectado"
              style={{
                backgroundColor: COLOR.superficie,
                borderRadius: RADIO.m,
                paddingVertical: 10,
                paddingHorizontal: 12,
              }}
            >
              <Text
                style={{ fontSize: 13.5, lineHeight: 19, fontWeight: '600', color: COLOR.texto }}
              >
                {t.estaDesconectado}
              </Text>
            </View>
          )}
          {camion.verificado ? <MarcaVerificado idioma={idioma} entera /> : null}
          {camion.rotc ? <MarcaRotc idioma={idioma} /> : null}
          <TarjetaConductor
            nombre={camion.conductor}
            detalle={t.conductorDe}
            extra={<Reputacion camion={camion} idioma={idioma} />}
          />
          {camion.nota ? <Text style={LETRA.cuerpo}>{camion.nota}</Text> : null}
          {camion.nota || camion.foto ? <BotonReportar tipo="ficha_camion" id={camion.id} /> : null}
          <Text style={LETRA.secundario}>
            {camion.conectado ? t.siConectado : t.siDesconectado}
          </Text>
        </>
      )}
    </PantallaDeCamiones>
  );
}

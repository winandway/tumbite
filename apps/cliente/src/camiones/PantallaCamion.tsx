import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { type CamionPublico, ErrorApi } from '@tumbite/compartido';
import { Boton, Icono, LETRA, COLOR, Text, useSesion } from '@tumbite/movil';
import { EstadoDeCarga, PantallaDeCamiones } from './Armazon';
import { EstadoConexion, FotoCamion, MarcaVerificado, Reputacion } from './piezas';
import { textosCamiones } from './textos';

/**
 * C-CAMIONES-CLASIFICADOS: la ficha de un camión (la segunda entrada: escoger de la lista). Foto,
 * capacidad, ciudad, si está conectado y su marca de verificado. Un solo botón: avisarle que lo
 * necesitas. Nunca un número de teléfono: el trato va por el chat.
 */
export function PantallaCamion() {
  const { api, idioma } = useSesion();
  const t = textosCamiones(idioma);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [camion, setCamion] = useState<CamionPublico | null>(null);
  const [error, setError] = useState('');
  const [fallo, setFallo] = useState(false);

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
      titulo={camion?.nombre ?? t.titulo}
      idioma={idioma}
      testID="pantalla-camion"
      pie={
        camion ? (
          <Boton
            texto={t.avisarle(camion.conductor)}
            alTocar={() =>
              router.push({
                pathname: '/haul/new',
                params: { zona: camion.zonaId, camion: camion.id, conductor: camion.conductor },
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
          <FotoCamion camion={camion} estilo={{ width: '100%', height: 210 }} />
          <View style={{ gap: 4 }}>
            <Text style={LETRA.titulo} accessibilityRole="header">
              {camion.nombre}
            </Text>
            <Text style={LETRA.cuerpo}>{camion.capacidad}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icono nombre="location-outline" tamano={16} color={COLOR.textoSuave} />
              <Text style={[LETRA.secundario, { flexShrink: 1 }]}>{camion.ciudad}</Text>
            </View>
            <EstadoConexion conectado={camion.conectado} idioma={idioma} />
            <Reputacion camion={camion} idioma={idioma} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icono nombre="person-circle-outline" tamano={22} color={COLOR.texto} />
            <Text style={[LETRA.cuerpoFuerte, { flex: 1 }]}>{camion.conductor}</Text>
          </View>
          {camion.verificado ? <MarcaVerificado idioma={idioma} entera /> : null}
          {camion.nota ? <Text style={LETRA.cuerpo}>{camion.nota}</Text> : null}
          <Text style={LETRA.secundario}>{t.avisarleSub}</Text>
        </>
      )}
    </PantallaDeCamiones>
  );
}

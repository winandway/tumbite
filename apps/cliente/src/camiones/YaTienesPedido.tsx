import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { type CargaMia, ErrorApi, type Idioma } from '@tumbite/compartido';
import { Boton, COLOR, Icono, LETRA, Text, useSesion } from '@tumbite/movil';
import { Caja, PantallaDeCamiones } from './Armazon';
import { partesDelLugar } from './asistente';
import { diaTitulo, textosCamiones } from './textos';

/**
 * C-CAMIONES-ASISTENTE (Richard, 27 dic 2026: entró otra vez y no supo que su pedido seguía ahí) —
 * Venezuela, visible desde cualquier país. Quien ya tiene un pedido abierto lo ve al volver: lo sigue, lo
 * cambia, lo cancela o pide otro camión con los mismos datos.
 */
export function YaTienesPedido({
  carga: g,
  idioma,
  otro,
  alCancelar,
}: {
  carga: CargaMia;
  idioma: Idioma;
  /** El camión o la ciudad que tocó antes de llegar aquí. */
  otro: { camion: string; zona: string };
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const t = textosCamiones(idioma);
  const [preguntando, setPreguntando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const paraOtroCamion = Boolean(otro.camion && otro.camion !== g.camionId);
  const otraCiudad = Boolean(otro.zona && otro.zona !== g.zonaId);

  async function cancelar() {
    if (ocupado) return;
    setOcupado(true);
    setError('');
    try {
      await api.pedir('POST', `/datos/camiones/cargas/${g.id}/cerrar`, {});
      alCancelar();
    } catch (e) {
      setError(e instanceof ErrorApi && e.message ? e.message : t.noSeCerro);
      setOcupado(false);
    }
  }
  return (
    <PantallaDeCamiones titulo={t.titulo} idioma={idioma} testID="camiones-ya-tienes">
      <Text style={LETRA.titulo} accessibilityRole="header">
        {t.yaTienes}
      </Text>
      <Caja>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Icono nombre="cube-outline" tamano={26} color={COLOR.marca} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={LETRA.cuerpoFuerte}>{g.queLleva}</Text>
            <Text style={LETRA.secundario}>
              {t.deA(partesDelLugar(g.recoger).direccion, partesDelLugar(g.entregar).direccion)}
            </Text>
          </View>
        </View>
        <Text style={LETRA.secundario}>{diaTitulo(g.dia, idioma, g.hora)}</Text>
        <Text style={[LETRA.cuerpoFuerte, { color: COLOR.exito }]}>
          {t.avisadosYPrecios(g.avisados, g.respuestas)}
        </Text>
        <Boton
          texto={t.seguirPedido}
          alTocar={() => router.replace(`/haul/${g.id}`)}
          testID="camiones-seguir-pedido"
        />
      </Caja>
      <View style={{ gap: 6 }}>
        <Boton
          secundario
          texto={t.cambiarCarga}
          alTocar={() => router.push({ pathname: '/haul/new', params: { cambiar: g.id } })}
          testID="camiones-cambiar-carga"
        />
        <Text style={LETRA.secundario}>{t.seEnteran}</Text>
      </View>
      {preguntando ? (
        <View style={{ gap: 8 }}>
          <Text style={LETRA.cuerpo}>{t.cerrarCargaSeguro}</Text>
          {error ? (
            <Text style={[LETRA.secundario, { color: COLOR.error }]} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Boton
                secundario
                texto={t.no}
                alTocar={() => setPreguntando(false)}
                testID="camiones-cerrar-no"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Boton
                secundario
                texto={t.siCerrar}
                cargando={ocupado}
                alTocar={() => void cancelar()}
                testID="camiones-cerrar-si"
              />
            </View>
          </View>
        </View>
      ) : (
        <View style={{ gap: 6 }}>
          <Boton
            secundario
            texto={t.cerrarCarga}
            alTocar={() => setPreguntando(true)}
            testID="camiones-cerrar-carga"
          />
          <Text style={LETRA.secundario}>{t.nadieLoVe}</Text>
        </View>
      )}
      <Pressable
        onPress={() =>
          router.push({
            pathname: '/haul/new',
            params: {
              zona: otro.zona || g.zonaId,
              carga: g.id,
              ...(otraCiudad ? { otraCiudad: '1' } : {}),
              // La misma carga para otro camión conserva su día; una carga aparte pide el suyo.
              ...(paraOtroCamion ? { camion: otro.camion } : { otroDia: '1' }),
            },
          })
        }
        accessibilityRole="button"
        testID="camiones-otra-carga"
        style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center' }}
      >
        <Text style={[LETRA.cuerpoFuerte, { textDecorationLine: 'underline' }]}>{t.pedirOtro}</Text>
      </Pressable>
    </PantallaDeCamiones>
  );
}

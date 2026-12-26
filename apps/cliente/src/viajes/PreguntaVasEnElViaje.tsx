import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { ErrorApi, enIdioma } from '@tumbite/compartido';
import { Boton, C, Text, confirmarConSistema, useSesion } from '@tumbite/movil';
import { ANCHO_MAX, Tarjeta } from '../comida/piezas';
import { textoDistancia } from './distanciaConductor';
import { pila, textosParaOtro } from './paraOtro';
import { TEXTOS_MOTO } from './textos';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026, prueba manejando) — todos los países. El conductor inició a
 * más de 1 km de la recogida: «¿Ya vas en el viaje?». Va FIJA arriba, fuera de lo que se desliza: dentro
 * de la lista quedaba dos pantallas abajo, con el mapa atrapando el dedo, y el pasajero no la veía. No es
 * una ventana (nunca una encima de otra) y, por ir arriba, la barra de botones del teléfono no la tapa.
 * En un viaje para otra persona contesta quien lo pidió.
 */
export function PreguntaVasEnElViaje({
  viaje,
  alCambiar,
}: {
  viaje: {
    id: string;
    /** C-DISTANCIA-POR-PAIS: millas o kilómetros. */
    pais?: string | null;
    confirmarViaje?: { distanciaM: number } | null;
    paraOtro?: { nombre: string } | null;
  };
  alCambiar: () => void;
}) {
  const { api, idioma } = useSesion();
  const t = enIdioma(TEXTOS_MOTO, idioma);
  const tpo = textosParaOtro(idioma);
  const tercero = viaje.paraOtro ? pila(viaje.paraOtro.nombre) : '';
  const [enviando, setEnviando] = useState<'si' | 'no' | null>(null);
  const [error, setError] = useState('');
  // Contestó que no va: aquí mismo se le dice qué pasa ahora, hasta que lo cierre.
  const [dijoNo, setDijoNo] = useState(false);

  async function enviar(cual: 'si' | 'no') {
    setError('');
    setEnviando(cual);
    try {
      if (cual === 'si')
        await api.pedir('POST', `/datos/viajes/${viaje.id}/recogida-real`, { aceptar: true });
      else {
        await api.pedir('POST', `/datos/viajes/${viaje.id}/no-estoy-en-el-vehiculo`, {});
        setDijoNo(true);
      }
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setEnviando(null);
      alCambiar();
    }
  }
  async function noVa() {
    const q = tercero ? tpo.noAbordoConfirmar(tercero) : t.noAbordoConfirmar;
    if (await confirmarConSistema(q.pregunta, q.si, q.no)) await enviar('no');
  }

  const pregunta = viaje.confirmarViaje;
  if (!dijoNo && !pregunta) return null;
  return (
    <View
      style={{
        paddingHorizontal: 16,
        paddingTop: 12,
        width: '100%',
        maxWidth: ANCHO_MAX,
        alignSelf: 'center',
        flexShrink: 1,
      }}
    >
      {/* Con letra muy grande en un celular pequeño cede el texto (se desliza); los botones, uno debajo del
          otro y con su texto en los renglones que pida, quedan siempre enteros. */}
      <Tarjeta style={{ marginBottom: 4, flexShrink: 1 }}>
        {dijoNo ? (
          <View testID="viaje-confirmar-viaje-listo" style={{ gap: 8 }}>
            <Text style={{ color: C.secundario, fontWeight: '700' }}>{t.noAbordoListo}</Text>
            <Boton tipo="terciario" texto={t.entendido} alTocar={() => setDijoNo(false)} />
          </View>
        ) : pregunta ? (
          <View
            testID="viaje-confirmar-viaje"
            accessibilityLiveRegion="polite"
            style={{ gap: 8, flexShrink: 1 }}
          >
            <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 8 }}>
              <Text
                accessibilityRole="header"
                style={{ fontWeight: '700', fontSize: 18, color: C.secundario }}
              >
                {tercero ? tpo.vaEnElViaje(tercero) : t.vasEnElViaje}
              </Text>
              <Text style={{ color: '#666B73' }}>
                {tercero
                  ? tpo.vaEnElViajeTexto(
                      tercero,
                      textoDistancia(pregunta.distanciaM, idioma, viaje.pais),
                    )
                  : t.vasEnElViajeTexto(textoDistancia(pregunta.distanciaM, idioma, viaje.pais))}
              </Text>
            </ScrollView>
            <Boton
              texto={tercero ? tpo.vaEnElViajeSi(tercero) : t.vasEnElViajeSi}
              alTocar={() => void enviar('si')}
              cargando={enviando === 'si'}
              testID="viaje-confirmar-viaje-si"
            />
            <Boton
              tipo="terciario"
              icono="alert-circle-outline"
              texto={tercero ? tpo.noAbordoBoton : t.noAbordoBoton}
              alTocar={() => void noVa()}
              cargando={enviando === 'no'}
              testID="viaje-confirmar-viaje-no"
            />
            {error ? <Text style={{ color: C.primario }}>{error}</Text> : null}
          </View>
        ) : null}
      </Tarjeta>
    </View>
  );
}

import { useState } from 'react';
import { View } from 'react-native';
import { type CargaPublicada, ErrorApi, type Idioma } from '@tumbite/compartido';
import { Boton, COLOR, CampoFecha, LETRA, Text, useSesion } from '@tumbite/movil';
import { diaVale } from './logica';
import { textosCamiones } from './textos';

/**
 * C-CAMIONES-SEGUIR-LA-CARGA (27 dic 2026, dictado por Richard) — Venezuela, visible desde cualquier
 * país. El día de la carga se cambia debajo de su fila, sin abrir el formulario entero.
 */
export function CambiarDia({
  carga: g,
  idioma,
  aviso,
  alGuardar,
}: {
  carga: CargaPublicada;
  idioma: Idioma;
  /** Lo que les pasa a los precios o al acuerdo que ya le mandaron. */
  aviso?: string;
  /** Relee la carga; la fila ya se cerró. */
  alGuardar: () => unknown;
}) {
  const { api } = useSesion();
  const t = textosCamiones(idioma);
  // Vacía: el día de ahora ya se lee en la fila, y así no hay que borrarlo para escribir el nuevo.
  const [dia, setDia] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');

  async function guardar() {
    if (ocupado) return;
    if (!diaVale(dia, g.zonaHoraria)) return setError(t.faltaDia);
    setOcupado(true);
    setError('');
    try {
      if (dia !== g.dia) await api.pedir('PUT', `/datos/camiones/cargas/${g.id}/dia`, { dia });
      await alGuardar();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : t.sinRed);
      setOcupado(false);
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <CampoFecha
        etiqueta={t.diaNuevo}
        valor={dia}
        cambiar={(x) => {
          setDia(x);
          setError('');
        }}
        idioma={idioma}
        pais="VE"
        testID="camiones-dia-de-la-carga"
      />
      <Text style={LETRA.secundario}>{t.diaEnHora(g.ciudad)}</Text>
      {aviso ? <Text style={LETRA.secundario}>{aviso}</Text> : null}
      {error ? (
        <Text
          style={[LETRA.secundario, { color: COLOR.error }]}
          accessibilityRole="alert"
          testID="camiones-dia-error"
        >
          {error}
        </Text>
      ) : null}
      <Boton
        texto={t.guardarDia}
        cargando={ocupado}
        alTocar={() => void guardar()}
        testID="camiones-dia-guardar"
      />
    </View>
  );
}

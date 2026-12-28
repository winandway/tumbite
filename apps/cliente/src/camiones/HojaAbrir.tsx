import { View } from 'react-native';
import type { Idioma } from '@tumbite/compartido';
import { Boton, LETRA, Text } from '@tumbite/movil';
import { HojaAbajo } from '../inicio/HojaAbajo';
import { textosCamiones } from './textos';

/**
 * C-CAMIONES-SEGUIR-LA-CARGA (27 dic 2026, pedido expreso de Richard: la abrió sin querer y avisó a dos
 * camiones más) — Venezuela, visible desde cualquier país. Antes de avisarles a los demás dice a cuántos
 * les llega. El aviso no se puede recoger: por eso esta hoja, y ninguna otra de Camiones, pregunta.
 */
export function HojaAbrir({
  otros,
  nombre,
  ciudad,
  idioma,
  ocupado,
  alAvisar,
  alDejar,
}: {
  /** A cuántos camiones más les llega; `null` = cerrada. */
  otros: number | null;
  /** El conductor que ya la tiene; vacío si su camión ya no está. */
  nombre: string;
  ciudad: string;
  idioma: Idioma;
  ocupado: boolean;
  alAvisar: () => void;
  alDejar: () => void;
}) {
  const t = textosCamiones(idioma);
  const n = otros ?? 0;
  return (
    <HojaAbajo
      visible={otros !== null}
      alCerrar={alDejar}
      titulo={t.abrirATodos}
      testID="camiones-abrir-hoja"
    >
      <View style={{ gap: 12 }}>
        <Text style={LETRA.cuerpo}>{t.aCuantosMas(n, nombre, ciudad)}</Text>
        <Boton
          texto={t.avisarles(n)}
          cargando={ocupado}
          alTocar={alAvisar}
          testID="camiones-abrir-si"
        />
        <Boton
          secundario
          texto={t.dejarlaSolo(nombre)}
          alTocar={ocupado ? () => undefined : alDejar}
          testID="camiones-abrir-no"
        />
      </View>
    </HojaAbajo>
  );
}

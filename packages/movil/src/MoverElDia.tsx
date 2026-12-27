import { type ReactNode, useState } from 'react';
import { Pressable, View } from 'react-native';
import { type AcuerdoDeCamion, ErrorApi, type Idioma, diaLegible } from '@tumbite/compartido';
import { Boton } from './ui';
import { CampoFecha } from './CampoFecha';
import { Text } from './diseno';
import { useSesion } from './sesion';
import { COLOR, LETRA } from './tokens';

const T = {
  es: {
    mover: 'Mover el día',
    dia: 'Día nuevo',
    propone: (x: string) => `Proponérselo a ${x}`,
    espera: (x: string, nuevo: string, dia: string) =>
      `Le propusiste el ${nuevo} a ${x}. Mientras contesta, el flete sigue para el ${dia}.`,
    retirar: 'Quitar la propuesta',
    te: (x: string, nuevo: string) => `${x} te propone mover el flete al ${nuevo}`,
    igual: 'El precio y lo demás quedan igual.',
    aceptar: (nuevo: string) => `Aceptar el ${nuevo}`,
    dejar: (dia: string) => `Dejarlo para el ${dia}`,
    sinRed: 'Sin conexión. Intenta otra vez.',
  },
  en: {
    mover: 'Move the day',
    dia: 'New day',
    propone: (x: string) => `Suggest it to ${x}`,
    espera: (x: string, nuevo: string, dia: string) =>
      `You suggested ${nuevo} to ${x}. Until they answer, the haul is still set for ${dia}.`,
    retirar: 'Remove the suggestion',
    te: (x: string, nuevo: string) => `${x} wants to move the haul to ${nuevo}`,
    igual: 'The price and everything else stay the same.',
    aceptar: (nuevo: string) => `Accept ${nuevo}`,
    dejar: (dia: string) => `Keep it on ${dia}`,
    sinRed: 'No connection. Try again.',
  },
};

/**
 * C-CAMIONES-PERMISOS (26 dic 2026) — Venezuela. La guía puede no salir a tiempo: cualquiera de los dos
 * propone otro día y el otro lo acepta, sin perder el acuerdo. La misma pieza en la app y en Driver; solo
 * sale antes de recoger la carga.
 */
export function MoverElDia({
  acuerdo: a,
  soy,
  idioma,
  pais,
  alCambiar,
  nota,
}: {
  acuerdo: Pick<
    AcuerdoDeCamion,
    'id' | 'dia' | 'diaPropuesto' | 'paso' | 'enDisputa' | 'cliente' | 'conductor'
  >;
  soy: 'cliente' | 'conductor';
  idioma: Idioma;
  pais?: string | null;
  alCambiar: () => unknown;
  /** Algo que conviene ver del día que se escoge («ya tienes otro flete ese día»). */
  nota?: (dia: string) => ReactNode;
}) {
  const { api } = useSesion();
  const en = idioma === 'en' ? 'en' : 'es';
  // eslint-disable-next-line security/detect-object-injection -- `en` es 'es' o 'en'.
  const t = T[en];
  const [abierto, setAbierto] = useState(false);
  const [dia, setDia] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  if (a.paso !== 'contratado' || a.enDisputa) return null;
  const otro = soy === 'cliente' ? a.conductor : a.cliente;
  const p = a.diaPropuesto;

  async function mandar(ruta: string, cuerpo: object) {
    if (ocupado) return;
    setOcupado(true);
    setError('');
    try {
      await api.pedir(
        'POST',
        `/datos/camiones/acuerdos/${encodeURIComponent(a.id)}/${ruta}`,
        cuerpo,
      );
      setAbierto(false);
      setDia('');
      await alCambiar();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : t.sinRed);
      if (e instanceof ErrorApi && e.estado === 409) await alCambiar();
    } finally {
      setOcupado(false);
    }
  }
  const contestar = (acepta: boolean) =>
    void mandar('dia/respuesta', { acepta, dia: p?.dia ?? '' });
  const elError = error ? (
    <Text style={[LETRA.secundario, { color: COLOR.error }]} accessibilityRole="alert">
      {error}
    </Text>
  ) : null;

  if (p && p.por !== soy)
    return (
      <View style={{ gap: 8 }} testID="camiones-dia-propuesto">
        <Text style={LETRA.cuerpoFuerte}>{t.te(otro, diaLegible(p.dia, en))}</Text>
        <Text style={LETRA.secundario}>{t.igual}</Text>
        {nota?.(p.dia)}
        <Boton
          texto={t.aceptar(diaLegible(p.dia, en))}
          cargando={ocupado}
          alTocar={() => contestar(true)}
          testID="camiones-dia-aceptar"
        />
        <Boton
          secundario
          texto={t.dejar(diaLegible(a.dia, en))}
          alTocar={() => contestar(false)}
          testID="camiones-dia-dejar"
        />
        {elError}
      </View>
    );
  if (p)
    return (
      <View testID="camiones-dia-espera">
        <Text style={LETRA.secundario}>
          {t.espera(otro, diaLegible(p.dia, en), diaLegible(a.dia, en))}
        </Text>
        <Enlace texto={t.retirar} alTocar={() => contestar(false)} testID="camiones-dia-retirar" />
        {elError}
      </View>
    );
  if (!abierto)
    return <Enlace texto={t.mover} alTocar={() => setAbierto(true)} testID="camiones-dia-mover" />;
  return (
    <View style={{ gap: 8 }} testID="camiones-dia-elegir">
      <CampoFecha
        etiqueta={t.dia}
        valor={dia}
        cambiar={(x) => {
          setDia(x);
          setError('');
        }}
        idioma={idioma}
        pais={pais ?? 'VE'}
        error={error}
        testID="camiones-dia-nuevo"
      />
      {dia ? nota?.(dia) : null}
      <Boton
        secundario
        texto={t.propone(otro)}
        cargando={ocupado}
        alTocar={() => (dia ? void mandar('dia', { dia }) : undefined)}
        testID="camiones-dia-proponer"
      />
    </View>
  );
}

function Enlace({
  texto,
  alTocar,
  testID,
}: {
  texto: string;
  alTocar: () => void;
  testID: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      testID={testID}
      style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}
    >
      <Text style={[LETRA.secundario, { textDecorationLine: 'underline' }]}>{texto}</Text>
    </Pressable>
  );
}

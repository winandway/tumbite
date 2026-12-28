import { useState } from 'react';
import { View } from 'react-native';
import {
  type Idioma,
  LARGO_LUGAR,
  LARGO_QUE_LLEVA,
  textoFijarEnMapa,
  textosPuntoExacto,
} from '@tumbite/compartido';
import {
  COLOR,
  Campo,
  CampoDireccion,
  CampoFecha,
  CampoHora,
  LETRA,
  Opciones,
  Text,
  useSesion,
} from '@tumbite/movil';
import {
  type Borrador,
  PASOS,
  type Paso,
  type Punta,
  hoyYManana,
  partesDelLugar,
} from './asistente';
import { buscadorConBarrios } from './barrios';
import type { Punto } from './logica';
import { textosCamiones } from './textos';

/**
 * C-CAMIONES-ASISTENTE (Richard, 27 dic 2026) — Venezuela, visible desde cualquier país. Las cuatro
 * preguntas de «Pedir un camión», una por pantalla. La casilla se abre sola con su teclado, y tocar un
 * lugar de la lista pasa a la siguiente.
 */
type Comun = {
  b: Borrador;
  cambiar: (parte: Partial<Borrador>) => void;
  idioma: Idioma;
  error: string;
};

/** Cuánto lleva del pedido. */
export function Progreso({ paso }: { paso: Paso }) {
  const hechos = PASOS.indexOf(paso) + 1;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: PASOS.length, now: hechos }}
      testID="camiones-progreso"
      style={{ height: 6, borderRadius: 3, backgroundColor: COLOR.superficie, overflow: 'hidden' }}
    >
      <View
        style={{
          height: 6,
          borderRadius: 3,
          width: `${(hechos / PASOS.length) * 100}%`,
          backgroundColor: COLOR.exito,
        }}
      />
    </View>
  );
}

export function PreguntaQue({ b, cambiar, idioma, error }: Comun) {
  const t = textosCamiones(idioma);
  return (
    <Campo
      etiqueta={t.queLlevas}
      placeholder={t.queLlevasEjemplo}
      value={b.queLleva}
      onChangeText={(queLleva) => cambiar({ queLleva })}
      maxLength={LARGO_QUE_LLEVA}
      multiline
      autoFocus
      error={error}
      testID="camiones-que-llevas"
    />
  );
}

export function PreguntaLugar({
  punta,
  b,
  cambiar,
  idioma,
  error,
  pais,
  cerca,
  zona,
  ciudad,
  alTocar,
  alSinPunto,
  alMapa,
}: Comun & {
  punta: Punta;
  pais: string;
  cerca: Punto;
  zona: string;
  ciudad: string;
  /** Tocó un lugar con su punto: se pasa a la siguiente en ese mismo toque. */
  alTocar: () => void;
  /** Escogió un nombre que no tiene punto: se abre el mapa. */
  alSinPunto: (nombre: string) => void;
  alMapa: () => void;
}) {
  const t = textosCamiones(idioma);
  const { api } = useSesion();
  const recoge = punta === 'recoger';
  const marcado = Boolean(recoge ? b.puntoRecoger : b.puntoEntregar);
  return (
    <>
      <CampoDireccion
        etiqueta={recoge ? t.recoger : t.entregar}
        valor={partesDelLugar(recoge ? b.recoger : b.entregar).direccion}
        cambiar={(x) =>
          cambiar(
            recoge ? { recoger: x, puntoRecoger: null } : { entregar: x, puntoEntregar: null },
          )
        }
        alElegir={(d) =>
          cambiar(
            recoge
              ? { recoger: d.direccion, puntoRecoger: d.punto }
              : { entregar: d.direccion, puntoEntregar: d.punto },
          )
        }
        pais={pais}
        cerca={cerca}
        // Barrios primero (C-CAMIONES-BARRIOS).
        pedir={buscadorConBarrios({
          pedir: api.pedir.bind(api) as never,
          zona,
          ciudad,
          usarEscrito: t.usarEscrito,
          alTocar,
          alSinPunto,
        })}
        enMapa={{
          texto: textoFijarEnMapa(idioma, recoge ? 'recogida' : 'entrega', marcado),
          marcado,
          ajustar: textosPuntoExacto(idioma).ajustar,
          abrir: alMapa,
          testID: `camiones-${punta}-en-mapa`,
        }}
        maxLength={LARGO_LUGAR}
        autoFocus
        error={error}
        testID={`camiones-${punta}`}
      />
      <Text style={LETRA.secundario} testID="camiones-solo-el-sector">
        {t.soloElSector}
      </Text>
      <Text style={LETRA.pequeno} testID="camiones-credito-barrios">
        {t.creditoBarrios}
      </Text>
    </>
  );
}

export function PreguntaCuando({
  b,
  cambiar,
  idioma,
  error,
  errorHora,
  pais,
  ciudad,
  zonaHoraria,
  aMedias,
}: Comun & {
  errorHora: string;
  pais: string;
  ciudad: string;
  zonaHoraria: string | null | undefined;
  aMedias: (si: boolean) => void;
}) {
  const t = textosCamiones(idioma);
  const dias = hoyYManana(zonaHoraria);
  const suyo =
    b.dia && b.dia === dias?.hoy ? 'hoy' : b.dia && b.dia === dias?.manana ? 'manana' : '';
  const [otro, setOtro] = useState(false);
  const elegido = otro || !dias || (b.dia && !suyo) ? 'otro' : suyo;
  // Al tocar «Cualquier hora» lo escrito en la hora vuelve en blanco.
  const [vez, setVez] = useState(0);
  return (
    <>
      <Opciones
        etiqueta={t.dia}
        opciones={[
          ...(dias
            ? [
                { valor: 'hoy', texto: t.hoy },
                { valor: 'manana', texto: t.manana },
              ]
            : []),
          { valor: 'otro', texto: t.otroDia },
        ]}
        valor={elegido}
        cambiar={(x) => {
          // Tocar el que ya está escogido no lo quita.
          if (!x) return;
          setOtro(x === 'otro');
          if (dias && x === 'hoy') cambiar({ dia: dias.hoy });
          if (dias && x === 'manana') cambiar({ dia: dias.manana });
        }}
        testID="camiones-que-dia"
      />
      {elegido === 'otro' ? (
        <CampoFecha
          etiqueta={t.dia}
          valor={b.dia}
          cambiar={(dia) => {
            // Al borrar el que venía puesto, la casilla sigue ahí para escribir otro.
            setOtro(true);
            cambiar({ dia });
          }}
          idioma={idioma}
          pais={pais}
          error={error}
          testID="camiones-dia"
        />
      ) : error ? (
        <Text style={[LETRA.secundario, { color: COLOR.error }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <CampoHora
        key={vez}
        etiqueta={t.horaDe(ciudad)}
        valor={b.hora}
        cambiar={(hora) => cambiar({ hora, cualquierHora: '' })}
        idioma={idioma}
        error={errorHora}
        aMedias={aMedias}
        testID="camiones-hora"
      />
      <Opciones
        etiqueta={t.cualquierHora}
        opciones={[{ valor: 'si', texto: t.cualquierHora }]}
        valor={b.cualquierHora}
        cambiar={() => {
          // Se queda escogida: se cambia escribiendo una hora.
          cambiar({ cualquierHora: 'si', hora: '' });
          aMedias(false);
          setVez((n) => n + 1);
        }}
        testID="camiones-cualquier-hora"
      />
    </>
  );
}

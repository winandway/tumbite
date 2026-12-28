import { useState } from 'react';
import { View } from 'react-native';
import { type Idioma, horaEscrita, horaLegible, leerHora } from '@tumbite/compartido';
import { Opciones } from './OpcionesUnToque';
import { Campo } from './ui';

/**
 * C-CAMIONES-HORA (Richard, 27 dic 2026) — todos los países. La casilla de la hora: se escribe «8» u
 * «830» con el teclado numérico y se toca a. m. o p. m. Recibe y entrega «HH:MM» (24 horas), o vacío.
 */
export function CampoHora({
  etiqueta,
  valor,
  cambiar,
  idioma,
  error,
  aMedias,
  testID,
}: {
  etiqueta: string;
  /** «HH:MM» o vacío. */
  valor: string;
  cambiar: (hora: string) => void;
  idioma: Idioma;
  error?: string;
  /** Lo escrito no es una hora: quien guarda tiene que decirlo, no perderlo en silencio. */
  aMedias?: (si: boolean) => void;
  testID: string;
}) {
  const en = idioma === 'en' ? 'en' : 'es';
  const [texto, setTexto] = useState(() => horaEscrita(valor));
  const [mitad, setMitad] = useState<'' | 'am' | 'pm'>('');
  const [vista, setVista] = useState(valor);
  // Un borrador recuperado o los datos de otra carga: se refleja; lo que se está escribiendo no se pisa.
  if (vista !== valor) {
    setVista(valor);
    if (valor !== leerHora(texto, mitad)) {
      setTexto(horaEscrita(valor));
      setMitad('');
    }
  }
  const poner = (x: string, m: '' | 'am' | 'pm') => {
    setTexto(x);
    setMitad(m);
    const hora = leerHora(x, m);
    aMedias?.(Boolean(x) && !hora);
    setVista(hora);
    if (hora !== valor) cambiar(hora);
  };
  const elegida = valor ? (Number(valor.slice(0, 2)) >= 12 ? 'pm' : 'am') : mitad;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
      <View style={{ flex: 1 }}>
        <Campo
          etiqueta={etiqueta}
          value={texto}
          onChangeText={(x) => poner(x.replace(/[^\d:]/g, '').slice(0, 5), mitad)}
          onBlur={() => valor && setTexto(horaEscrita(valor))}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={5}
          autoCorrect={false}
          placeholder="8:00"
          error={error}
          testID={testID}
        />
      </View>
      {/* Debajo del renglón de la etiqueta, a la altura de la casilla. */}
      <View style={{ paddingTop: 30 }}>
        <Opciones
          etiqueta={etiqueta}
          opciones={[
            { valor: 'am', texto: horaLegible('08:00', en).slice(5) },
            { valor: 'pm', texto: horaLegible('20:00', en).slice(5) },
          ]}
          valor={elegida}
          cambiar={(m) => {
            const nueva = (m || elegida) as '' | 'am' | 'pm';
            // «13» ya dice la tarde: al tocar a. m. queda la 1:00, no se ignora el toque.
            poner(valor ? horaEscrita(valor) : texto, nueva);
          }}
          testID={`${testID}-mitad`}
        />
      </View>
    </View>
  );
}

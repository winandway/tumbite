import { Pressable, View } from 'react-native';
import type { Idioma } from '@tumbite/compartido';
import { COLOR, LETRA, RADIO, Text } from '@tumbite/movil';
import { type Borrador, type Extra, type Paso, loQuePuso, partesDelLugar } from './asistente';
import { diaTitulo, textosCamiones } from './textos';

type Renglon = {
  nombre: string;
  dato: string;
  nota?: string;
  alTocar: () => void;
  testID: string;
};

/** Una tarjeta de filas: la fila entera se toca, y dice «Cambiar» o «Agregar». */
function Filas({ filas, idioma }: { filas: Renglon[]; idioma: Idioma }) {
  const t = textosCamiones(idioma);
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: COLOR.borde,
        borderRadius: RADIO.l,
        backgroundColor: COLOR.blanco,
        paddingHorizontal: 14,
      }}
    >
      {filas.map((f, i) => (
        <Pressable
          key={f.nombre}
          onPress={f.alTocar}
          accessibilityRole="button"
          testID={f.testID}
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12,
            minHeight: 48,
            paddingVertical: 12,
            borderTopWidth: i ? 1 : 0,
            borderTopColor: COLOR.borde,
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={f.dato ? LETRA.secundario : LETRA.cuerpoFuerte}>{f.nombre}</Text>
            {f.dato ? <Text style={LETRA.cuerpoFuerte}>{f.dato}</Text> : null}
            {f.nota ? <Text style={LETRA.pequeno}>{f.nota}</Text> : null}
          </View>
          <Text style={[LETRA.secundario, { textDecorationLine: 'underline' }]}>
            {f.dato ? t.cambiarFila : t.agregar}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * C-CAMIONES-ASISTENTE (Richard, 27 dic 2026) — Venezuela, visible desde cualquier país. El pedido entero
 * antes de enviarlo: ya se puede enviar, y lo opcional se agrega solo si quiere.
 */
export function ResumenCarga({
  b,
  idioma,
  unSoloCamion,
  irA,
  abrir,
}: {
  b: Borrador;
  idioma: Idioma;
  /** Lo pidió desde la ficha de un camión: no se le pregunta qué tipo quiere. */
  unSoloCamion: boolean;
  irA: (paso: Paso) => void;
  abrir: (extra: Extra) => void;
}) {
  const t = textosCamiones(idioma);
  const extras: [Extra, string][] = [
    ['fotos', t.fotos],
    ...(unSoloCamion ? [] : [['tipo', t.tipoDeCamion] as [Extra, string]]),
    ['ayudantes', t.ayudantes],
    ['pisos', t.pisoYAscensor],
    ['referencia', t.puntoDeReferencia],
    ['recibe', t.quienRecibeFila],
    ['peso', t.pesoYTipo],
  ];
  const cuando = diaTitulo(b.dia, idioma, b.hora);
  return (
    <>
      <Filas
        idioma={idioma}
        filas={[
          {
            nombre: t.queLlevas,
            dato: b.queLleva.trim(),
            alTocar: () => irA('que'),
            testID: 'camiones-fila-que',
          },
          {
            nombre: t.recoger,
            dato: partesDelLugar(b.recoger).direccion,
            nota: b.puntoRecoger ? '' : t.sinPunto,
            alTocar: () => irA('recoger'),
            testID: 'camiones-fila-recoger',
          },
          {
            nombre: t.entregar,
            dato: partesDelLugar(b.entregar).direccion,
            nota: b.puntoEntregar ? '' : t.sinPunto,
            alTocar: () => irA('entregar'),
            testID: 'camiones-fila-entregar',
          },
          {
            nombre: t.diaYHora,
            dato: b.hora ? cuando : `${cuando} · ${t.cualquierHora}`,
            alTocar: () => irA('cuando'),
            testID: 'camiones-fila-cuando',
          },
        ]}
      />
      <Text style={LETRA.cuerpoFuerte}>{t.siQuieres}</Text>
      <Filas
        idioma={idioma}
        filas={extras.map(([extra, nombre]) => ({
          nombre,
          dato: loQuePuso(extra, b, idioma, t),
          alTocar: () => abrir(extra),
          testID: `camiones-extra-${extra}`,
        }))}
      />
    </>
  );
}

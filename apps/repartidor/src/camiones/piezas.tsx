import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import {
  ErrorApi,
  type Idioma,
  type PasoCamion,
  enIdioma,
  formatearMonto,
} from '@tumbite/compartido';
import {
  BotonDriver,
  COLOR,
  CifraDriver,
  FilaMonto,
  Icono,
  LETRA,
  type NombreIcono,
  RADIO,
  Text,
} from '@tumbite/movil';
import { type Reparto, faltaSaldo, franja } from './logica';
import { TEXTOS_CAMIONES } from './textos';

export const useTextos = (idioma: Idioma) => enIdioma(TEXTOS_CAMIONES, idioma);

/** Lo que falló, en palabras; `saldo` si se arregla recargando. */
export type Fallo = { texto: string; saldo?: boolean };
export function falloDe(x: unknown, idioma: Idioma): Fallo {
  if (x instanceof ErrorApi && !x.sinConexion) return { texto: x.message, saldo: faltaSaldo(x) };
  return { texto: enIdioma(TEXTOS_CAMIONES, idioma).sinRed };
}

export function LineaFallo({
  fallo,
  idioma,
  alRecargar,
  testID = 'camiones-error',
}: {
  fallo: Fallo | null;
  idioma: Idioma;
  alRecargar?: () => void;
  testID?: string;
}) {
  const t = useTextos(idioma);
  if (!fallo) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text
        accessibilityRole="alert"
        testID={testID}
        style={[LETRA.secundario, { color: COLOR.error }]}
      >
        {fallo.texto}
      </Text>
      {fallo.saldo && alRecargar ? (
        <BotonDriver
          variante="negro"
          texto={t.recargar}
          alTocar={alRecargar}
          testID="camiones-recargar"
        />
      ) : null}
    </View>
  );
}

/**
 * Lo que gana el conductor, en verde sobre su tarjeta verde suave; el precio y la comisión de Divoox,
 * aparte, como descuento en tinta neutra (el rojo es solo de las deudas).
 */
export function TarjetaGanancia({
  reparto,
  moneda,
  idioma,
  conNota,
}: {
  reparto: Reparto;
  moneda: string;
  idioma: Idioma;
  conNota?: boolean;
}) {
  const t = useTextos(idioma);
  const letra = [LETRA.secundario, { color: COLOR.texto }];
  return (
    <View style={{ gap: 8 }}>
      <View
        testID="camiones-ganancia"
        accessibilityLiveRegion="polite"
        style={{
          backgroundColor: COLOR.exitoSuave,
          borderColor: COLOR.exitoBorde,
          borderWidth: 1,
          borderRadius: RADIO.l,
          paddingHorizontal: 14,
          paddingVertical: 12,
        }}
      >
        <Text style={[LETRA.secundario, { color: COLOR.exito }]}>{t.tuGanancia}</Text>
        <CifraDriver
          verde
          tamano={32}
          texto={formatearMonto(reparto.ganancia, moneda, idioma)}
          testID="camiones-ganancia-monto"
        />
      </View>
      <FilaMonto
        etiqueta={t.precioAcordado}
        monto={formatearMonto(reparto.precio, moneda, idioma)}
        estiloEtiqueta={letra}
        estiloMonto={letra}
      />
      <FilaMonto
        etiqueta={t.comision}
        monto={`−${formatearMonto(reparto.comision, moneda, idioma)}`}
        estiloEtiqueta={letra}
        estiloMonto={letra}
        testIDMonto="camiones-comision"
      />
      {conNota ? <Text style={LETRA.pequeno}>{t.comisionNota}</Text> : null}
    </View>
  );
}

/** La franja verde de cinco pasos, con su nombre debajo y el actual marcado. */
export function FranjaPasos({ paso, idioma }: { paso: PasoCamion | null; idioma: Idioma }) {
  const pasos = franja(paso, idioma);
  const van = pasos.filter((p) => p.hecho).length;
  return (
    <View
      testID="camiones-franja"
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: pasos.length, now: van }}
      style={{ flexDirection: 'row', gap: 4 }}
    >
      {pasos.map((p) => (
        <View
          key={p.paso}
          testID={`camiones-paso-${p.paso}`}
          style={{ flex: 1, minWidth: 0, gap: 6 }}
        >
          <View
            style={{
              height: 8,
              borderRadius: 4,
              backgroundColor: p.hecho ? COLOR.exito : COLOR.exitoSuave,
              borderWidth: p.hecho ? 0 : 1,
              borderColor: COLOR.exitoBorde,
            }}
          />
          <Text
            maxFontSizeMultiplier={1.1}
            style={[
              LETRA.pequeno,
              { fontSize: 11, lineHeight: 14, textAlign: 'center' },
              p.hecho ? { color: COLOR.exito } : null,
              p.actual ? { fontWeight: '800' } : null,
            ]}
          >
            {p.nombre}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Un aviso suave (amarillo), sin botón ni casilla: informa y no frena. */
export function AvisoSuave({
  titulo,
  children,
  testID,
}: {
  titulo?: string;
  children?: ReactNode;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: COLOR.avisoSuave,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 4,
      }}
    >
      {titulo ? (
        <Text style={[LETRA.secundario, { color: COLOR.texto, fontWeight: '700' }]}>{titulo}</Text>
      ) : null}
      {typeof children === 'string' ? (
        <Text style={[LETRA.secundario, { color: COLOR.texto }]}>{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

/** Una salida discreta, en texto, con su área de toque completa. */
export function EnlaceSuave({
  texto,
  alTocar,
  icono,
  testID,
}: {
  texto: string;
  alTocar: () => void;
  icono?: NombreIcono;
  testID: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={texto}
      testID={testID}
      style={({ pressed }) => ({
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {icono ? <Icono nombre={icono} tamano={18} color={COLOR.textoSuave} /> : null}
      <Text style={[LETRA.secundario, { flexShrink: 1, fontWeight: '600' }]}>{texto}</Text>
    </Pressable>
  );
}

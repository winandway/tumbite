import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import {
  ErrorApi,
  type Idioma,
  type PasoCamion,
  enIdioma,
  formatearMonto,
  type PrecioReferencia,
  textoPrecioReferencia,
  textoTeQuedaReferencia,
  textoValeHasta,
} from '@tumbite/compartido';
import {
  BarraQueLate,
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
import { type FichaDeCamion, type Reparto, faltaSaldo, franja, porcentajeDe } from './logica';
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
 * Lo que gana el conductor, en verde sobre su tarjeta verde suave, con el precio y la comisión de
 * Divoox debajo, dentro de la misma tarjeta; la comisión, que es lo que se le descuenta, en rojo.
 */
export function TarjetaGanancia({
  reparto,
  moneda,
  idioma,
  conNota,
  sinAcordar = conNota,
}: {
  reparto: Reparto;
  moneda: string;
  idioma: Idioma;
  /** Mientras escribe su precio: todavía no está acordado. */
  conNota?: boolean;
  /** Ya envió su precio y el cliente no lo ha aceptado: tampoco es un «Precio acordado». */
  sinAcordar?: boolean;
}) {
  const t = useTextos(idioma);
  const letra = { fontSize: 13.5, lineHeight: 19, color: COLOR.texto };
  // Sin la comisión de la ciudad no se anuncia una ganancia: la cifra todavía no es la final.
  if (reparto.comisionPorConfirmar)
    return (
      <View testID="camiones-ganancia-por-confirmar" style={{ gap: 4 }}>
        <FilaMonto
          etiqueta={sinAcordar ? t.tuPrecioFila : t.precioAcordado}
          monto={formatearMonto(reparto.precio, moneda, idioma)}
          estiloEtiqueta={letra}
          estiloMonto={letra}
        />
        <Text style={LETRA.secundario}>{t.gananciaPorConfirmar}</Text>
      </View>
    );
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
          padding: 14,
          gap: 4,
        }}
      >
        <Text style={[LETRA.pequeno, { fontWeight: '700', color: COLOR.exito }]}>
          {t.tuGanancia}
        </Text>
        <CifraDriver
          verde
          tamano={34}
          texto={formatearMonto(reparto.ganancia, moneda, idioma)}
          testID="camiones-ganancia-monto"
        />
        <FilaMonto
          etiqueta={sinAcordar ? t.tuPrecioFila : t.precioAcordado}
          monto={formatearMonto(reparto.precio, moneda, idioma)}
          estiloEtiqueta={letra}
          estiloMonto={letra}
        />
        <FilaMonto
          etiqueta={t.comision(porcentajeDe(reparto))}
          monto={`−${formatearMonto(reparto.comision, moneda, idioma)}`}
          estiloEtiqueta={letra}
          estiloMonto={[letra, { color: COLOR.error }]}
          testIDMonto="camiones-comision"
        />
      </View>
      {conNota ? <Text style={LETRA.pequeno}>{t.comisionNota}</Text> : null}
    </View>
  );
}

/**
 * El precio escrito y lo que gana, pegados encima de «Enviar mi precio» mientras el teclado está abierto. En
 * un teléfono pequeño (360 × 640) la casilla y la tarjeta de la ganancia quedan arriba, fuera de la vista o
 * debajo de la cabecera: sin esto enviaría una cifra que no está viendo, sin saber cuánto le queda.
 */
export function PrecioALaVista({
  precio,
  reparto,
  malo,
  moneda,
  idioma,
}: {
  precio: number | null;
  /** Lo que gana con ESE precio; sin él, o con la comisión por confirmar, no se anuncia ganancia. */
  reparto: Reparto | null;
  /** Tocó enviar sin un precio que valga: el motivo de la casilla también queda arriba, fuera de la vista. */
  malo: boolean;
  moneda: string;
  idioma: Idioma;
}) {
  const t = useTextos(idioma);
  if (!precio)
    return malo ? (
      <Text
        testID="camiones-precio-malo-a-la-vista"
        style={[LETRA.pequeno, { color: COLOR.error, paddingBottom: 6 }]}
      >
        {t.precioMalo}
      </Text>
    ) : null;
  return (
    <View accessible testID="camiones-precio-a-la-vista" style={{ paddingBottom: 6 }}>
      <FilaMonto
        etiqueta={t.tuPrecioFila}
        monto={formatearMonto(precio, moneda, idioma)}
        estiloEtiqueta={LETRA.cuerpoFuerte}
        estiloMonto={LETRA.cuerpoFuerte}
      />
      {reparto && !reparto.comisionPorConfirmar ? (
        <FilaMonto
          etiqueta={t.tuGanancia}
          monto={formatearMonto(reparto.ganancia, moneda, idioma)}
          estiloEtiqueta={[LETRA.cuerpoFuerte, { color: COLOR.exito }]}
          estiloMonto={[LETRA.cuerpoFuerte, { color: COLOR.exito }]}
          testID="camiones-ganancia-a-la-vista"
        />
      ) : null}
    </View>
  );
}

/** C-CAMIONES-REFERENCIA: entre cuánto y cuánto suele costar esa ruta. Una guía: el precio lo pone él. */
export function LineaReferencia({
  referencia,
  idioma,
}: {
  referencia: PrecioReferencia | null | undefined;
  idioma: Idioma;
}) {
  if (!referencia) return null;
  const lengua = idioma === 'en' ? 'en' : 'es';
  const teQueda = textoTeQuedaReferencia(referencia, lengua);
  return (
    <View style={{ gap: 8 }}>
      <Text style={LETRA.secundario} testID="camiones-referencia">
        {textoPrecioReferencia(referencia, 'conductor', lengua)}
      </Text>
      {teQueda ? (
        // Una ganancia va siempre en verde, sobre su tarjeta clara.
        <View
          testID="camiones-referencia-te-queda"
          style={{
            backgroundColor: COLOR.exitoSuave,
            borderColor: COLOR.exitoBorde,
            borderWidth: 1,
            borderRadius: RADIO.l,
            padding: 12,
          }}
        >
          <Text style={[LETRA.pequeno, { fontWeight: '700', color: COLOR.exito }]}>{teQueda}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Hasta cuándo vale el precio que manda (o que ya mandó). */
export function LineaVence({
  carga,
  idioma,
}: {
  carga: { venceEn?: string; zonaHoraria?: string };
  idioma: Idioma;
}) {
  const t = useTextos(idioma);
  if (!carga.venceEn || !carga.zonaHoraria) return null;
  return (
    <Text style={LETRA.secundario} testID="camiones-vale-hasta">
      {t.precioHasta(
        textoValeHasta(carga.venceEn, carga.zonaHoraria, idioma === 'en' ? 'en' : 'es'),
      )}
    </Text>
  );
}

/** Los datos de la carga, un renglón por dato, en la tarjeta de borde negro. */
export function DatosDeCarga({
  filas,
}: {
  filas: readonly (readonly [nombre: string, dato: string])[];
}) {
  return (
    <View
      testID="camiones-datos-carga"
      style={{ borderWidth: 1, borderColor: COLOR.texto, borderRadius: RADIO.l }}
    >
      {filas.map(([nombre, dato], i) => (
        <View
          key={nombre}
          style={{
            // Con la letra grande, el dato que no cabe junto a su nombre baja entero a otro renglón.
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            columnGap: 12,
            paddingVertical: 11,
            paddingHorizontal: 14,
            borderTopWidth: i ? 1 : 0,
            borderTopColor: COLOR.borde,
          }}
        >
          <Text style={LETRA.secundario}>{nombre}</Text>
          <Text
            style={{
              flex: 1,
              minWidth: '35%',
              fontSize: 14,
              lineHeight: 20,
              fontWeight: '700',
              textAlign: 'right',
              color: COLOR.texto,
            }}
          >
            {dato}
          </Text>
        </View>
      ))}
    </View>
  );
}

const BARRA = { height: 8, borderRadius: 4 } as const;

/** La franja verde de cinco pasos, con su nombre debajo; el de ahora late, como en la demostración. */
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
          style={{ flex: 1, minWidth: 0, gap: 5 }}
        >
          {p.actual && p.paso !== 'pagado' ? (
            <BarraQueLate estilo={[BARRA, { backgroundColor: COLOR.exito }]} />
          ) : (
            <View
              style={[BARRA, { backgroundColor: p.hecho ? COLOR.exito : COLOR.superficieFuerte }]}
            />
          )}
          <Text
            maxFontSizeMultiplier={1.1}
            style={{
              fontSize: 9.5,
              lineHeight: 12,
              fontWeight: '600',
              textAlign: 'center',
              color: p.hecho ? COLOR.exito : COLOR.textoSuave,
            }}
          >
            {p.nombre}
          </Text>
        </View>
      ))}
    </View>
  );
}

const AMARILLO = { fontSize: 13, lineHeight: 18, color: COLOR.aviso };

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
      }}
    >
      {titulo ? <Text style={[AMARILLO, { fontWeight: '700' }]}>{titulo}</Text> : null}
      {typeof children === 'string' ? <Text style={AMARILLO}>{children}</Text> : children}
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

/** Con cuál de sus camiones contesta: solo sale si tiene más de uno que puede con la carga. */
export function ElegirCamion({
  camiones,
  elegido,
  alElegir,
  idioma,
}: {
  camiones: readonly FichaDeCamion[];
  elegido: string | undefined;
  alElegir: (vehiculoId: string) => void;
  idioma: Idioma;
}) {
  const t = useTextos(idioma);
  if (camiones.length < 2) return null;
  return (
    <View style={{ gap: 4 }} accessibilityRole="radiogroup" accessibilityLabel={t.conCual}>
      <Text style={[LETRA.pequeno, { fontWeight: '700', color: COLOR.texto }]}>{t.conCual}</Text>
      {camiones.map((c) => {
        const este = c.vehiculoId === elegido;
        return (
          <Pressable
            key={c.vehiculoId}
            onPress={() => alElegir(c.vehiculoId)}
            accessibilityRole="radio"
            accessibilityState={{ checked: este }}
            testID={`camiones-elegir-${c.vehiculoId}`}
            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <Icono
              nombre={este ? 'radio-button-on' : 'radio-button-off'}
              tamano={20}
              color={este ? COLOR.texto : COLOR.textoSuave}
            />
            <Text style={[LETRA.secundario, { flex: 1, color: COLOR.texto }]}>
              {[c.nombre, c.placa].filter(Boolean).join(' · ')}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

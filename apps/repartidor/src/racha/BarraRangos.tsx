import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  type Api,
  type EscalonRango,
  type Idioma,
  enIdioma,
  formatearMonto,
} from '@tumbite/compartido';
import { COLOR, Icono, Tarjeta, Text } from '@tumbite/movil';
import { CajaGanancia } from './TarjetaRacha';
import { TEXTOS_RANGOS } from './textos';

export type RangosDriver = { puntos: number; escalera: EscalonRango[] };

const miles = (n: number, idioma: 'es' | 'en') =>
  Math.max(0, Math.floor(n)).toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE');

/** La escalera de rangos con el premio de cada uno (la configuración del servidor). */
export function useRangos(api: Api) {
  const [rangos, setRangos] = useState<RangosDriver | null>(null);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<RangosDriver>('GET', '/datos/repartidor/rangos')
      .then((r) => {
        if (vivo) setRangos(r);
      })
      .catch((x: unknown) => console.error('rangos: no se pudo leer la escalera', x));
    return () => {
      vivo = false;
    };
  }, [api]);
  return rangos;
}

function Barra({ avance, gris }: { avance: number; gris?: boolean }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(avance * 100) }}
      style={{ height: 10, borderRadius: 5, backgroundColor: COLOR.borde, overflow: 'hidden' }}
    >
      {!gris && avance > 0 ? (
        <View
          style={{
            width: `${Math.max(3, Math.round(avance * 100))}%`,
            height: 10,
            borderRadius: 5,
            backgroundColor: COLOR.exito,
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * C-BARRA-RANGOS (14 dic 2026, Richard): la escalera completa de premios de rango en «Cuenta». Los
 * ganados con su check, el siguiente llenándose en verde con «Te faltan N puntos» y los demás en gris,
 * esperando. El premio de cada rango sale de la configuración del servidor.
 */
export function EscaleraRangos({ rangos, idioma }: { rangos: RangosDriver; idioma: Idioma }) {
  const t = enIdioma(TEXTOS_RANGOS, idioma);
  const corto = idioma === 'en' ? 'en' : 'es';
  const todo = rangos.escalera.every((e) => e.estado === 'ganado');
  return (
    <View style={{ padding: 16, gap: 12 }} testID="escalera-rangos">
      <Tarjeta>
        <View style={{ gap: 6 }}>
          <Text style={{ color: COLOR.textoSuave }}>{t.tuRango}</Text>
          <Text style={{ fontSize: 26, fontWeight: '800' }}>
            {enIdioma(
              rangos.escalera.filter((e) => e.estado === 'ganado').at(-1) ?? {
                es: TEXTOS_RANGOS.es.inicial,
                en: TEXTOS_RANGOS.en.inicial,
              },
              idioma,
            )}
          </Text>
          <CajaGanancia>
            <Text
              style={{ fontWeight: '800', fontSize: 18, color: COLOR.exito }}
              testID="rangos-puntos"
            >
              {t.puntos(miles(rangos.puntos, corto))}
            </Text>
          </CajaGanancia>
          <Text style={{ color: COLOR.textoSuave }}>{t.comoSeGana}</Text>
          {todo ? (
            <Text style={{ color: COLOR.exito, fontWeight: '700' }}>{t.todoGanado}</Text>
          ) : null}
        </View>
      </Tarjeta>
      <Tarjeta>
        <View style={{ gap: 14 }}>
          {rangos.escalera.map((e) => {
            const gris = e.estado === 'pendiente';
            return (
              <View key={e.clave} style={{ gap: 6 }} testID={`rango-${e.clave}-${e.estado}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: e.estado === 'ganado' ? COLOR.exito : COLOR.superficie,
                      borderWidth: e.estado === 'siguiente' ? 2 : 1,
                      borderColor:
                        e.estado === 'ganado'
                          ? COLOR.exito
                          : e.estado === 'siguiente'
                            ? COLOR.exito
                            : COLOR.bordeFuerte,
                    }}
                  >
                    {e.estado === 'ganado' ? (
                      <Icono nombre="checkmark" tamano={18} color={COLOR.blanco} />
                    ) : (
                      <Icono
                        nombre="trophy-outline"
                        tamano={14}
                        color={e.estado === 'siguiente' ? COLOR.exito : COLOR.iconoApagado}
                      />
                    )}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={{ fontWeight: '800', color: gris ? COLOR.textoTenue : COLOR.texto }}
                    >
                      {enIdioma({ es: e.es, en: e.en }, idioma)}
                    </Text>
                    <Text
                      style={{ color: gris ? COLOR.textoTenue : COLOR.textoSuave, fontSize: 13 }}
                    >
                      {miles(e.puntos, corto)} ·{' '}
                      <Text style={{ color: COLOR.exito, fontWeight: '700' }} testID="rango-premio">
                        {t.premio(formatearMonto(e.premioCentavos, 'USD', corto))}
                      </Text>
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontWeight: '700',
                      fontSize: 13,
                      color: e.estado === 'ganado' ? COLOR.exito : COLOR.textoTenue,
                    }}
                  >
                    {e.estado === 'ganado' ? t.ganado : ''}
                  </Text>
                </View>
                <Barra avance={e.avance} gris={gris} />
                {e.estado === 'siguiente' ? (
                  <Text style={{ fontWeight: '700', fontSize: 13, color: COLOR.exito }}>
                    {t.faltan(miles(e.faltan, corto))}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      </Tarjeta>
    </View>
  );
}

/**
 * La tarjeta resumida del inicio: el rango de hoy, el siguiente llenándose en verde y «Ver todos los
 * premios». Reemplaza a la tarjeta vieja «Tus puntos» (la mejora, no la duplica).
 */
export function TarjetaRangos({
  api,
  idioma,
  alAbrir,
}: {
  api: Api;
  idioma: Idioma;
  alAbrir: () => void;
}) {
  const rangos = useRangos(api);
  if (!rangos) return null;
  return <TarjetaRangosVista rangos={rangos} idioma={idioma} alAbrir={alAbrir} />;
}

export function TarjetaRangosVista({
  rangos,
  idioma,
  alAbrir,
}: {
  rangos: RangosDriver;
  idioma: Idioma;
  alAbrir: () => void;
}) {
  const t = enIdioma(TEXTOS_RANGOS, idioma);
  const corto = idioma === 'en' ? 'en' : 'es';
  const actual = rangos.escalera.filter((e) => e.estado === 'ganado').at(-1);
  const siguiente = rangos.escalera.find((e) => e.estado === 'siguiente');
  return (
    <Tarjeta alTocar={alAbrir} etiqueta={t.verTodos} testID="tus-puntos">
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icono nombre="trophy" tamano={26} color={actual ? COLOR.exito : COLOR.iconoApagado} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>{t.tuRango}</Text>
            <Text style={{ fontWeight: '800', fontSize: 18 }}>
              {actual ? enIdioma({ es: actual.es, en: actual.en }, idioma) : t.inicial} ·{' '}
              <Text style={{ color: COLOR.exito }} testID="tus-puntos-cifra">
                {t.puntos(miles(rangos.puntos, corto))}
              </Text>
            </Text>
          </View>
        </View>
        {siguiente ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ fontWeight: '700', flexShrink: 1 }}>
                {enIdioma({ es: siguiente.es, en: siguiente.en }, idioma)} ·{' '}
                <Text style={{ color: COLOR.exito }} testID="tus-puntos-premio">
                  {t.premio(formatearMonto(siguiente.premioCentavos, 'USD', corto))}
                </Text>
              </Text>
              <Text style={{ color: COLOR.textoSuave }}>
                {t.faltan(miles(siguiente.faltan, corto))}
              </Text>
            </View>
            <Barra avance={siguiente.avance} />
          </>
        ) : (
          <Text style={{ color: COLOR.exito, fontWeight: '700' }}>{t.todoGanado}</Text>
        )}
        <Text style={{ color: COLOR.textoSuave, fontSize: 12 }}>{t.comoSeGana}</Text>
        <Pressable onPress={alAbrir} accessibilityRole="link">
          <Text style={{ color: COLOR.marcaOscuro, fontWeight: '700' }}>{t.verTodos} ›</Text>
        </Pressable>
      </View>
    </Tarjeta>
  );
}

/** La pantalla «Premios de rango» (desde Cuenta o desde la tarjeta del inicio). */
export function PantallaRangos({ api, idioma }: { api: Api; idioma: Idioma }) {
  const rangos = useRangos(api);
  if (!rangos) return null;
  return <EscaleraRangos rangos={rangos} idioma={idioma} />;
}

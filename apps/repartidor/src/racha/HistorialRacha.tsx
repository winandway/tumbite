import { useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  type Api,
  type Idioma,
  enIdioma,
  formatearMonto,
  textoMultiplicadorRacha,
} from '@tumbite/compartido';
import { COLOR, Icono, Tarjeta, Text } from '@tumbite/movil';
import { CajaGanancia, SemanaRacha, useRacha } from './TarjetaRacha';
import { type HistorialRachaDriver, type RachaDriver, TEXTOS_RACHA, horasYMinutos } from './textos';

const fechaCorta = (iso: string, idioma: 'es' | 'en') =>
  new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString(
    idioma === 'en' ? 'en-US' : 'es-VE',
    {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    },
  );

/**
 * C-RACHA-DIVOOX: el historial de la racha en Driver. Lo que tiene para sus próximos viajes, la
 * semana, cómo funciona (con las cifras de su ciudad, del servidor), sus días y lo que ya usó.
 */
export function HistorialRacha({ api, idioma }: { api: Api; idioma: Idioma }) {
  const { racha } = useRacha(api);
  const [historial, setHistorial] = useState<HistorialRachaDriver | null>(null);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<HistorialRachaDriver>('GET', '/datos/repartidor/racha/historial')
      .then((r) => {
        if (vivo) setHistorial(r);
      })
      .catch((x: unknown) => console.error('racha: no se pudo leer el historial', x));
    return () => {
      vivo = false;
    };
  }, [api]);
  if (!racha) return null;
  return <HistorialRachaVista racha={racha} historial={historial} idioma={idioma} />;
}

export function HistorialRachaVista({
  racha,
  historial,
  idioma,
}: {
  racha: RachaDriver;
  historial: HistorialRachaDriver | null;
  idioma: Idioma;
}) {
  const t = enIdioma(TEXTOS_RACHA, idioma);
  const corto = idioma === 'en' ? 'en' : 'es';
  const mult = (m: number) => textoMultiplicadorRacha(m, corto);
  return (
    <View style={{ padding: 16, gap: 12 }} testID="historial-racha">
      <Tarjeta>
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icono
              nombre="flame"
              tamano={32}
              color={racha.dias > 0 ? COLOR.marca : COLOR.iconoApagado}
            />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', fontSize: 22 }}>
                {racha.dias} {t.dias(racha.dias)}
              </Text>
              <Text style={{ color: COLOR.textoSuave }}>
                {t.mejor(Math.max(racha.mejor, racha.dias))}
              </Text>
            </View>
          </View>
          <SemanaRacha semana={racha.semana} idioma={idioma} />
        </View>
      </Tarjeta>
      <Tarjeta>
        <CajaGanancia>
          <Text style={{ color: COLOR.textoSuave }}>{t.tuDescuento}</Text>
          <Text
            style={{ fontSize: 30, fontWeight: '800', color: COLOR.exito }}
            testID="racha-saldo"
          >
            {formatearMonto(racha.saldo.centavos, 'USD', corto)}
          </Text>
          {racha.saldo.proximoVence && racha.saldo.centavos > 0 ? (
            <Text style={{ color: COLOR.textoSuave }}>
              {t.vence(fechaCorta(racha.saldo.proximoVence, corto))}
            </Text>
          ) : null}
          {racha.protectores > 0 ? (
            <Text style={{ color: COLOR.textoSuave }}>{t.protector}</Text>
          ) : null}
        </CajaGanancia>
      </Tarjeta>
      <Tarjeta>
        <View style={{ gap: 8 }}>
          <Text accessibilityRole="header" style={{ fontWeight: '800', fontSize: 17 }}>
            {t.comoFunciona}
          </Text>
          {t.reglas(racha.reglas, mult).map((r) => (
            <View key={r} style={{ flexDirection: 'row', gap: 8 }}>
              <Text style={{ color: COLOR.exito, fontWeight: '800' }}>•</Text>
              <Text style={{ flex: 1 }}>{r}</Text>
            </View>
          ))}
        </View>
      </Tarjeta>
      <Tarjeta>
        <View style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={{ fontWeight: '800', fontSize: 17 }}>
            {t.dias30}
          </Text>
          {!historial?.dias.length ? (
            <Text style={{ color: COLOR.textoSuave }}>{t.sinDias}</Text>
          ) : null}
          {historial?.dias.map((d) => {
            const estado = Number(d.cerrado) === 1 && d.resultado ? d.resultado : 'abierto';
            const bueno = estado === 'cumplido' || estado === 'protegido';
            return (
              <View
                key={d.dia}
                style={{
                  flexDirection: 'row',
                  gap: 10,
                  alignItems: 'center',
                  borderTopWidth: 1,
                  borderTopColor: COLOR.borde,
                  paddingTop: 8,
                }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontWeight: '700' }}>{fechaCorta(d.dia, corto)}</Text>
                  <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>
                    {Number(d.cerrado) === 1
                      ? t.diaDetalle(horasYMinutos(d.minutos_validos), d.centavos, d.bono_centavos)
                      : t.resultado.abierto}
                  </Text>
                  {d.perdido_en ? (
                    <Text style={{ color: COLOR.marcaOscuro, fontSize: 13 }}>{t.perdidoDia}</Text>
                  ) : null}
                </View>
                <Text style={{ fontWeight: '700', color: bueno ? COLOR.exito : COLOR.textoTenue }}>
                  {estado === 'cumplido'
                    ? t.resultado.cumplido
                    : estado === 'protegido'
                      ? t.resultado.protegido
                      : estado === 'roto'
                        ? t.resultado.roto
                        : t.resultado.abierto}
                  {Number(d.cerrado) === 1 && d.multiplicador > 1000
                    ? ` · ${mult(d.multiplicador)}`
                    : ''}
                </Text>
              </View>
            );
          })}
        </View>
      </Tarjeta>
      <Tarjeta>
        <View style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={{ fontWeight: '800', fontSize: 17 }}>
            {t.usados}
          </Text>
          {!historial?.canjes.length ? (
            <Text style={{ color: COLOR.textoSuave }}>{t.sinUsados}</Text>
          ) : null}
          {historial?.canjes.map((u) => (
            <View
              key={u.operacion_id}
              style={{ borderTopWidth: 1, borderTopColor: COLOR.borde, paddingTop: 8 }}
            >
              <Text style={{ fontWeight: '700' }}>{fechaCorta(u.creado_en, corto)}</Text>
              <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>
                {t.usadoDetalle(u.centavos, formatearMonto(u.comision_centavos, 'USD', corto))}
              </Text>
            </View>
          ))}
        </View>
      </Tarjeta>
    </View>
  );
}

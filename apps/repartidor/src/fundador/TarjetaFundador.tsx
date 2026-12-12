import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { type Api, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { Boton, C, Text } from '@tumbite/movil';
import { type EstadoFundador, TEXTOS_FUNDADOR, avanceBronce, fechaCorta } from './textos';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR: la tarjeta del programa en Inicio. Sin programa en su ciudad (y sin
 * haber entrado) no se muestra nada. Antes de apuntarse ve TODAS las condiciones y acepta; apuntado,
 * ve su nivel y sus puntos, y no existe botón de salir.
 */
export function TarjetaFundador({ api, idioma }: { api: Api; idioma: Idioma }) {
  const t = enIdioma(TEXTOS_FUNDADOR, idioma);
  const idiomaCorto = idioma === 'en' ? 'en' : 'es';
  const [estado, setEstado] = useState<EstadoFundador | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ fundador: EstadoFundador | null }>('GET', '/datos/conductor/fundador')
      .then((r) => {
        if (vivo) setEstado(r.fundador ?? null);
      })
      .catch((x: unknown) => console.error('fundador: no se pudo leer el programa', x));
    return () => {
      vivo = false;
    };
  }, [api]);
  if (!estado) return null;
  const enPrograma = estado.apuntado || estado.nivel === 'bronce';
  if (!enPrograma && !estado.activa) return null;

  const apuntarme = async () => {
    setError('');
    setOcupado(true);
    try {
      const r = await api.pedir<{ fundador: EstadoFundador | null }>(
        'POST',
        '/datos/conductor/fundador/apuntarme',
        { acepto: true },
      );
      setEstado(r.fundador ?? null);
      setLeyendo(false);
    } catch (x) {
      setError(x instanceof Error ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  };

  const bronce = estado.nivel === 'bronce';
  return (
    <View
      testID="fundador-tarjeta"
      style={{
        borderWidth: 1,
        borderColor: bronce ? '#C8874B' : '#2a2a2a',
        borderRadius: 12,
        padding: 14,
        gap: 10,
        backgroundColor: bronce ? '#FBF3EA' : '#fff',
      }}
    >
      <Text style={{ fontWeight: '800', fontSize: 17, color: C.secundario }}>
        {enPrograma ? t.nivel[estado.nivel] : t.titulo}
      </Text>
      {enPrograma ? (
        <View style={{ gap: 6 }} testID="fundador-apuntado">
          {estado.apuntado ? <Text style={{ color: '#666B73' }}>{t.apuntado}</Text> : null}
          <Text style={{ fontWeight: '700', color: C.secundario }} testID="fundador-puntos">
            {bronce || !estado.apuntado
              ? t.puntos(estado.puntos)
              : `${t.avance(estado.carreras, estado.carrerasMax)} · ${t.puntos(estado.puntos)}`}
          </Text>
          {!bronce && estado.apuntado ? (
            <View style={{ height: 8, borderRadius: 4, backgroundColor: '#EDEDED' }}>
              <View
                style={{
                  height: 8,
                  borderRadius: 4,
                  width: `${Math.round(avanceBronce(estado) * 100)}%`,
                  backgroundColor: C.exito,
                }}
              />
            </View>
          ) : null}
          {estado.sinCobroHasta ? (
            <Text style={{ color: C.exito, fontWeight: '700' }} testID="fundador-sin-cobro">
              {t.sinCobro(fechaCorta(estado.sinCobroHasta, idiomaCorto))}
            </Text>
          ) : null}
        </View>
      ) : leyendo ? (
        <View style={{ gap: 8 }} testID="fundador-condiciones">
          <Text style={{ fontWeight: '700', color: C.secundario }}>{t.condicionesTitulo}</Text>
          {t
            .condiciones({
              monto: formatearMonto(estado.montoMax, 'USD', idioma),
              carrerasMax: estado.carrerasMax,
              topeDiario: estado.topeDiario,
              puntos: estado.puntosCarrera,
              dias: estado.diasSinCobro,
              fechaTope: estado.venceEn ? fechaCorta(estado.venceEn, idiomaCorto) : null,
            })
            .map((linea) => (
              <Text key={linea} style={{ color: C.secundario }}>
                {`•  ${linea}`}
              </Text>
            ))}
          <Boton
            texto={t.acepto}
            exito
            cargando={ocupado}
            testID="fundador-acepto"
            alTocar={() => void apuntarme()}
          />
          <Boton texto={t.ahoraNo} secundario alTocar={() => setLeyendo(false)} />
        </View>
      ) : estado.cuposLibres <= 0 ? (
        <Text style={{ color: '#666B73' }} testID="fundador-lleno">
          {t.lleno}
        </Text>
      ) : (
        <>
          <Text style={{ color: C.secundario, fontWeight: '700' }}>{t.promo}</Text>
          <Text style={{ color: '#666B73' }}>{t.invitacion(estado.cuposLibres)}</Text>
          <Boton
            texto={t.quiero}
            testID="fundador-quiero"
            alTocar={() => {
              setError('');
              setLeyendo(true);
            }}
          />
        </>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

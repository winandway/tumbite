import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { type Api, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { Boton, C, Text } from '@tumbite/movil';
import { type EstadoFundador, TEXTOS_FUNDADOR, avanceBronce, fechaCorta } from './textos';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR: la tarjeta del programa en Inicio. Desde el 12 dic 2026 todos los
 * conductores aprobados en Moto o Carro de la ciudad participan por defecto: la tarjeta dice «Ya
 * participas», con su avance, sus puntos y las condiciones a la vista. No hay botón para apuntarse ni
 * para salirse (quien no quiera se lo dice a su Gerente de Zona). Sin programa vivo y sin título que
 * mostrar, no se muestra nada.
 */
export function TarjetaFundador({ api, idioma }: { api: Api; idioma: Idioma }) {
  const t = enIdioma(TEXTOS_FUNDADOR, idioma);
  const idiomaCorto = idioma === 'en' ? 'en' : 'es';
  const [estado, setEstado] = useState<EstadoFundador | null>(null);
  const [leyendo, setLeyendo] = useState(false);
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

  const bronce = estado.nivel === 'bronce';
  const participa = estado.apuntado;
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
        {t.nivel[estado.nivel]}
      </Text>
      <View style={{ gap: 6 }} testID="fundador-apuntado">
        {participa ? (
          <Text style={{ color: C.exito, fontWeight: '700' }} testID="fundador-participas">
            {t.participas}
          </Text>
        ) : null}
        <Text style={{ fontWeight: '700', color: C.secundario }} testID="fundador-puntos">
          {bronce || !participa
            ? t.puntos(estado.puntos)
            : `${t.avance(estado.carreras, estado.carrerasMax)} · ${t.puntos(estado.puntos)}`}
        </Text>
        {!bronce && participa ? (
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
      {participa && leyendo ? (
        <View style={{ gap: 8 }} testID="fundador-condiciones">
          {t
            .condiciones({
              monto: formatearMonto(estado.montoMax, 'USD', idioma),
              carrerasMax: estado.carrerasMax,
              topeDiario: estado.topeDiario,
              puntos: estado.puntosCarrera,
              dias: estado.diasSinCobro,
              premios: estado.premiosTope,
              fechaTope: estado.venceEn ? fechaCorta(estado.venceEn, idiomaCorto) : null,
            })
            .map((linea) => (
              <Text key={linea} style={{ color: C.secundario }}>
                {`•  ${linea}`}
              </Text>
            ))}
        </View>
      ) : null}
      {participa ? (
        <Boton
          texto={leyendo ? t.ocultarCondiciones : t.verCondiciones}
          secundario
          testID="fundador-ver-condiciones"
          alTocar={() => setLeyendo((v) => !v)}
        />
      ) : null}
    </View>
  );
}

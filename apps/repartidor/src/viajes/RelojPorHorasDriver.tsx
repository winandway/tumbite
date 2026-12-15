import { useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  type Idioma,
  type ServicioPorHorasVivo,
  formatearMonto,
  relojTexto,
} from '@tumbite/compartido';
import { C, Text } from '@tumbite/movil';

/** Los segundos pasados desde la última lectura del servidor (`vivo`), contados cada segundo. */
function useSegundosDesde(vivo: unknown): number {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const r = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(r);
  }, []);
  const [visto, setVisto] = useState(vivo);
  const [leidoEn, setLeidoEn] = useState(ahora);
  if (visto !== vivo) {
    setVisto(vivo);
    setLeidoEn(ahora);
  }
  return Math.max(0, Math.floor((ahora - leidoEn) / 1000));
}

/**
 * C-POR-HORAS (14 dic 2026): el conductor ve el MISMO reloj que el cliente. Antes de que suba, las
 * horas enteras; al empezar (o a los minutos de espera de «Llegué»), la cuenta regresiva; al final,
 * la cortesía y el tiempo extra que se cobra por minuto.
 */
export function textosRelojDriver(idioma: Idioma) {
  const en = idioma === 'en';
  const h = (n: number) => (en ? (n === 1 ? 'hour' : 'hours') : n === 1 ? 'hora' : 'horas');
  return {
    titulo: (n: number) => (en ? `By the hour · ${n} ${h(n)}` : `Por horas · ${n} ${h(n)}`),
    empieza: en
      ? 'The clock starts when the rider gets in.'
      : 'El reloj empieza cuando el cliente sube.',
    quedan: (hora: string) => (en ? `Time left · ends at ${hora}` : `Quedan · termina ${hora}`),
    porTerminar: en
      ? 'Almost done. The rider can add an hour from their app.'
      : 'Está por terminar. El cliente puede agregar una hora desde su app.',
    cortesia: en ? 'Time is up: courtesy minutes.' : 'Se acabó el tiempo: minutos de cortesía.',
    extra: (min: number, monto: string) =>
      en
        ? `${min} extra minutes · you earn ${monto} more (collect at the end)`
        : `${min} minutos extra · ganas ${monto} más (cóbralos al final)`,
    agregadas: (n: number) =>
      en ? `The rider added ${n} ${h(n)}.` : `El cliente agregó ${n} ${h(n)}.`,
  };
}

export function RelojPorHorasDriver({
  idioma,
  vivo,
}: {
  idioma: Idioma;
  vivo: ServicioPorHorasVivo;
}) {
  const t = textosRelojDriver(idioma);
  const pasaron = useSegundosDesde(vivo);
  const arranco = vivo.reloj.inicio != null;
  const base = vivo.reloj.restanteS > 0 ? vivo.reloj.restanteS : -vivo.reloj.pasadoS;
  const restante = arranco ? base - pasaron : vivo.horasTotales * 3600;
  const pasado = Math.max(0, -restante);
  const fin = vivo.reloj.fin
    ? new Date(vivo.reloj.fin).toLocaleTimeString(idioma === 'en' ? 'en-US' : 'es', {
        hour: 'numeric',
        minute: '2-digit',
      })
    : '';
  return (
    <View
      testID="viaje-por-horas-reloj"
      style={{ borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 12, padding: 12, gap: 4 }}
    >
      <Text style={{ fontWeight: '800', color: C.secundario }}>{t.titulo(vivo.horasTotales)}</Text>
      <Text
        style={{ fontSize: 36, fontWeight: '900', color: restante < 0 ? C.primario : C.secundario }}
      >
        {relojTexto(restante < 0 ? pasado : restante)}
      </Text>
      <Text style={{ color: '#666B73' }}>{arranco ? t.quedan(fin) : t.empieza}</Text>
      {vivo.horasAgregadas > 0 ? (
        <Text style={{ color: C.exito, fontWeight: '700' }}>
          {t.agregadas(vivo.horasAgregadas)}
        </Text>
      ) : null}
      {restante > 0 && restante <= vivo.avisoMin * 60 ? (
        <Text style={{ color: C.secundario, fontWeight: '700' }}>{t.porTerminar}</Text>
      ) : null}
      {pasado > 0 && pasado <= vivo.cortesiaMin * 60 ? (
        <Text style={{ color: C.secundario, fontWeight: '700' }}>{t.cortesia}</Text>
      ) : null}
      {vivo.extra.minutos > 0 ? (
        <Text style={{ color: C.exito, fontWeight: '700' }}>
          {t.extra(vivo.extra.minutos, formatearMonto(vivo.extra.conductor, vivo.moneda, idioma))}
        </Text>
      ) : null}
    </View>
  );
}

import { useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './zonaPanel';

/**
 * C-AGENTE-OFERTA (17 dic 2026) en el panel del Gerente: cuántos viajes esperan conductor en su ciudad,
 * cuántos avisos mandó el sistema en 24 horas, cuántos conductores se conectaron después y el último
 * resumen de horas con poca oferta. Solo lectura. Sin viajes esperando ni avisos, la tarjeta no sale.
 */
export type OfertaDeZona = {
  encendido: boolean;
  esperando: { servicio: string; viajes: number; segundos: number }[];
  avisos24h: number;
  conectados24h: number;
  resumen: { dia: string; horas: unknown[]; textoEs: string; textoEn: string } | null;
};

const SERVICIO = {
  es: { moto: 'Moto', carro: 'Carro', envios: 'Envíos' },
  en: { moto: 'Moto', carro: 'Car', envios: 'Deliveries' },
};

const T = {
  es: {
    titulo: 'Conductores y viajes en tu ciudad',
    esperando: (n: number, servicio: string) =>
      `${n} ${n === 1 ? 'viaje' : 'viajes'} de ${servicio} esperando conductor`,
    hace: (s: number) =>
      s < 90 ? `el más antiguo, ${s} s` : `el más antiguo, ${Math.round(s / 60)} min`,
    avisos: (a: number, c: number) =>
      `En las últimas 24 horas el sistema avisó a ${a} ${a === 1 ? 'conductor' : 'conductores'} desconectados; ${c} se ${c === 1 ? 'conectó' : 'conectaron'} después.`,
    llama: 'Si hay viajes esperando, llama a tus conductores para que se conecten.',
    resumen: 'Resumen de ayer',
  },
  en: {
    titulo: 'Drivers and rides in your city',
    esperando: (n: number, servicio: string) =>
      `${n} ${servicio} ${n === 1 ? 'ride' : 'rides'} waiting for a driver`,
    hace: (s: number) => (s < 90 ? `oldest, ${s} s` : `oldest, ${Math.round(s / 60)} min`),
    avisos: (a: number, c: number) =>
      `In the last 24 hours the system alerted ${a} offline ${a === 1 ? 'driver' : 'drivers'}; ${c} went online afterwards.`,
    llama: 'If rides are waiting, call your drivers so they go online.',
    resumen: 'Yesterday’s summary',
  },
};

export function OfertaZona({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const nombres = enIdioma(SERVICIO, idioma) as Record<string, string>;
  const [d, setD] = useState<OfertaDeZona | null>(null);
  useEffect(() => {
    let vivo = true;
    pedir<OfertaDeZona>('GET', '/datos/agent/oferta')
      .then((r) => vivo && setD(r))
      // Sin red no se inventa nada: la tarjeta simplemente no sale.
      .catch((x: unknown) => console.warn('gerente: no se pudo leer la oferta', x));
    return () => {
      vivo = false;
    };
  }, []);
  if (!d || !Array.isArray(d.esperando)) return null;
  if (d.esperando.length === 0 && d.avisos24h === 0 && !d.resumen) return null;
  const resumen = d.resumen ? (idioma === 'en' ? d.resumen.textoEn : d.resumen.textoEs) : '';
  return (
    <section className="tarjeta" data-testid="oferta-zona" aria-label={t.titulo}>
      <h3>{t.titulo}</h3>
      {d.esperando.map((e) => (
        <p key={e.servicio} data-testid="oferta-zona-esperando">
          <strong>{t.esperando(e.viajes, nombres[e.servicio] ?? e.servicio)}</strong>{' '}
          <span className="pista">{t.hace(e.segundos)}</span>
        </p>
      ))}
      {d.esperando.length > 0 ? <p className="pista">{t.llama}</p> : null}
      {d.avisos24h > 0 ? (
        <p data-testid="oferta-zona-avisos">{t.avisos(d.avisos24h, d.conectados24h)}</p>
      ) : null}
      {resumen ? (
        <p className="pista" data-testid="oferta-zona-resumen">
          <strong>{t.resumen}.</strong> {resumen}
        </p>
      ) : null}
    </section>
  );
}

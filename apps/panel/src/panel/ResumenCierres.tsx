import { useEffect, useState } from 'react';
import {
  type CausaCierreViaje,
  CONSEJOS_CIERRE,
  type Idioma,
  type ResumenCierres as Resumen,
  type ServicioMonitoreo,
  enIdioma,
} from '@tumbite/compartido';
import { pedir } from './api';
import './cierresViaje.css';

/**
 * C-CIERRES-A-LA-VISTA (7 dic 2026, Richard: «a mí me gustaría… donde los primeros que se vean son
 * las últimas carreras, pero las verdes… una pantalla que anote realmente qué pasó en cada carrera y
 * cómo mejorarlo») — todos los países. Arriba de «Pedidos en curso»: cuántos viajes se completaron y
 * por qué se cerraron los demás, con qué hacer en cada caso. Tocar una tarjeta filtra la lista.
 */
const T = {
  es: {
    titulo: 'Qué pasó con los viajes',
    periodos: { 1: 'Hoy', 7: '7 días', 30: '30 días' } as Record<number, string>,
    de: (n: number, total: number) => `${n} de ${total}`,
    causas: {
      completado: 'Completados',
      pasajero_buscando: 'El pasajero canceló buscando conductor',
      pasajero_asignado: 'El pasajero canceló con el conductor en camino',
      pasajero_llego: 'El pasajero canceló con el conductor en el punto',
      no_show: 'No se presentó',
      sin_conductor: 'Ningún conductor aceptó',
      soporte: 'Los canceló soporte',
      sistema: 'Pago sin completar',
    } as Record<CausaCierreViaje, string>,
    sinCerca: (n: number) =>
      `${n} ${n === 1 ? 'viaje no le llegó' : 'viajes no le llegaron'} a ningún conductor: no había nadie conectado cerca.`,
    espera: (t: string) => `El pasajero espera ${t} (la mitad de las veces) antes de cancelar.`,
    repetidos: (n: number) =>
      `${n} ${n === 1 ? 'vez el pasajero volvió' : 'veces el pasajero volvió'} a pedir en menos de 5 minutos tras cancelar.`,
    vacio: 'No hubo viajes en este período.',
    limitado: 'Se muestran los 3.000 más recientes.',
    error: 'No se pudo cargar el resumen.',
  },
  en: {
    titulo: 'What happened to rides',
    periodos: { 1: 'Today', 7: '7 days', 30: '30 days' } as Record<number, string>,
    de: (n: number, total: number) => `${n} of ${total}`,
    causas: {
      completado: 'Completed',
      pasajero_buscando: 'Rider canceled while we looked for a driver',
      pasajero_asignado: 'Rider canceled with the driver on the way',
      pasajero_llego: 'Rider canceled with the driver at pickup',
      no_show: 'No-show',
      sin_conductor: 'No driver accepted',
      soporte: 'Canceled by support',
      sistema: 'Payment not completed',
    } as Record<CausaCierreViaje, string>,
    sinCerca: (n: number) =>
      `${n} ${n === 1 ? 'ride never reached' : 'rides never reached'} a driver: nobody was online nearby.`,
    espera: (t: string) => `Riders wait ${t} (median) before canceling.`,
    repetidos: (n: number) =>
      `${n} ${n === 1 ? 'time a rider' : 'times a rider'} requested again within 5 minutes of canceling.`,
    vacio: 'No rides in this period.',
    limitado: 'Showing the 3,000 most recent.',
    error: 'The summary could not load.',
  },
};

/** El orden de las tarjetas: lo que salió bien primero, después lo que más pesa. */
const ORDEN: CausaCierreViaje[] = [
  'completado',
  'pasajero_buscando',
  'sin_conductor',
  'pasajero_asignado',
  'pasajero_llego',
  'no_show',
  'soporte',
  'sistema',
];

function tiempo(s: number): string {
  return s < 60 ? `${s} s` : `${Math.round(s / 60)} min`;
}

export function ResumenCierres({
  zona,
  servicio,
  idioma,
  elegir,
}: {
  zona: string;
  servicio: ServicioMonitoreo;
  idioma: Idioma;
  /** Filtra la lista de abajo: Completados o Cancelados. */
  elegir: (filtro: 'completados' | 'cancelados') => void;
}) {
  const t = enIdioma(T, idioma);
  const [dias, setDias] = useState<1 | 7 | 30>(1);
  const conViajes = servicio === 'todos' || servicio === 'auto' || servicio === 'moto';
  const p = new URLSearchParams({ dias: String(dias), servicio });
  if (zona) p.set('zona', zona);
  const url = `/datos/admin/pedidos/cierres?${p.toString()}`;
  // Lo cargado queda atado a su consulta: al cambiar los filtros no se ve el resumen anterior.
  const [cargado, setCargado] = useState<{
    url: string;
    r: (Resumen & { limitado: boolean }) | null;
  } | null>(null);
  const r = cargado?.url === url ? cargado.r : null;
  const error = cargado?.url === url && !cargado.r;

  useEffect(() => {
    if (!conViajes) return;
    let vivo = true;
    pedir<Resumen & { limitado: boolean }>('GET', url)
      .then((x) => {
        if (!vivo) return;
        // Una respuesta sin las causas no se dibuja a medias: se dice que no cargó.
        setCargado({ url, r: x && typeof x.total === 'number' && x.porCausa ? x : null });
      })
      .catch((e: unknown) => {
        console.warn('resumen de cierres:', e);
        if (vivo) setCargado({ url, r: null });
      });
    return () => {
      vivo = false;
    };
  }, [url, conViajes]);

  if (!conViajes) return null;
  const en = idioma === 'en' ? 'en' : 'es';
  const cuantos = new Map(r ? Object.entries(r.porCausa) : []);
  const nombres = new Map(Object.entries(t.causas));
  const consejos = new Map(Object.entries(CONSEJOS_CIERRE));
  const periodos = new Map(Object.entries(t.periodos));
  const causas = ORDEN.filter((c) => c === 'completado' || (cuantos.get(c) ?? 0) > 0);
  return (
    <section className="cierres" aria-label={t.titulo} data-testid="resumen-cierres">
      <div className="cierres-cabeza">
        <h2>{t.titulo}</h2>
        <div className="super-filtros" role="group" aria-label={t.titulo}>
          {([1, 7, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={dias === d}
              className={dias === d ? 'activa' : undefined}
              onClick={() => setDias(d)}
            >
              {periodos.get(String(d))}
            </button>
          ))}
        </div>
      </div>
      {error ? <p className="error-general">{t.error}</p> : null}
      {r && r.total === 0 ? <p>{t.vacio}</p> : null}
      {r && r.total > 0 ? (
        <>
          <div className="cierres-tarjetas">
            {causas.map((c) => {
              const n = cuantos.get(c) ?? 0;
              const pct = Math.round((n / r.total) * 100);
              return (
                <button
                  key={c}
                  type="button"
                  className={`cierres-tarjeta${c === 'completado' ? ' cierres-exito' : ''}`}
                  onClick={() => elegir(c === 'completado' ? 'completados' : 'cancelados')}
                  data-causa={c}
                >
                  <span className="cierres-nombre">{nombres.get(c)}</span>
                  <strong>
                    {n} <small>· {pct}%</small>
                  </strong>
                  <span className="cierres-consejo">
                    {en === 'en' ? consejos.get(c)?.en : consejos.get(c)?.es}
                  </span>
                </button>
              );
            })}
          </div>
          <ul className="cierres-hallazgos">
            {r.sinConductoresCerca > 0 ? <li>{t.sinCerca(r.sinConductoresCerca)}</li> : null}
            {r.medianaEsperaCancelarS != null ? (
              <li>{t.espera(tiempo(r.medianaEsperaCancelarS))}</li>
            ) : null}
            {r.repetidos > 0 ? <li>{t.repetidos(r.repetidos)}</li> : null}
            {r.limitado ? <li>{t.limitado}</li> : null}
          </ul>
        </>
      ) : null}
    </section>
  );
}

import { useEffect, useState } from 'react';
import { PhoneCall } from 'lucide-react';
import type { Idioma } from '@tumbite/compartido';
import { pedir } from './zonaPanel';

/**
 * C-LLAMADO-AUTOMATICO (14 dic 2026, Richard por Gerencia) — todos los países. En el panel del Gerente
 * de Zona: cada vez que en SU ciudad faltaron conductores y Divoox llamó a los desconectados, con los
 * números de la base (pedidos sin conductor, a cuántos llamamos, cuántos se conectaron en 15 minutos
 * y cuántos pedidos se salvaron). Las últimas 24 horas; sin llamados, no ocupa lugar.
 */
export type DisparoZona = {
  id: string;
  servicio: string;
  creadoEn: string;
  sinConductor: number;
  llamados: number;
  conectados: number;
  salvados: number;
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export const TEXTOS_LLAMADOS_ZONA = {
  es: {
    titulo: 'Llamados a conductores',
    faltan: (servicio: string, zona: string) =>
      `Faltan ${servicio === 'moto' ? 'motos' : servicio === 'envios' ? 'conductores para envíos' : 'carros'} en ${zona}`,
    detalle: (d: DisparoZona) =>
      `${plural(d.sinConductor, 'pedido', 'pedidos')} sin conductor; ${
        d.llamados === 0
          ? 'no había conductores aprobados desconectados para llamar'
          : `llamamos a ${plural(d.llamados, 'conductor', 'conductores')}`
      }.`,
    resultado: (d: DisparoZona) =>
      `Conectados en 15 minutos: ${d.conectados} · Pedidos salvados: ${d.salvados}`,
    hace: (min: number) =>
      min < 1
        ? 'Hace menos de un minuto'
        : min < 60
          ? `Hace ${min} min`
          : `Hace ${Math.floor(min / 60)} h`,
    pista:
      'Divoox llama solo a los conductores aprobados que están desconectados, primero a los más cerca. Si ves que siempre faltan, suma conductores a tu equipo.',
  },
  en: {
    titulo: 'Driver calls',
    faltan: (servicio: string, zona: string) =>
      `More ${servicio === 'moto' ? 'motorcycle' : servicio === 'envios' ? 'delivery' : 'car'} drivers needed in ${zona}`,
    detalle: (d: DisparoZona) =>
      `${plural(d.sinConductor, 'request', 'requests')} without a driver; ${
        d.llamados === 0
          ? 'there were no approved offline drivers to call'
          : `we called ${plural(d.llamados, 'driver', 'drivers')}`
      }.`,
    resultado: (d: DisparoZona) =>
      `Online within 15 minutes: ${d.conectados} · Requests saved: ${d.salvados}`,
    hace: (min: number) =>
      min < 1
        ? 'Less than a minute ago'
        : min < 60
          ? `${min} min ago`
          : `${Math.floor(min / 60)} h ago`,
    pista:
      'Divoox only calls approved drivers who are offline, the closest first. If drivers are always missing, add drivers to your team.',
  },
} as const;

/** Minutos desde una fecha de la base (UTC, «AAAA-MM-DD HH:MM:SS»). */
export function minutosDesde(sql: string, ahora = Date.now()) {
  const t = Date.parse(`${sql.replace(' ', 'T')}Z`);
  return Number.isFinite(t) ? Math.max(0, Math.floor((ahora - t) / 60_000)) : 0;
}

export function LlamadosZona({ idioma }: { idioma: Idioma }) {
  const t = idioma === 'en' ? TEXTOS_LLAMADOS_ZONA.en : TEXTOS_LLAMADOS_ZONA.es;
  const [datos, setDatos] = useState<{ zona: string | null; disparos: DisparoZona[] } | null>(null);
  const [ahora, setAhora] = useState(0);
  useEffect(() => {
    let vivo = true;
    const cargar = () =>
      pedir<{ zona: string | null; disparos: DisparoZona[] }>('GET', '/datos/agent/driver-calls')
        .then((r) => {
          if (!vivo) return;
          setDatos({
            zona: r?.zona ?? null,
            disparos: Array.isArray(r?.disparos) ? r.disparos : [],
          });
          setAhora(Date.now());
        })
        // Es un extra del inicio: si falla, el panel sigue y el fallo queda en la consola.
        .catch((e: unknown) => console.warn('llamados de la zona: no se pudo leer', e));
    void cargar();
    const reloj = setInterval(() => void cargar(), 60_000);
    return () => {
      vivo = false;
      clearInterval(reloj);
    };
  }, []);
  if (!datos?.disparos.length) return null;
  const zona = datos.zona ?? '';
  return (
    <section className="agente-aviso llamados-zona" data-testid="llamados-zona" aria-live="polite">
      <h2>
        <PhoneCall size={20} aria-hidden="true" />
        {t.titulo}
      </h2>
      {datos.disparos.slice(0, 5).map((d) => (
        <div key={d.id} className="tarea-zona" data-testid={`llamado-zona-${d.id}`}>
          <p>
            <strong>{t.faltan(d.servicio, zona)}</strong>
          </p>
          <p>{t.detalle(d)}</p>
          <p className="pista">
            {t.hace(minutosDesde(d.creadoEn, ahora))} · {t.resultado(d)}
          </p>
        </div>
      ))}
      <p className="pista">{t.pista}</p>
    </section>
  );
}

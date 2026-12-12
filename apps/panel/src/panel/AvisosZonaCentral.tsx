import { useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';

/**
 * C-AVISOS-ZONA-LOCALES (12 dic 2026, Richard: «no centralizarlo conmigo, sino con el estado o la ciudad
 * donde va a funcionar») — todos los países. Al Resumen solo sube lo que la zona no pudo resolver: una
 * zona sin gerente local, lo que nadie atendió en el plazo, o lo que solo el equipo central puede hacer
 * (nombrar al Gerente). Una sola tarjeta resumida, nunca un aviso por zona. Lo demás lo ve y lo resuelve
 * el equipo de cada zona en su panel.
 */
type Tipo = 'panico_sin_responsable' | 'panico_copiado' | 'zona_sin_gerente';
type Motivo = 'sin_gerente_local' | 'sin_atender' | 'solo_central';
type Escalado = { zonaId: string; zonaNombre: string; tipo: Tipo; horas: number; motivo: Motivo };
type Respuesta = { escalados: Escalado[]; enManosLocales: number; plazoHoras: number };

export const TEXTOS_AVISOS_CENTRAL = {
  es: {
    titulo: (n: number) =>
      n === 1 ? 'Una zona necesita al equipo central' : `${n} zonas necesitan al equipo central`,
    tipo: {
      panico_sin_responsable: 'sin contacto de pánico',
      panico_copiado: 'contacto de pánico de otra ciudad',
      zona_sin_gerente: 'sin Gerente de Zona',
    } satisfies Record<Tipo, string>,
    motivo: {
      sin_gerente_local: () => 'no tiene gerente local que lo resuelva',
      sin_atender: (h: number) => `nadie de la zona lo resolvió en ${h} horas`,
      solo_central: () => 'nombrarlo es del equipo central',
    } satisfies Record<Motivo, (h: number) => string>,
    locales: (n: number) =>
      n === 1
        ? 'Otro aviso lo está resolviendo su equipo local.'
        : `Otros ${n} avisos los están resolviendo sus equipos locales.`,
    ir: 'Ir a Zonas',
  },
  en: {
    titulo: (n: number) =>
      n === 1 ? 'One zone needs the central team' : `${n} zones need the central team`,
    tipo: {
      panico_sin_responsable: 'no panic contact',
      panico_copiado: 'panic contact from another city',
      zona_sin_gerente: 'no Zone Manager',
    } satisfies Record<Tipo, string>,
    motivo: {
      sin_gerente_local: () => 'no local manager can solve it',
      sin_atender: (h: number) => `no one in the zone solved it in ${h} hours`,
      solo_central: () => 'appointing one is up to the central team',
    } satisfies Record<Motivo, (h: number) => string>,
    locales: (n: number) =>
      n === 1
        ? 'One more alert is being handled by its local team.'
        : `${n} more alerts are being handled by their local teams.`,
    ir: 'Go to Zones',
  },
};

export function AvisosZonaCentral({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(TEXTOS_AVISOS_CENTRAL, idioma);
  const [d, setD] = useState<Respuesta | null>(null);
  useEffect(() => {
    let vivo = true;
    pedir<Respuesta>('GET', '/datos/admin/avisos-zona')
      .then((r) => vivo && setD(r))
      // Sin permiso o sin red no se inventa nada: la tarjeta no sale.
      .catch(() => vivo && setD(null));
    return () => {
      vivo = false;
    };
  }, []);
  // Una respuesta sin la lista (otra versión del servidor) no rompe el Resumen: no sale nada.
  if (!Array.isArray(d?.escalados) || !d.escalados.length) return null;
  const porZona = new Map<string, Escalado[]>();
  for (const e of d.escalados) porZona.set(e.zonaNombre, [...(porZona.get(e.zonaNombre) ?? []), e]);
  return (
    <div className="error-general" role="alert" data-testid="avisos-zona-central">
      <strong>{t.titulo(porZona.size)}</strong>
      <ul>
        {[...porZona].map(([zona, lista]) => (
          <li key={zona}>
            {zona}:{' '}
            {lista.map((e) => `${t.tipo[e.tipo]} (${t.motivo[e.motivo](e.horas)})`).join('; ')}.
          </li>
        ))}
      </ul>
      {d.enManosLocales ? <p className="suave">{t.locales(d.enManosLocales)}</p> : null}
      <a className="enlace" href="/panel/zones">
        {t.ir}
      </a>
    </div>
  );
}

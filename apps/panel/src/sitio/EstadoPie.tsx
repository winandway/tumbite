/* eslint-disable security/detect-object-injection -- las claves son los niveles de la lista cerrada NIVELES_ESTADO */
import { useEffect, useState } from 'react';
import type { Idioma, NivelEstado } from '@tumbite/compartido';
import { Enlace } from '../Enlace';

/**
 * C-ESTADO-PIE-EN-VIVO (16 dic 2026, Richard por Gerencia) — todos los países. El punto del pie de
 * todas las páginas públicas, como Stripe o Atlassian: verde «Todos los sistemas funcionan», amarillo,
 * rojo o gris con el estado real, y lleva a /status (o /es/status). Lee el resumen de unos bytes
 * (`/datos/estado-publico/resumen`, la misma caché de 45 s que la página): mirar no escribe nada.
 * Sin respuesta, o sin mediciones recientes, NUNCA dice que todo funciona: muestra «Estado del
 * sistema» en gris (C-ESTADO-MEDIDO).
 */
export const TEXTOS_ESTADO_PIE = {
  es: {
    operativo: 'Todos los sistemas funcionan',
    degradado: 'Algunos servicios van lentos',
    caida: 'Incidente en curso',
    mantenimiento: 'Mantenimiento en curso',
    sin_datos: 'Estado del sistema',
  },
  en: {
    operativo: 'All systems operational',
    degradado: 'Some services are degraded',
    caida: 'Incident in progress',
    mantenimiento: 'Maintenance in progress',
    sin_datos: 'System status',
  },
} satisfies Record<Idioma, Record<NivelEstado, string>>;

const NIVELES = new Set<string>(['operativo', 'degradado', 'caida', 'mantenimiento', 'sin_datos']);

/** Lo que ya trae la página de estado dentro (así no pide nada más ahí). */
function inicial(): NivelEstado | null {
  if (typeof document === 'undefined') return null;
  try {
    const v = JSON.parse(document.getElementById('estado-inicial')?.textContent ?? 'null') as {
      general?: string;
    } | null;
    return v?.general && NIVELES.has(v.general) ? (v.general as NivelEstado) : null;
  } catch {
    return null;
  }
}

export function EstadoPie({ idioma }: { idioma: Idioma }) {
  // La página de estado ya trae el estado dentro: ahí no se pide nada más (la app no hidrata: arma
  // la página en el navegador, así que leerlo al empezar no choca con la versión prearmada).
  const [nivel, setNivel] = useState<NivelEstado | null>(inicial);
  useEffect(() => {
    if (inicial()) return;
    let vivo = true;
    fetch('/datos/estado-publico/resumen')
      .then((r) => (r.ok ? (r.json() as Promise<{ general?: string }>) : null))
      .then((d) => {
        if (vivo && d?.general && NIVELES.has(d.general)) setNivel(d.general as NivelEstado);
      })
      .catch(() => {
        // Sin respuesta queda en gris («Estado del sistema»): nunca se inventa el verde.
      });
    return () => {
      vivo = false;
    };
    // Solo al abrir la página: el pie no consulta en bucle.
  }, []);
  const n = nivel ?? 'sin_datos';
  return (
    <Enlace a="/status" className={`pie-estado pie-estado-${n}`}>
      <span className="pie-estado-punto" aria-hidden="true" />
      {(idioma === 'en' ? TEXTOS_ESTADO_PIE.en : TEXTOS_ESTADO_PIE.es)[n]}
    </Enlace>
  );
}

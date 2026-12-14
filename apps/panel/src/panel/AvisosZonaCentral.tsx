import { useCallback, useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { Enlace } from '../Enlace';
import './avisosZonaCentral.css';

/**
 * C-AVISOS-ZONA-LOCALES (12 dic 2026, Richard: «no centralizarlo conmigo, sino con el estado o la ciudad
 * donde va a funcionar») — todos los países. Al Resumen solo sube lo que la zona no pudo resolver: una
 * zona sin gerente local, lo que nadie atendió en el plazo, o lo que solo el equipo central puede hacer
 * (nombrar al Gerente). Una sola tarjeta resumida, nunca un aviso por zona. Lo demás lo ve y lo resuelve
 * el equipo de cada zona en su panel.
 *
 * C-AVISOS-ZONA-TARJETAS (14 dic 2026, Richard: «unas tarjeticas… darle un clic y llevarlo a donde están
 * esos usuarios»): una tarjeta por ciudad con un recuadro por problema, de lo más urgente a lo menos;
 * cada recuadro es un enlace a donde se resuelve (Verificaciones y Comercios ya filtrados por la ciudad,
 * Zonas en esa ciudad). Se lee de nuevo cada pocos minutos y al volver a la pestaña. Es un aviso del
 * panel, no de Camila ni de ninguna IA.
 */
type Tipo =
  | 'panico_sin_responsable'
  | 'panico_copiado'
  | 'zona_sin_gerente'
  | 'verificacion_por_completar'
  | 'comercio_por_aprobar'
  | 'grupo_sin_cargar';
type Motivo = 'sin_gerente_local' | 'sin_atender' | 'solo_central';
type Escalado = {
  zonaId: string;
  zonaNombre: string;
  tipo: Tipo;
  horas: number;
  motivo: Motivo;
  /** Verificación y comercios: cuántos pasaron el plazo. */
  cuantos?: number;
};
type Respuesta = { escalados: Escalado[]; enManosLocales: number; plazoHoras: number };

export const TEXTOS_AVISOS_CENTRAL = {
  es: {
    titulo: (n: number) =>
      n === 1 ? 'Una zona necesita al equipo central' : `${n} zonas necesitan al equipo central`,
    tipo: {
      panico_sin_responsable: 'sin contacto de pánico',
      panico_copiado: 'contacto de pánico de otra ciudad',
      zona_sin_gerente: 'sin Gerente de Zona',
      verificacion_por_completar: 'conductores nuevos sin completar su verificación',
      comercio_por_aprobar: 'negocios nuevos esperando su aprobación',
      grupo_sin_cargar: 'sin grupo de WhatsApp',
    } satisfies Record<Tipo, string>,
    cuantos: (tipo: Tipo, n: number) =>
      tipo === 'comercio_por_aprobar'
        ? n === 1
          ? 'un negocio nuevo esperando su aprobación'
          : `${n} negocios nuevos esperando su aprobación`
        : n === 1
          ? 'un conductor nuevo sin completar su verificación'
          : `${n} conductores nuevos sin completar su verificación`,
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
    irComercios: 'Ir a Comercios',
    resumen: 'Cada recuadro te lleva a donde se resuelve. Se actualiza solo.',
    problemas: (n: number) => (n === 1 ? 'un problema' : `${n} problemas`),
    lleva: {
      zonas: 'Abrir esta ciudad en Zonas',
      verificaciones: 'Ver estos conductores en Verificaciones',
      comercios: 'Ver estos negocios en Comercios',
    },
    horas: (h: number) => (h === 1 ? 'lleva 1 hora' : `lleva ${h} horas`),
    porQue: {
      sin_gerente_local: 'sin gerente local',
      sin_atender: 'nadie lo resolvió a tiempo',
      solo_central: 'lo resuelve el equipo central',
    } satisfies Record<Motivo, string>,
    corto: {
      panico_sin_responsable: 'Sin contacto de pánico',
      panico_copiado: 'Pánico de otra ciudad',
      zona_sin_gerente: 'Sin Gerente de Zona',
      grupo_sin_cargar: 'Sin grupo de WhatsApp',
    },
    conductores: (n: number) =>
      n === 1 ? '1 conductor sin verificar' : `${n} conductores sin verificar`,
    negocios: (n: number) => (n === 1 ? '1 negocio por aprobar' : `${n} negocios por aprobar`),
  },
  en: {
    titulo: (n: number) =>
      n === 1 ? 'One zone needs the central team' : `${n} zones need the central team`,
    tipo: {
      panico_sin_responsable: 'no panic contact',
      panico_copiado: 'panic contact from another city',
      zona_sin_gerente: 'no Zone Manager',
      verificacion_por_completar: 'new drivers with an unfinished verification',
      comercio_por_aprobar: 'new businesses waiting for approval',
      grupo_sin_cargar: 'no WhatsApp group',
    } satisfies Record<Tipo, string>,
    cuantos: (tipo: Tipo, n: number) =>
      tipo === 'comercio_por_aprobar'
        ? n === 1
          ? 'one new business waiting for approval'
          : `${n} new businesses waiting for approval`
        : n === 1
          ? 'one new driver with an unfinished verification'
          : `${n} new drivers with an unfinished verification`,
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
    irComercios: 'Go to Merchants',
    resumen: 'Each box takes you to where it gets solved. It updates by itself.',
    problemas: (n: number) => (n === 1 ? 'one issue' : `${n} issues`),
    lleva: {
      zonas: 'Open this city in Zones',
      verificaciones: 'See these drivers in Verifications',
      comercios: 'See these businesses in Merchants',
    },
    horas: (h: number) => (h === 1 ? '1 hour' : `${h} hours`),
    porQue: {
      sin_gerente_local: 'no local manager',
      sin_atender: 'not solved in time',
      solo_central: 'up to the central team',
    } satisfies Record<Motivo, string>,
    corto: {
      panico_sin_responsable: 'No panic contact',
      panico_copiado: 'Panic contact from another city',
      zona_sin_gerente: 'No Zone Manager',
      grupo_sin_cargar: 'No WhatsApp group',
    },
    conductores: (n: number) => (n === 1 ? '1 driver unverified' : `${n} drivers unverified`),
    negocios: (n: number) => (n === 1 ? '1 business to approve' : `${n} businesses to approve`),
  },
};

/** Cada cuánto se lee de nuevo con la pestaña a la vista. */
export const REFRESCO_AVISOS_MS = 3 * 60_000;

/** Lo más urgente primero: sin gerente, pánico, verificaciones, negocios, grupo. */
const URGENCIA: Record<Tipo, number> = {
  zona_sin_gerente: 0,
  panico_sin_responsable: 1,
  panico_copiado: 2,
  verificacion_por_completar: 3,
  comercio_por_aprobar: 4,
  grupo_sin_cargar: 5,
};

type Ciudad = {
  zonaId: string;
  nombre: string;
  problemas: Escalado[];
  peso: number;
  horas: number;
};

/** Las ciudades de la más urgente a la menos: con lo crítico primero, luego más problemas, luego más horas. */
export function ordenarCiudades(escalados: Escalado[]): Ciudad[] {
  const por = new Map<string, Ciudad>();
  for (const e of escalados) {
    const c = por.get(e.zonaId) ?? {
      zonaId: e.zonaId,
      nombre: e.zonaNombre,
      problemas: [],
      peso: 0,
      horas: 0,
    };
    c.problemas.push(e);
    c.horas = Math.max(c.horas, e.horas);
    por.set(e.zonaId, c);
  }
  const lista = [...por.values()];
  for (const c of lista) {
    c.problemas.sort((a, b) => URGENCIA[a.tipo] - URGENCIA[b.tipo] || b.horas - a.horas);
    c.peso = Math.min(...c.problemas.map((p) => URGENCIA[p.tipo]));
  }
  return lista.sort(
    (a, b) =>
      a.peso - b.peso ||
      b.problemas.length - a.problemas.length ||
      b.horas - a.horas ||
      a.nombre.localeCompare(b.nombre),
  );
}

/** A dónde lleva cada problema: donde se resuelve, ya filtrado por la ciudad. */
export function destinoDelProblema(
  e: Escalado,
  base: string,
): { a: string; lleva: 'zonas' | 'verificaciones' | 'comercios' } {
  const z = encodeURIComponent(e.zonaId);
  if (e.tipo === 'verificacion_por_completar')
    return {
      a: `${base}/verifications?tipo=conductores&estado=no_pueden&zona=${z}`,
      lleva: 'verificaciones',
    };
  if (e.tipo === 'comercio_por_aprobar')
    return { a: `${base}/restaurants?zona=${z}`, lleva: 'comercios' };
  return { a: `${base}/zones?zona=${z}`, lleva: 'zonas' };
}

export function AvisosZonaCentral({ idioma, base = '/panel' }: { idioma: Idioma; base?: string }) {
  const t = enIdioma(TEXTOS_AVISOS_CENTRAL, idioma);
  const [d, setD] = useState<Respuesta | null>(null);
  const leer = useCallback(() => {
    let vivo = true;
    pedir<Respuesta>('GET', '/datos/admin/avisos-zona')
      .then((r) => vivo && setD(r))
      // Sin red un instante no borra lo que ya se veía: se queda con lo último y reintenta luego.
      .catch(() => vivo && setD((antes) => antes));
    return () => {
      vivo = false;
    };
  }, []);
  useEffect(() => {
    const parar = leer();
    // Con la pestaña en segundo plano no se pide nada; al volver, se lee de una vez.
    const reloj = setInterval(() => {
      if (document.visibilityState !== 'hidden') leer();
    }, REFRESCO_AVISOS_MS);
    const alVolver = () => {
      if (document.visibilityState !== 'hidden') leer();
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      parar();
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [leer]);
  // Una respuesta sin la lista (otra versión del servidor) no rompe el Resumen: no sale nada.
  if (!Array.isArray(d?.escalados) || !d.escalados.length) return null;
  const ciudades = ordenarCiudades(d.escalados);
  const etiqueta = (e: Escalado) =>
    e.tipo === 'verificacion_por_completar' || e.tipo === 'comercio_por_aprobar'
      ? (e.tipo === 'comercio_por_aprobar' ? t.negocios : t.conductores)(e.cuantos ?? 1)
      : (t.corto[e.tipo] ?? e.tipo);
  return (
    <section
      className="avisos-central"
      data-testid="avisos-zona-central"
      aria-label={t.titulo(ciudades.length)}
    >
      <header className="avisos-central-cab">
        <strong role="alert">{t.titulo(ciudades.length)}</strong>
        <span className="suave">{t.resumen}</span>
      </header>
      <ul className="avisos-central-lista">
        {ciudades.map((c) => (
          <li key={c.zonaId} className="avisos-ciudad" data-testid={`avisos-ciudad-${c.zonaId}`}>
            <div className="avisos-ciudad-cab">
              <h3>{c.nombre}</h3>
              <span className="suave">{t.problemas(c.problemas.length)}</span>
            </div>
            <ul className="avisos-problemas">
              {c.problemas.map((e) => {
                const ir = destinoDelProblema(e, base);
                return (
                  <li key={e.tipo}>
                    <Enlace a={ir.a} className="avisos-problema">
                      <span className="avisos-problema-texto">{etiqueta(e)}</span>
                      <span className="avisos-problema-meta">
                        {e.motivo === 'sin_atender' ? t.horas(e.horas) : t.porQue[e.motivo]}
                      </span>
                      <span className="avisos-problema-ir">{t.lleva[ir.lleva]}</span>
                    </Enlace>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
      {d.enManosLocales ? <p className="suave">{t.locales(d.enManosLocales)}</p> : null}
    </section>
  );
}

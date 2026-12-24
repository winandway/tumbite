import { useEffect, useState } from 'react';
import { type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { MapPin } from 'lucide-react';
import { pedir } from './zonaPanel';

/**
 * C-GERENTE-DOS-ZONAS (8 dic 2026, orden de Richard: el Gerente de Valencia dirige también Maracay) —
 * todos los países. Un Gerente con varias zonas elige arriba qué zona mira («Valencia ▾ / Maracay /
 * Todas»), como el «Todas las tiendas» de los paneles de negocio de los grandes: en una zona trabaja
 * (registra, vende, paga); en «Todas» ve el resumen de cada zona y la suma, y abre la que quiera.
 * El servidor solo acepta sus zonas.
 */
export const ZONA_TODAS = 'todas';
export type ZonaPanel = { id: string; nombre: string };

export const TEXTOS_ZONAS = {
  es: {
    zona: 'Zona',
    todas: 'Todas mis zonas',
    titulo: 'Todas mis zonas',
    pista: 'El resumen de cada zona y la suma. Toca una zona para trabajar en ella.',
    enEquipo: 'En tu equipo',
    conectados: 'Conectados',
    enCarrera: 'En carrera',
    retiros: 'Retiros por pagar',
    total: 'Total',
    abrir: 'Abrir',
    enMano: 'Dinero de Divoox en tu mano',
    enManoPista: 'Es uno solo para todas tus zonas.',
    // C-FONDO-PROPIO-GERENTE: los bolívares los pone el Gerente de su cuenta.
    fondoPropio: 'Tu fondo propio para pagar',
    cargando: 'Cargando tus zonas…',
    fallo: 'No pudimos leer esta zona. Intenta de nuevo en un momento.',
  },
  en: {
    zona: 'Zone',
    todas: 'All my zones',
    titulo: 'All my zones',
    pista: 'Each zone’s summary and the total. Tap a zone to work in it.',
    enEquipo: 'On your team',
    conectados: 'Online',
    enCarrera: 'On a trip',
    retiros: 'Payouts to pay',
    total: 'Total',
    abrir: 'Open',
    enMano: 'Divoox money in your hands',
    enManoPista: 'It’s one for all your zones.',
    fondoPropio: 'Your own fund to pay drivers',
    cargando: 'Loading your zones…',
    fallo: 'We couldn’t read this zone. Try again in a moment.',
  },
};

/** El selector de arriba: solo aparece con dos zonas o más. */
export function SelectorZona({
  idioma,
  zonas,
  valor,
  alCambiar,
}: {
  idioma: Idioma;
  zonas: ZonaPanel[];
  valor: string;
  alCambiar: (zona: string) => void;
}) {
  const t = enIdioma(TEXTOS_ZONAS, idioma);
  if (zonas.length < 2) return null;
  return (
    <label className="agente-selector-zona" data-testid="agente-selector-zona">
      <MapPin size={16} aria-hidden="true" />
      <select aria-label={t.zona} value={valor} onChange={(e) => alCambiar(e.target.value)}>
        {zonas.map((z) => (
          <option key={z.id} value={z.id}>
            {z.nombre}
          </option>
        ))}
        <option value={ZONA_TODAS}>{t.todas}</option>
      </select>
    </label>
  );
}

type Resumen = {
  zona: ZonaPanel;
  registrados: number;
  conectados: number;
  trabajando: number;
  porPagar: number;
  enMano: EnMano | null;
  fallo: boolean;
};

type Equipo = {
  equipo: {
    contadores: { registrados: number; conectados: number; trabajando: number };
  } | null;
};
type Retiros = {
  retiros: { estado: string }[];
  caja?: { enMano: number; fondoBs?: { disponible: number; cargado: number; propio?: boolean } };
};
type EnMano = { monto: number; moneda: 'USD' | 'VES'; propio?: boolean };

/**
 * C-CAJA-EN-MANO-UNA-CAJA: con fondo en bolívares, lo que tiene para pagar es ese fondo (como en su
 * pestaña de Retiros); los dólares en la mano solo cuentan para quien no tiene fondo en bolívares.
 */
const enManoDeLaCaja = (caja: Retiros['caja']): EnMano | null =>
  !caja
    ? null
    : caja.fondoBs && caja.fondoBs.cargado > 0
      ? { monto: caja.fondoBs.disponible, moneda: 'VES', propio: caja.fondoBs.propio }
      : { monto: caja.enMano, moneda: 'USD' };

/** «Todas mis zonas»: cada zona se lee con SU zona (el servidor no deja leer otra) y se suma aquí. */
export function TodasLasZonas({
  idioma,
  zonas,
  alAbrir,
}: {
  idioma: Idioma;
  zonas: ZonaPanel[];
  alAbrir: (zona: string) => void;
}) {
  const t = enIdioma(TEXTOS_ZONAS, idioma);
  const [filas, setFilas] = useState<Resumen[] | null>(null);
  useEffect(() => {
    let vivo = true;
    void Promise.all(
      zonas.map(async (zona): Promise<Resumen> => {
        try {
          const [e, r] = await Promise.all([
            pedir<Equipo>('GET', '/datos/agent/team', undefined, { zona: zona.id }),
            pedir<Retiros>('GET', '/datos/agent/withdrawals', undefined, { zona: zona.id }),
          ]);
          const c = e.equipo?.contadores;
          return {
            zona,
            registrados: c?.registrados ?? 0,
            conectados: c?.conectados ?? 0,
            trabajando: c?.trabajando ?? 0,
            porPagar: r.retiros.filter((x) => x.estado === 'pendiente').length,
            enMano: enManoDeLaCaja(r.caja),
            fallo: false,
          };
        } catch {
          return {
            zona,
            registrados: 0,
            conectados: 0,
            trabajando: 0,
            porPagar: 0,
            enMano: null,
            fallo: true,
          };
        }
      }),
    ).then((x) => vivo && setFilas(x));
    return () => {
      vivo = false;
    };
  }, [zonas]);
  if (!filas)
    return (
      <p className="pista" role="status">
        {t.cargando}
      </p>
    );
  const suma = (leer: (f: Resumen) => number) => filas.reduce((a, f) => a + leer(f), 0);
  // La caja es de la persona (una sola para todas sus zonas): se muestra una vez, nunca se suma.
  const enMano = filas.find((f) => f.enMano !== null)?.enMano ?? null;
  return (
    <section className="agente-todas" data-testid="agente-todas-las-zonas">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.pista}</p>
      {enMano !== null ? (
        <div className="agente-en-mano">
          <span>{enMano.propio ? t.fondoPropio : t.enMano}</span>
          <strong>{formatearMonto(enMano.monto, enMano.moneda, idioma)}</strong>
          <small>{t.enManoPista}</small>
        </div>
      ) : null}
      <div className="agente-todas-tabla" role="table">
        <div className="agente-todas-fila encabezado" role="row">
          <span role="columnheader">{t.zona}</span>
          <span role="columnheader">{t.enEquipo}</span>
          <span role="columnheader">{t.conectados}</span>
          <span role="columnheader">{t.enCarrera}</span>
          <span role="columnheader">{t.retiros}</span>
          <span role="columnheader" aria-label={t.abrir} />
        </div>
        {filas.map((f) => (
          <div
            key={f.zona.id}
            className="agente-todas-fila"
            role="row"
            data-testid={`agente-zona-${f.zona.id}`}
          >
            <span role="cell">
              <strong>{f.zona.nombre}</strong>
              {f.fallo ? <small className="peligro">{t.fallo}</small> : null}
            </span>
            <span role="cell" data-etiqueta={t.enEquipo}>
              {f.registrados}
            </span>
            <span role="cell" data-etiqueta={t.conectados}>
              {f.conectados}
            </span>
            <span role="cell" data-etiqueta={t.enCarrera}>
              {f.trabajando}
            </span>
            <span role="cell" data-etiqueta={t.retiros}>
              {f.porPagar}
            </span>
            <span role="cell">
              <button type="button" className="boton secundario" onClick={() => alAbrir(f.zona.id)}>
                {t.abrir}
              </button>
            </span>
          </div>
        ))}
        <div className="agente-todas-fila total" role="row" data-testid="agente-zonas-total">
          <span role="cell">
            <strong>{t.total}</strong>
          </span>
          <span role="cell" data-etiqueta={t.enEquipo}>
            {suma((f) => f.registrados)}
          </span>
          <span role="cell" data-etiqueta={t.conectados}>
            {suma((f) => f.conectados)}
          </span>
          <span role="cell" data-etiqueta={t.enCarrera}>
            {suma((f) => f.trabajando)}
          </span>
          <span role="cell" data-etiqueta={t.retiros}>
            {suma((f) => f.porPagar)}
          </span>
          <span role="cell" />
        </div>
      </div>
    </section>
  );
}

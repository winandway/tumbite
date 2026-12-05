import { useState } from 'react';
import type { Idioma } from '@tumbite/compartido';

/**
 * C-TABULADOR-EQUIPO (5 dic 2026, Richard): el formulario sencillo del equipo local.
 *
 * La página de referencia (divoox-progreso.sitios.dev/tabulador-precios) manda sus filas en el enlace
 * (#importar=…). Esta página las muestra, las manda al servidor y dice cuáles quedaron aplicadas y
 * cuáles en revisión. Sin cuenta y sin panel: la clave corta del equipo va en el enlace y el servidor
 * solo aplica lo que cae en el rango de la tarifa.
 */
type Fila = { lugar: string; via?: string; moto?: number | null; carro?: number | null };
type Resultado = {
  lugar: string;
  servicio: 'moto' | 'carro';
  precio: number;
  estado: string;
  motivo: string | null;
};

const T = {
  es: {
    titulo: 'Precios de mi ciudad',
    intro:
      'Revisa los precios que cargaste. Al aplicar, Divoox los usa en la app para los viajes de esos sectores.',
    vacio:
      'Abre esta página desde el botón «Guardar en Divoox» de la lista de precios. No hay precios en este enlace.',
    sector: 'Sector',
    moto: 'Moto',
    carro: 'Carro',
    aplicar: 'Aplicar en Divoox',
    aplicando: 'Aplicando…',
    listo: (n: number, p: number) =>
      n > 0
        ? `${n} precio(s) aplicados${p ? `; ${p} quedaron en revisión y te decimos por qué` : ''}.`
        : `Ninguno se pudo aplicar todavía. Revisa el motivo de cada uno.`,
    aplicado: 'Aplicado',
    revisar: 'En revisión',
    error: 'No pudimos guardar. Revisa tu conexión e inténtalo otra vez.',
    volver: 'Volver a la lista',
    sinCambios: 'No hay precios nuevos en este enlace.',
  },
  en: {
    titulo: 'My city prices',
    intro:
      'Check the prices you entered. When you apply them, Divoox uses them in the app for those areas.',
    vacio:
      'Open this page from the “Save to Divoox” button on the price list. There are no prices in this link.',
    sector: 'Area',
    moto: 'Motorbike',
    carro: 'Car',
    aplicar: 'Apply in Divoox',
    aplicando: 'Applying…',
    listo: (n: number, p: number) =>
      n > 0
        ? `${n} price(s) applied${p ? `; ${p} are under review and we tell you why` : ''}.`
        : 'None could be applied yet. Check the reason for each one.',
    aplicado: 'Applied',
    revisar: 'Under review',
    error: 'We couldn’t save. Check your connection and try again.',
    volver: 'Back to the list',
    sinCambios: 'There are no new prices in this link.',
  },
};

/** El mismo lector del enlace de la página de referencia (base64 de un JSON de filas). */
export function leerFilas(hash: string): Fila[] {
  const m = /importar=([^&]+)/.exec(hash);
  if (!m?.[1]) return [];
  try {
    const crudo = decodeURIComponent(escape(atob(decodeURIComponent(m[1]))));
    const filas = JSON.parse(crudo) as unknown;
    if (!Array.isArray(filas)) return [];
    return filas
      .filter(
        (f): f is Fila =>
          !!f &&
          typeof f === 'object' &&
          typeof (f as Fila).lugar === 'string' &&
          (Number((f as Fila).moto) > 0 || Number((f as Fila).carro) > 0),
      )
      .slice(0, 200);
  } catch {
    return [];
  }
}

const VUELTA = /^https:\/\/divoox-progreso\.sitios\.dev\//;
const dinero = (n: number, moneda: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: moneda || 'USD' }).format(n / 100);

function datosDelEnlace(): { filas: Fila[]; zona: string; clave: string; volver: string | null } {
  if (typeof window === 'undefined')
    return { filas: [], zona: 'guayana', clave: 'guayana', volver: null };
  const p = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const v = p.get('volver');
  return {
    filas: leerFilas(window.location.hash),
    zona: p.get('zona') || 'guayana',
    clave: p.get('clave') || 'guayana',
    volver: v && VUELTA.test(v) ? v : null,
  };
}

export function PreciosEquipo({ idioma }: { idioma: Idioma }) {
  const t = T[idioma === 'en' ? 'en' : 'es'];
  const [datos] = useState(datosDelEnlace);
  const { filas, zona, clave, volver } = datos;
  const [estado, setEstado] = useState<'listo' | 'enviando' | 'hecho' | 'error'>('listo');
  const [resultados, setResultados] = useState<Resultado[]>([]);
  const [aviso, setAviso] = useState('');
  async function aplicar() {
    setEstado('enviando');
    setAviso('');
    try {
      const r = await fetch('/datos/tabulador/equipo', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ zona, clave, filas }),
      });
      const d = (await r.json().catch(() => ({}))) as {
        resultados?: Resultado[];
        aplicados?: number;
        pendientes?: number;
        error?: string;
      };
      if (!r.ok) throw new Error(d.error || t.error);
      setResultados(d.resultados ?? []);
      setAviso(t.listo(d.aplicados ?? 0, d.pendientes ?? 0));
      setEstado('hecho');
    } catch (e) {
      setAviso(e instanceof Error ? e.message : t.error);
      setEstado('error');
    }
  }
  return (
    <section
      className="pagina-formulario"
      style={{ maxWidth: 620, margin: '0 auto', padding: '28px 18px 60px' }}
      data-testid="precios-equipo"
    >
      <h1 style={{ fontSize: 30, margin: '0 0 8px' }}>{t.titulo}</h1>
      <p style={{ color: '#555', fontSize: 16, lineHeight: 1.45 }}>{t.intro}</p>
      {!filas.length ? <p style={{ marginTop: 18 }}>{t.vacio}</p> : null}
      {filas.length ? (
        <>
          <div
            style={{
              marginTop: 18,
              border: '1px solid #E6E7EA',
              borderRadius: 12,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1.6fr 1fr 1fr',
                gap: 8,
                padding: '10px 14px',
                background: '#F6F6F6',
                fontWeight: 700,
                fontSize: 13,
              }}
            >
              <span>{t.sector}</span>
              <span style={{ textAlign: 'right' }}>{t.moto}</span>
              <span style={{ textAlign: 'right' }}>{t.carro}</span>
            </div>
            {filas.map((f, i) => (
              <div
                key={`${f.lugar}-${i}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1.6fr 1fr 1fr',
                  gap: 8,
                  padding: '10px 14px',
                  borderTop: '1px solid #E6E7EA',
                  fontSize: 15,
                }}
              >
                <span>{f.lugar}</span>
                <span style={{ textAlign: 'right' }}>
                  {f.moto ? dinero(f.moto * 100, 'USD') : '—'}
                </span>
                <span style={{ textAlign: 'right' }}>
                  {f.carro ? dinero(f.carro * 100, 'USD') : '—'}
                </span>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="boton"
            onClick={() => void aplicar()}
            disabled={estado === 'enviando' || estado === 'hecho'}
            style={{ marginTop: 18, width: '100%', minHeight: 48 }}
            data-testid="precios-equipo-aplicar"
          >
            {estado === 'enviando' ? t.aplicando : t.aplicar}
          </button>
          {aviso ? (
            <p
              role="status"
              style={{
                marginTop: 12,
                color: estado === 'error' ? '#B00020' : '#0B6B3A',
                fontWeight: 600,
              }}
            >
              {aviso}
            </p>
          ) : null}
          {resultados.length ? (
            <ul style={{ marginTop: 12, paddingLeft: 18, color: '#333', fontSize: 14 }}>
              {resultados.map((r, i) => (
                <li key={`${r.lugar}-${r.servicio}-${i}`}>
                  {r.lugar} · {r.servicio === 'moto' ? t.moto : t.carro}:{' '}
                  {r.estado === 'aplicada' ? t.aplicado : t.revisar}
                  {r.motivo ? ` — ${r.motivo}` : ''}
                </li>
              ))}
            </ul>
          ) : null}
          {volver && estado === 'hecho' ? (
            <p style={{ marginTop: 18 }}>
              <a href={volver} style={{ color: '#B00020', fontWeight: 700 }}>
                {t.volver}
              </a>
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

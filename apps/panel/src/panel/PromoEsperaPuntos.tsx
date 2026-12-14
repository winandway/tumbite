import { useCallback, useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  LIMITES_REGLA_ESPERA,
  REGLA_ESPERA_PUNTOS,
  type ReglaEsperaPuntos,
  almacenNavegador,
  ejemploEspera,
  enIdioma,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';

/**
 * C-ESPERA-PUNTOS-PROMO (13 dic 2026, Richard por Gerencia) — por país y por ciudad. La espera con
 * puntos es una PROMOCIÓN: aquí se enciende o se apaga y se fijan sus números (minutos sin puntos,
 * puntos por minuto, cuántos puntos valen cuánto y el tope por viaje). Una tarjeta por país y una por
 * cada ciudad, con su frase de ejemplo en vivo. Cada cambio queda en el historial (quién, cuándo,
 * antes → después) y vale solo para las esperas nuevas: los puntos ya ganados conservan su valor.
 * El descuento lo paga Divoox de su parte: al conductor nunca se le descuenta nada.
 */

type Datos = {
  fabrica: ReglaEsperaPuntos;
  reglas: { pais: string; ciudad: string | null; regla: ReglaEsperaPuntos; cambiadoEn: string }[];
  ciudades: { id: string; nombre: string; pais: string }[];
  historial: {
    id: string;
    pais: string;
    ciudad: string | null;
    antes: ReglaEsperaPuntos | null;
    despues: ReglaEsperaPuntos | null;
    quien: string;
    cuando: string;
  }[];
};

/** Lo que se escribe en una tarjeta (texto, para no perder lo que la persona está tecleando). */
type Campos = {
  activa: boolean;
  minutosSinPuntos: string;
  puntosPorMinuto: string;
  puntosUnidad: string;
  dolares: string;
  tope: string;
};

const T = {
  es: {
    titulo: 'Espera con puntos',
    ayuda:
      'Promoción para que el pasajero no cancele mientras se busca conductor: gana puntos por esperar y los usa para pagar el Servicio Divoox de su próximo viaje. El descuento lo paga Divoox de su parte: el conductor cobra su viaje completo. Un cambio vale solo para las esperas nuevas; los puntos ya ganados conservan su valor.',
    todoElPais: 'Todo el país',
    origen: {
      ciudad: 'Regla propia de la ciudad',
      propiaPais: 'Regla del país',
      pais: 'Sigue la del país',
      fabrica: 'Regla de fábrica',
    },
    encendida: 'Encendida',
    apagada: 'Apagada',
    minutosSinPuntos: 'Minutos sin puntos al empezar',
    puntosPorMinuto: 'Puntos por minuto',
    equivalencia: 'Cuántos puntos valen cuánto',
    puntos: 'puntos',
    usd: 'USD',
    tope: 'Tope de puntos por viaje',
    ejemplo: (p: number, v: string) =>
      `Con esto, un cliente que espera 15 minutos gana ${p} ${p === 1 ? 'punto' : 'puntos'} = ${v}.`,
    ejemploApagada:
      'Apagada: no aparece la tarjeta verde y nadie gana puntos nuevos. Los ya ganados se siguen usando.',
    guardar: 'Guardar',
    usarPais: 'Usar la regla del país',
    usarFabrica: 'Volver a la regla de fábrica',
    guardado: 'Guardado. Vale para las esperas que empiecen desde ahora.',
    historial: 'Historial de cambios',
    sinHistorial: 'Todavía no hay cambios.',
    nada: 'Sin regla propia',
    fila: (quien: string, cuando: string) => `${quien} · ${cuando}`,
    resumen: (r: ReglaEsperaPuntos, v: string) =>
      `${r.activa ? 'Encendida' : 'Apagada'} · ${r.minutosSinPuntos} min sin puntos · ${r.puntosPorMinuto} por minuto · ${r.puntosUnidad} = ${v} · tope ${r.tope}`,
    rango: (campo: string, min: number, max: number) => `«${campo}» va de ${min} a ${max}.`,
    dolarMal: 'Escribe el valor en dólares, por ejemplo 0.50.',
    cargando: 'Cargando…',
  },
  en: {
    titulo: 'Wait points',
    ayuda:
      'A promotion so riders don’t cancel while we look for a driver: they earn points for waiting and use them to pay the Divoox Service fee on their next ride. Divoox pays the discount out of its own share: the driver always gets the full fare. A change applies only to new waits; points already earned keep their value.',
    todoElPais: 'Whole country',
    origen: {
      ciudad: 'City’s own rule',
      propiaPais: 'Country rule',
      pais: 'Follows the country',
      fabrica: 'Default rule',
    },
    encendida: 'On',
    apagada: 'Off',
    minutosSinPuntos: 'Minutes with no points at the start',
    puntosPorMinuto: 'Points per minute',
    equivalencia: 'How many points are worth how much',
    puntos: 'points',
    usd: 'USD',
    tope: 'Points cap per ride',
    ejemplo: (p: number, v: string) =>
      `With this, a rider who waits 15 minutes earns ${p} ${p === 1 ? 'point' : 'points'} = ${v}.`,
    ejemploApagada:
      'Off: the green card doesn’t show and no one earns new points. Points already earned can still be used.',
    guardar: 'Save',
    usarPais: 'Use the country’s rule',
    usarFabrica: 'Go back to the default rule',
    guardado: 'Saved. It applies to waits that start from now on.',
    historial: 'Change history',
    sinHistorial: 'No changes yet.',
    nada: 'No rule of its own',
    fila: (quien: string, cuando: string) => `${quien} · ${cuando}`,
    resumen: (r: ReglaEsperaPuntos, v: string) =>
      `${r.activa ? 'On' : 'Off'} · ${r.minutosSinPuntos} min with no points · ${r.puntosPorMinuto} per minute · ${r.puntosUnidad} = ${v} · cap ${r.tope}`,
    rango: (campo: string, min: number, max: number) => `“${campo}” goes from ${min} to ${max}.`,
    dolarMal: 'Type the value in dollars, for example 0.50.',
    cargando: 'Loading…',
  },
};

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
const clave = (pais: string, ciudad: string | null) => `${pais}:${ciudad ?? ''}`;

const aCampos = (r: ReglaEsperaPuntos): Campos => ({
  activa: r.activa,
  minutosSinPuntos: String(r.minutosSinPuntos),
  puntosPorMinuto: String(r.puntosPorMinuto),
  puntosUnidad: String(r.puntosUnidad),
  dolares: (r.centavosUnidad / 100).toFixed(2),
  tope: String(r.tope),
});

/** Lo escrito como regla, o el primer error (con el nombre del campo, en palabras). */
function aRegla(c: Campos, t: (typeof T)['es']): ReglaEsperaPuntos | string {
  const L = LIMITES_REGLA_ESPERA;
  const entero = (s: string, l: { min: number; max: number }, campo: string) => {
    const n = Number(s.trim());
    return Number.isInteger(n) && n >= l.min && n <= l.max ? n : t.rango(campo, l.min, l.max);
  };
  const sin = entero(c.minutosSinPuntos, L.minutosSinPuntos, t.minutosSinPuntos);
  if (typeof sin === 'string') return sin;
  const ppm = entero(c.puntosPorMinuto, L.puntosPorMinuto, t.puntosPorMinuto);
  if (typeof ppm === 'string') return ppm;
  const pu = entero(c.puntosUnidad, L.puntosUnidad, t.puntos);
  if (typeof pu === 'string') return pu;
  const d = Number(c.dolares.trim().replace(',', '.'));
  const cu = Math.round(d * 100);
  if (!Number.isFinite(d) || cu < L.centavosUnidad.min || cu > L.centavosUnidad.max)
    return t.dolarMal;
  const tope = entero(c.tope, L.tope, t.tope);
  if (typeof tope === 'string') return tope;
  return {
    activa: c.activa,
    minutosSinPuntos: sin,
    puntosPorMinuto: ppm,
    puntosUnidad: pu,
    centavosUnidad: cu,
    tope,
  };
}

export function PromoEsperaPuntos({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<{ clave: string; texto: string } | null>(null);
  const [ok, setOk] = useState('');
  const [enviando, setEnviando] = useState('');
  // Lo que la persona va escribiendo en cada tarjeta se guarda solo (no se pierde si se va).
  const b = useBorrador<{ cambios: Record<string, Campos> }>({
    formulario: 'super-promo-espera-puntos',
    inicial: { cambios: {} },
    almacen: almacenNavegador,
  });
  const cambios = b.valores.cambios ?? {};

  const cargar = useCallback(() => {
    pedir<Datos>('GET', '/datos/admin/espera-puntos/promo')
      .then(setDatos)
      .catch((x: unknown) => setError({ clave: '', texto: mensaje(x) }));
  }, []);
  useEffect(cargar, [cargar]);

  if (!datos)
    return (
      <section data-testid="promo-espera-puntos">
        <h2>{t.titulo}</h2>
        {error ? (
          <p className="texto-error" role="alert">
            {error.texto}
          </p>
        ) : (
          <p className="pista">{t.cargando}</p>
        )}
      </section>
    );

  const usd = (centavos: number) => formatearMonto(centavos, 'USD', idioma);
  const propia = (pais: string, ciudad: string | null) =>
    datos.reglas.find((r) => r.pais === pais && r.ciudad === ciudad)?.regla ?? null;
  const vigente = (pais: string, ciudad: string | null) => {
    const r = ciudad ? propia(pais, ciudad) : null;
    if (r) return { regla: r, origen: 'ciudad' as const };
    const p = propia(pais, null);
    if (p) return { regla: p, origen: ciudad ? ('pais' as const) : ('propiaPais' as const) };
    return { regla: datos.fabrica ?? REGLA_ESPERA_PUNTOS, origen: 'fabrica' as const };
  };
  const nombreCiudad = (id: string | null) =>
    id ? (datos.ciudades.find((c) => c.id === id)?.nombre ?? id) : t.todoElPais;
  const paises = [
    ...new Set([...datos.ciudades.map((c) => c.pais), ...datos.reglas.map((r) => r.pais)]),
  ].sort();

  async function guardar(pais: string, ciudad: string | null, regla: ReglaEsperaPuntos | null) {
    const k = clave(pais, ciudad);
    setError(null);
    setOk('');
    setEnviando(k);
    try {
      const r = await pedir<Datos>('PUT', '/datos/admin/espera-puntos/promo', {
        pais,
        ...(ciudad ? { ciudad } : {}),
        regla,
      });
      setDatos(r);
      b.cambiar('cambios', Object.fromEntries(Object.entries(cambios).filter(([x]) => x !== k)));
      setOk(k);
    } catch (x) {
      // Lo escrito se queda en la tarjeta para reintentar.
      setError({ clave: k, texto: mensaje(x) });
    } finally {
      setEnviando('');
    }
  }

  function Tarjeta({ pais, ciudad }: { pais: string; ciudad: string | null }) {
    const k = clave(pais, ciudad);
    const v = vigente(pais, ciudad);
    const c = new Map(Object.entries(cambios)).get(k) ?? aCampos(v.regla);
    const poner = (campo: keyof Campos, valor: string | boolean) =>
      b.cambiar('cambios', { ...cambios, [k]: { ...c, [campo]: valor } });
    const regla = aRegla(c, t);
    const ej = typeof regla === 'string' ? null : ejemploEspera(15, regla);
    const tienePropia = propia(pais, ciudad) != null;
    const id = `pep-${k.replace(/[^a-zA-Z0-9]/g, '-')}`;
    return (
      <div
        className="tarjeta-form"
        data-testid={`promo-espera-${k}`}
        style={{ display: 'grid', gap: 10, margin: '12px 0' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>
            {ciudad ? nombreCiudad(ciudad) : `${pais} · ${t.todoElPais}`}
          </h3>
          <span className="pista" style={{ margin: 0 }}>
            {t.origen[v.origen]}
          </span>
          <label className="interruptor" style={{ marginLeft: 'auto' }}>
            <input
              type="checkbox"
              role="switch"
              checked={c.activa}
              onChange={(e) => poner('activa', e.target.checked)}
              data-testid={`${id}-activa`}
            />
            {c.activa ? t.encendida : t.apagada}
          </label>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: 16,
            alignItems: 'end',
          }}
        >
          <div className="campo">
            <label htmlFor={`${id}-sin`}>{t.minutosSinPuntos}</label>
            <input
              id={`${id}-sin`}
              inputMode="numeric"
              style={{ width: '100%', maxWidth: 160 }}
              value={c.minutosSinPuntos}
              onChange={(e) => poner('minutosSinPuntos', e.target.value)}
            />
          </div>
          <div className="campo">
            <label htmlFor={`${id}-ppm`}>{t.puntosPorMinuto}</label>
            <input
              id={`${id}-ppm`}
              inputMode="numeric"
              style={{ width: '100%', maxWidth: 160 }}
              value={c.puntosPorMinuto}
              onChange={(e) => poner('puntosPorMinuto', e.target.value)}
            />
          </div>
          <div className="campo">
            <label htmlFor={`${id}-tope`}>{t.tope}</label>
            <input
              id={`${id}-tope`}
              inputMode="numeric"
              style={{ width: '100%', maxWidth: 160 }}
              value={c.tope}
              onChange={(e) => poner('tope', e.target.value)}
            />
          </div>
          <fieldset
            className="campo"
            style={{ border: 0, padding: 0, margin: 0, gridColumn: '1 / -1' }}
          >
            <legend>{t.equivalencia}</legend>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <input
                aria-label={t.puntos}
                inputMode="numeric"
                style={{ width: 72 }}
                value={c.puntosUnidad}
                onChange={(e) => poner('puntosUnidad', e.target.value)}
                data-testid={`${id}-pu`}
              />
              <span>{t.puntos} =</span>
              <input
                aria-label={t.usd}
                inputMode="decimal"
                style={{ width: 72 }}
                value={c.dolares}
                onChange={(e) => poner('dolares', e.target.value)}
                data-testid={`${id}-usd`}
              />
              <span>{t.usd}</span>
            </div>
          </fieldset>
        </div>
        <p className="pista" data-testid={`${id}-ejemplo`} style={{ fontWeight: 600 }}>
          {typeof regla === 'string'
            ? regla
            : regla.activa && ej
              ? t.ejemplo(ej.puntos, usd(ej.centavos))
              : t.ejemploApagada}
        </p>
        {error?.clave === k ? (
          <p className="texto-error" role="alert">
            {error.texto}
          </p>
        ) : null}
        {ok === k ? (
          <p className="texto-exito" role="status">
            {t.guardado}
          </p>
        ) : null}
        <div className="fila-botones">
          <button
            type="button"
            className="boton"
            disabled={enviando !== '' || typeof regla === 'string'}
            onClick={() => typeof regla !== 'string' && void guardar(pais, ciudad, regla)}
            data-testid={`${id}-guardar`}
          >
            {t.guardar}
          </button>
          {tienePropia ? (
            <button
              type="button"
              className="boton secundario"
              disabled={enviando !== ''}
              onClick={() => void guardar(pais, ciudad, null)}
            >
              {ciudad ? t.usarPais : t.usarFabrica}
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <section data-testid="promo-espera-puntos">
      <h2>
        {t.titulo} <AyudaAqui guia="wait-points-promotion" idioma={idioma} />
      </h2>
      <p className="pista">{t.ayuda}</p>
      {error && !error.clave ? (
        <p className="texto-error" role="alert">
          {error.texto}
        </p>
      ) : null}
      {b.recuperado ? (
        <p className="aviso-borrador">
          {idioma === 'en'
            ? 'We recovered what you were typing.'
            : 'Recuperamos lo que estabas escribiendo.'}{' '}
          <button type="button" className="enlace" onClick={() => void b.empezarDeNuevo()}>
            {idioma === 'en' ? 'Start over' : 'Empezar de nuevo'}
          </button>
        </p>
      ) : null}
      {paises.map((pais) => (
        <div key={pais}>
          {Tarjeta({ pais, ciudad: null })}
          {datos.ciudades
            .filter((z) => z.pais === pais)
            .map((z) => (
              <div key={z.id}>{Tarjeta({ pais, ciudad: z.id })}</div>
            ))}
        </div>
      ))}
      <h3>{t.historial}</h3>
      {datos.historial.length === 0 ? (
        <p className="pista">{t.sinHistorial}</p>
      ) : (
        <ul className="lista-simple" data-testid="promo-espera-historial">
          {datos.historial.map((h) => (
            <li key={h.id}>
              <strong>
                {h.pais} · {nombreCiudad(h.ciudad)}
              </strong>{' '}
              — {t.fila(h.quien, h.cuando)}
              <br />
              <span className="pista">
                {h.antes ? t.resumen(h.antes, usd(h.antes.centavosUnidad)) : t.nada} →{' '}
                {h.despues ? t.resumen(h.despues, usd(h.despues.centavosUnidad)) : t.nada}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

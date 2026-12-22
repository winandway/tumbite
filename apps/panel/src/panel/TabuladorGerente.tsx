import { TarifasEspeciales } from './TarifasEspeciales';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  enIdioma,
  almacenNavegador,
  montoATexto,
  textoAMonto,
  useBorrador,
} from '@tumbite/compartido';
import { api } from './api';
import { AvisoBorrador } from './AvisoBorrador';
import { CampoDireccion } from '../sitio/CampoDireccion';
import { EncuestaTabulador } from './EncuestaTabulador';
import { SubirListaPrecios } from './SubirListaPrecios';

/** El color de cada estado: verde lo aplicado, ámbar lo que espera, rojo lo no aprobado. */
const CLASE_ESTADO = new Map<string, string>([
  ['aplicada', 'insignia-aprobado'],
  ['pendiente', 'insignia-pendiente'],
  ['revisar', 'insignia-pendiente'],
  ['rechazada', 'insignia-rechazado'],
]);

/**
 * C-TABULADOR-SERVIDOR (2 dic 2026, Richard): el tabulador de la zona del Gerente, guardado en Divoox. El
 * Gerente escribe el sector (con el buscador de direcciones, que da su punto en el mapa), Moto o Carro y
 * el precio. Si queda entre la mitad y el doble de lo que cobra la tarifa de la ciudad, se aplica solo;
 * si no, espera a Divoox; sin punto, queda «Por ubicar» y no se cobra fijo.
 * También recibe lo que el Gerente dejó guardado en la página de referencia (enlace con #importar=…):
 * nada se pierde en el celular.
 */
type Sector = {
  lugar: string;
  grupo: string | null;
  moto: number | null;
  carro: number | null;
  revisar: boolean;
};
type Propuesta = {
  id: string;
  servicio: 'moto' | 'carro';
  lugar: string;
  precio: number;
  moneda: string;
  estado: 'aplicada' | 'pendiente' | 'revisar' | 'rechazada' | 'deshecha';
  calculado: number | null;
  creadaEn: string;
  grupo?: string | null;
  punto?: { lat: number; lng: number } | null;
};
type ZonaTabulador = {
  fleetPartner?: boolean;
  zona: { id: string; nombre: string; moneda: string };
  salida: { nombre: string };
  sectores: Sector[];
  propuestas: Propuesta[];
};
/** Lo que trae el enlace de la página de referencia: precios en dólares (o la moneda de la ciudad). */
export type FilaImportada = {
  lugar: string;
  via?: string;
  moto?: number | null;
  carro?: number | null;
};

const T = {
  es: {
    titulo: 'Tabulador de mi zona',
    detalle:
      'Los precios fijos de tu ciudad desde {salida}. Lo razonable se aplica al momento; lo demás lo revisa Divoox.',
    promoSinComision:
      'El saldo promocional no genera comisión: lo que un conductor paga con él no cuenta para tu parte del equipo.',
    nada: 'Esta cuenta no tiene acceso al tabulador. Verifica tu cuenta o solicita acceso a Soporte.',
    sector: 'Sector',
    buscar: 'Escribe el sector y elígelo de la lista',
    servicio: 'Servicio',
    carro: 'Carro',
    precio: 'Precio',
    grupo: 'Vía o zona (opcional)',
    mandar: 'Guardar precio',
    mandando: 'Guardando…',
    sectores: 'Precios vigentes',
    sinSectores: 'Tu ciudad todavía no tiene precios fijos. Agrega el primero arriba.',
    propuestas: 'Tus últimos cambios',
    estados: {
      aplicada: 'Aplicado',
      pendiente: 'Lo revisa Divoox',
      revisar: 'Por revisar',
      rechazada: 'No aprobado',
      deshecha: 'Deshecho',
    },
    aplicada: 'Listo: el precio ya rige en la app.',
    pendiente: 'Guardado. Está lejos de la tarifa de la ciudad, así que Divoox lo revisa.',
    revisar:
      'Guardado. Elige el sector de la lista para que tenga su punto en el mapa; mientras tanto no se cobra fijo.',
    faltaPrecio: 'Escribe el precio.',
    importar: 'Tienes {n} precios guardados en la página de referencia.',
    importarBoton: 'Mandarlos a Divoox',
    importando: 'Mandando {i} de {n}…',
    importado: 'Tus precios se enviaron a Divoox ({n}). Abajo ves en qué quedó cada uno.',
    error: 'No se pudo guardar. Revisa tu conexión e inténtalo otra vez.',
    confirmar: 'Confirmar',
  },
  en: {
    titulo: 'My zone price list',
    detalle:
      'Fixed prices in your city from {salida}. Reasonable prices apply right away; Divoox reviews the rest.',
    promoSinComision:
      'Promotional balance does not generate commission: what a driver pays with it does not count toward your team share.',
    nada: 'This account does not have access to the price list. Check your account or contact Support.',
    sector: 'Area',
    buscar: 'Type the area and pick it from the list',
    servicio: 'Service',
    carro: 'Car',
    precio: 'Price',
    grupo: 'Route or zone (optional)',
    mandar: 'Save price',
    mandando: 'Saving…',
    sectores: 'Current prices',
    sinSectores: 'Your city has no fixed prices yet. Add the first one above.',
    propuestas: 'Your latest changes',
    estados: {
      aplicada: 'Applied',
      pendiente: 'Divoox is reviewing it',
      revisar: 'To review',
      rechazada: 'Not approved',
      deshecha: 'Undone',
    },
    aplicada: 'Done: the price is live in the app.',
    pendiente: 'Saved. It is far from the city fare, so Divoox will review it.',
    revisar:
      'Saved. Pick the area from the list so it gets its map point; until then no fixed price applies.',
    faltaPrecio: 'Enter the price.',
    importar: 'You have {n} prices saved on the reference page.',
    importarBoton: 'Send them to Divoox',
    importando: 'Sending {i} of {n}…',
    importado: 'Your prices were sent to Divoox ({n}). See below how each one ended up.',
    error: 'Could not save. Check your connection and try again.',
    confirmar: 'Confirm',
  },
};

const VACIO = { lugar: '', lat: '', lng: '', servicio: 'moto', precio: '', grupo: '' };

/** Lee lo que la página de referencia manda en el enlace (#importar=<base64 de JSON>). */
export function leerImportacion(hash: string): FilaImportada[] {
  const m = /importar=([^&]+)/.exec(hash);
  if (!m?.[1]) return [];
  try {
    const crudo = decodeURIComponent(escape(atob(decodeURIComponent(m[1]))));
    const filas = JSON.parse(crudo) as unknown;
    if (!Array.isArray(filas)) return [];
    return filas
      .filter(
        (f): f is FilaImportada =>
          !!f && typeof f === 'object' && typeof (f as FilaImportada).lugar === 'string',
      )
      .slice(0, 200);
  } catch {
    return [];
  }
}

/**
 * C-TABULADOR-ENVIO-SOLO (2 dic 2026, Richard por Gerencia: «nunca más un texto que diga que algo quedó
 * guardado sin guardarlo»). La página de referencia abre este enlace con `auto=1` cuando el equipo
 * tiene precios sin enviar: el panel los manda solo y vuelve a la página (solo a la del sitio de
 * progreso de Divoox) con `#enviado=<firma>`, donde se dice «Tus precios se enviaron a Divoox».
 */
const VUELTA_PERMITIDA = /^https:\/\/divoox-progreso\.sitios\.dev\//;
export function leerEnvioAutomatico(hash: string): {
  auto: boolean;
  volver: string | null;
  firma: string;
} {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const volver = p.get('volver');
  return {
    auto: p.get('auto') === '1',
    volver: volver && VUELTA_PERMITIDA.test(volver) ? volver : null,
    firma: (p.get('firma') ?? '').slice(0, 64),
  };
}

const sinAcentos = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

export function TabuladorGerente({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [zonas, setZonas] = useState<ZonaTabulador[] | null>(null);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [importar, setImportar] = useState<FilaImportada[]>(() =>
    typeof window === 'undefined' ? [] : leerImportacion(window.location.hash),
  );
  const [progreso, setProgreso] = useState('');
  const b = useBorrador({
    formulario: 'tabulador-gerente',
    inicial: VACIO,
    almacen: almacenNavegador,
  });
  const v = b.valores;

  const cargar = useCallback(
    () =>
      api
        .pedir<{ zonas: ZonaTabulador[] }>('GET', '/datos/gerente-zona/tabulador')
        .then((d) => setZonas(d.zonas))
        .catch(() => setError(t.error)),
    [t.error],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const [seleccion, elegirZona] = useState('');
  const z0 = zonas?.find((z) => z.zona.id === seleccion) ?? zonas?.[0];
  // C-TABULADOR-ENVIO-SOLO: con `auto=1`, apenas se sabe la zona del Gerente, se mandan solos (una vez).
  const autoHecho = useRef(false);
  useEffect(() => {
    if (autoHecho.current || !z0 || z0.fleetPartner || zonas?.length !== 1 || !importar.length)
      return;
    if (typeof window === 'undefined' || !leerEnvioAutomatico(window.location.hash).auto) return;
    autoHecho.current = true;
    void Promise.resolve().then(() => mandarImportados());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [z0, importar, zonas]);
  if (zonas && !z0)
    return (
      <section className="super" data-testid="tabulador-gerente">
        <h1>{t.titulo}</h1>
        <p>{t.nada}</p>
      </section>
    );
  const moneda = z0?.zona.moneda ?? 'USD';
  const pais = z0?.zona.id.slice(0, 2) ?? null;

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!z0) return;
    setAviso('');
    setError('');
    const precio = textoAMonto(v.precio, moneda);
    if (!precio) {
      setError(t.faltaPrecio);
      return;
    }
    setEnviando(true);
    try {
      const r = await api.pedir<{ propuesta: Propuesta }>(
        'POST',
        '/datos/gerente-zona/tabulador/propuestas',
        {
          zona: z0.zona.id,
          servicio: v.servicio,
          lugar: v.lugar.split(',')[0]?.trim() || v.lugar,
          grupo: v.grupo || null,
          precio,
          lat: v.lat ? Number(v.lat) : null,
          lng: v.lng ? Number(v.lng) : null,
        },
      );
      setAviso(t[r.propuesta.estado as 'aplicada' | 'pendiente' | 'revisar'] ?? '');
      await b.limpiar();
      await cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : t.error);
    } finally {
      setEnviando(false);
    }
  }

  /**
   * Un precio que espera revisión y ya tiene su punto (por ejemplo, la propuesta de Divoox): el Gerente lo
   * confirma como suyo con un toque y pasa por la regla de siempre.
   */
  async function confirmar(p: Propuesta) {
    if (!z0 || !p.punto) return;
    setEnviando(true);
    setAviso('');
    setError('');
    try {
      const r = await api.pedir<{ propuesta: Propuesta }>(
        'POST',
        '/datos/gerente-zona/tabulador/propuestas',
        {
          zona: z0.zona.id,
          servicio: p.servicio,
          lugar: p.lugar,
          grupo: p.grupo ?? null,
          precio: p.precio,
          lat: p.punto.lat,
          lng: p.punto.lng,
        },
      );
      setAviso(
        new Map<string, string>([
          ['aplicada', t.aplicada],
          ['pendiente', t.pendiente],
        ]).get(r.propuesta.estado) ?? t.revisar,
      );
      await cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : t.error);
    } finally {
      setEnviando(false);
    }
  }

  /** Busca el punto de un sector importado: la primera sugerencia cuyo nombre lo contiene. */
  async function puntoDe(lugar: string): Promise<{ lat: number; lng: number } | null> {
    try {
      const s = await api.pedir<{
        sugerencias: { id: string; principal?: string; texto?: string }[];
      }>(
        'GET',
        `/datos/lugares/sugerencias?q=${encodeURIComponent(lugar)}${pais ? `&pais=${pais}` : ''}`,
      );
      const buena = s.sugerencias.find((x) =>
        sinAcentos(x.principal ?? x.texto ?? '').includes(sinAcentos(lugar)),
      );
      if (!buena) return null;
      const d = await api.pedir<{
        punto?: { lat: number; lng: number };
        lat?: number;
        lng?: number;
      }>('GET', `/datos/lugares/punto/${encodeURIComponent(buena.id)}`);
      // Un lugar propio o del tabulador trae su punto de la base; uno de Google, dentro de «punto».
      const p =
        d.punto ??
        (typeof d.lat === 'number' && typeof d.lng === 'number'
          ? { lat: d.lat, lng: d.lng }
          : null);
      return p;
    } catch {
      return null;
    }
  }

  async function mandarImportados() {
    if (!z0) return;
    const cola = importar.flatMap((f) =>
      (['moto', 'carro'] as const)
        .map((s) => ({ s, valor: s === 'moto' ? f.moto : f.carro }))
        .filter((x) => typeof x.valor === 'number' && x.valor > 0)
        .map((x) => ({ ...f, servicio: x.s, precio: Math.round((x.valor as number) * 100) })),
    );
    setError('');
    for (const [i, f] of cola.entries()) {
      setProgreso(t.importando.replace('{i}', String(i + 1)).replace('{n}', String(cola.length)));
      const punto = await puntoDe(f.lugar);
      try {
        await api.pedir('POST', '/datos/gerente-zona/tabulador/propuestas', {
          zona: z0.zona.id,
          servicio: f.servicio,
          lugar: f.lugar,
          grupo: f.via ?? null,
          precio: f.precio,
          lat: punto?.lat ?? null,
          lng: punto?.lng ?? null,
        });
      } catch (x) {
        setError(x instanceof ErrorApi ? x.message : t.error);
        setProgreso('');
        return;
      }
    }
    setProgreso('');
    setAviso(t.importado.replace('{n}', String(cola.length)));
    setImportar([]);
    const envio = typeof window === 'undefined' ? null : leerEnvioAutomatico(window.location.hash);
    if (typeof window !== 'undefined') history.replaceState(null, '', window.location.pathname);
    await cargar();
    // Vuelve a la página de referencia para que marque los precios como enviados.
    if (envio?.volver)
      window.setTimeout(() => {
        window.location.href = `${envio.volver}#enviado=${encodeURIComponent(envio.firma)}`;
      }, 2500);
  }

  const precio = (n: number | null) => (n == null ? '—' : montoATexto(n, moneda));

  return (
    <section className="super" data-testid="tabulador-gerente">
      <h1>{t.titulo}</h1>
      {zonas && zonas.length > 1 ? (
        <label className="campo">
          {idioma === 'es' ? 'Ciudad' : 'City'}
          <select
            value={z0?.zona.id}
            disabled={enviando}
            onChange={(e) => {
              elegirZona(e.target.value);
              void b.limpiar();
              setAviso('');
              setError('');
            }}
          >
            {zonas.map((z) => (
              <option key={z.zona.id} value={z.zona.id}>
                {z.zona.nombre}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {z0?.fleetPartner ? (
        <p className="pd-detalle">
          <strong>Fleet Partner</strong> · {z0.zona.nombre}
        </p>
      ) : null}
      {z0 && !z0.fleetPartner ? <TarifasEspeciales idioma={idioma} /> : null}
      {z0 ? <p className="pd-detalle">{t.detalle.replace('{salida}', z0.salida.nombre)}</p> : null}
      {/* C-PROMO-SIN-COMISION (6 dic 2026, Gerencia): dicho con claridad donde el Gerente fija precios. */}
      {z0 && !z0.fleetPartner ? (
        <p className="pd-detalle" data-testid="tabulador-promo-sin-comision">
          {t.promoSinComision}
        </p>
      ) : null}
      {z0 && !z0.fleetPartner ? (
        <EncuestaTabulador
          key={z0.zona.id}
          zonaId={z0.zona.id}
          ciudad={z0.zona.nombre}
          moneda={z0.zona.moneda}
          idioma={idioma}
          alAprobar={() => void cargar()}
        />
      ) : null}
      {/* C-LISTA-PRECIOS: el Gerente sube la lista de su ciudad y queda en vivo al aplicar. */}
      {z0 ? (
        <SubirListaPrecios key={z0.zona.id} idioma={idioma} como="gerente" ciudad={z0.zona} />
      ) : null}
      {importar.length ? (
        <div className="tarjeta-form" data-testid="tabulador-importar">
          <p>{t.importar.replace('{n}', String(importar.length))}</p>
          {progreso ? (
            <p role="status">{progreso}</p>
          ) : (
            <button type="button" className="boton" onClick={() => void mandarImportados()}>
              {t.importarBoton}
            </button>
          )}
        </div>
      ) : null}
      {aviso ? (
        <p role="status" className="exito" data-testid="tabulador-aviso">
          {aviso}
        </p>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}

      <form className="flex-form" onSubmit={(e) => void guardar(e)} noValidate>
        <AvisoBorrador
          visible={b.recuperado}
          idioma={idioma}
          empezar={() => void b.empezarDeNuevo()}
        />
        <CampoDireccion
          etiqueta={t.sector}
          placeholder={t.buscar}
          valor={v.lugar}
          pais={pais}
          cambiar={(x) => b.setValores((o) => ({ ...o, lugar: x, lat: '', lng: '' }))}
          alElegir={(d) =>
            b.setValores((o) => ({
              ...o,
              lugar: d.direccion.split(',')[0] || d.direccion,
              lat: String(d.punto.lat),
              lng: String(d.punto.lng),
            }))
          }
        />
        <label className="campo">
          <span>{t.servicio}</span>
          <select value={v.servicio} onChange={(e) => b.cambiar('servicio', e.target.value)}>
            <option value="moto">Moto</option>
            <option value="carro">{t.carro}</option>
          </select>
        </label>
        <label className="campo">
          <span>
            {t.precio} ({moneda})
          </span>
          <input
            inputMode="decimal"
            value={v.precio}
            onChange={(e) => b.cambiar('precio', e.target.value)}
          />
        </label>
        <label className="campo">
          <span>{t.grupo}</span>
          <input value={v.grupo} onChange={(e) => b.cambiar('grupo', e.target.value)} />
        </label>
        <button type="submit" className="boton" disabled={enviando}>
          {enviando ? t.mandando : t.mandar}
        </button>
      </form>

      <h2>{t.sectores}</h2>
      {z0 && !z0.sectores.length ? <p>{t.sinSectores}</p> : null}
      {z0?.sectores.length ? (
        <ul className="tabulador-lista" data-testid="tabulador-sectores">
          {z0.sectores.map((s) => (
            <li key={s.lugar}>
              <span>
                <b>{s.lugar}</b>
                {s.grupo ? <small> · {s.grupo}</small> : null}
              </span>
              <span className="tabulador-precios">
                Moto {precio(s.moto)} · {t.carro} {precio(s.carro)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {z0?.propuestas.length ? (
        <>
          <h2>{t.propuestas}</h2>
          <ul className="tabulador-lista" data-testid="tabulador-propuestas">
            {z0.propuestas.slice(0, 30).map((p) => (
              <li key={p.id}>
                <span>
                  <b>{p.lugar}</b> · {p.servicio === 'moto' ? 'Moto' : t.carro} · {precio(p.precio)}
                </span>
                <span className={`insignia ${CLASE_ESTADO.get(p.estado) ?? ''}`}>
                  {t.estados[p.estado]}
                </span>
                {p.estado === 'revisar' && p.punto ? (
                  <button
                    type="button"
                    className="boton secundario"
                    disabled={enviando}
                    onClick={() => void confirmar(p)}
                  >
                    {t.confirmar}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

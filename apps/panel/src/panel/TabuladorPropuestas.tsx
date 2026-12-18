import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma, montoATexto } from '@tumbite/compartido';
import { api } from './api';
import { CampoDireccion } from '../sitio/CampoDireccion';
import { usePermisos } from './permisosPanel';
import { ListaCasos, TarjetaCaso, useFiltroCiudad } from './armazon/Piezas';

/** El color de cada estado: verde lo aplicado, ámbar lo que espera, rojo lo no aprobado. */
const CLASE_ESTADO = new Map<string, string>([
  ['aplicada', 'insignia-aprobado'],
  ['pendiente', 'insignia-pendiente'],
  ['revisar', 'insignia-pendiente'],
  ['rechazada', 'insignia-rechazado'],
]);

/**
 * C-TABULADOR-SERVIDOR (2 dic 2026, Richard): lo que proponen los Gerentes de Zona en el tabulador de su
 * ciudad. Lo razonable ya se aplicó solo (con «Deshacer»); lo que está lejos de la tarifa espera un toque
 * («Aprobar» o «No aprobar»); lo que no tiene punto se ubica en el mapa y se aprueba.
 */
type Propuesta = {
  id: string;
  zona: string;
  ciudad?: string | null;
  servicio: 'moto' | 'carro';
  moneda: string;
  lugar: string;
  grupo: string | null;
  precio: number;
  punto: { lat: number; lng: number } | null;
  calculado: number | null;
  rango: { minimo: number; maximo: number } | null;
  estado: 'aplicada' | 'pendiente' | 'revisar' | 'rechazada' | 'deshecha';
  precioAnterior: number | null;
  rutaNueva: boolean;
  creadaEn: string;
};

const T = {
  es: {
    titulo: 'Tabulador de los Gerentes de Zona',
    detalle:
      'Entre la mitad y el doble de la tarifa de la ciudad se aplica solo. Lo demás espera tu toque; lo que no tiene punto se ubica en el mapa.',
    nada: 'No hay propuestas todavía.',
    estados: {
      aplicada: 'Aplicado',
      pendiente: 'Por aprobar',
      revisar: 'Por revisar',
      rechazada: 'No aprobado',
      deshecha: 'Deshecho',
    },
    tarifa: 'Tarifa de la ciudad',
    rango: 'se aplica solo entre {min} y {max}',
    sinTarifa: 'Sin tarifa para comparar',
    antes: 'antes {p}',
    nuevo: 'sector nuevo',
    aprobar: (lugar: string) => `Aprobar el precio de ${lugar}`,
    rechazar: (lugar: string) => `No aprobar el precio de ${lugar}`,
    deshacer: (lugar: string) => `Deshacer el precio de ${lugar}`,
    ubicar: 'Punto del sector',
    buscar: 'Busca el sector en el mapa',
    error: 'No se pudo hacer. Inténtalo otra vez.',
    todas: 'Aprobar todas las de {zona}',
    todasDetalle:
      'Así cambia lo que paga el pasajero en cada sector (paga el menor entre el precio fijo y la tarifa). Nada cambia hasta que confirmes.',
    confirmarTodas: 'Confirmar y aplicar {n}',
    cancelar: 'Cancelar',
    sinPuntoTodas: '{n} sin punto en el mapa: quedan como están.',
    hechoTodas: (n: number) =>
      n === 1 ? 'Listo: 1 precio aplicado.' : `Listo: ${n} precios aplicados.`,
  },
  en: {
    titulo: 'Zone Manager price lists',
    detalle:
      'Prices between half and double the city fare apply on their own. The rest wait for your tap; areas without a point get placed on the map.',
    nada: 'No proposals yet.',
    estados: {
      aplicada: 'Applied',
      pendiente: 'To approve',
      revisar: 'To review',
      rechazada: 'Not approved',
      deshecha: 'Undone',
    },
    tarifa: 'City fare',
    rango: 'applies on its own between {min} and {max}',
    sinTarifa: 'No fare to compare',
    antes: 'was {p}',
    nuevo: 'new area',
    aprobar: (lugar: string) => `Approve the price for ${lugar}`,
    rechazar: (lugar: string) => `Decline the price for ${lugar}`,
    deshacer: (lugar: string) => `Undo the price for ${lugar}`,
    ubicar: 'Area point',
    buscar: 'Find the area on the map',
    error: 'That did not work. Try again.',
    todas: 'Approve all in {zona}',
    todasDetalle:
      'This is how the rider’s price changes in each area (they pay the lower of the fixed price and the fare). Nothing changes until you confirm.',
    confirmarTodas: 'Confirm and apply {n}',
    cancelar: 'Cancel',
    sinPuntoTodas: '{n} without a map point: they stay as they are.',
    hechoTodas: (n: number) => (n === 1 ? 'Done: 1 price applied.' : `Done: ${n} prices applied.`),
  },
};

type Cambio = {
  id: string;
  lugar: string;
  servicio: 'moto' | 'carro';
  aplicable: boolean;
  antes?: number | null;
  despues?: number;
};
type VistaTodas = {
  zona: { id: string; nombre: string; moneda: string };
  aplicables: number;
  sinPunto: number;
  cambios: Cambio[];
};

export function TabuladorPropuestas({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  // Soporte ve el tabulador; aprobar, no aprobar y deshacer es de quien tiene el permiso.
  const puedeDecidir = usePermisos().puedeVer('viajes.aprobar_tabulador');
  const [lista, setLista] = useState<Propuesta[] | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [ubicando, setUbicando] = useState<
    Record<string, { texto: string; lat?: number; lng?: number }>
  >({});

  const cargar = useCallback(
    () =>
      api
        .pedir<{ propuestas: Propuesta[] }>('GET', '/datos/admin/tabulador')
        .then((d) => setLista(d.propuestas))
        .catch(() => setError(t.error)),
    [t.error],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function hacer(p: Propuesta, accion: 'aprobar' | 'rechazar' | 'deshacer') {
    setOcupado(p.id);
    setError('');
    try {
      const punto = ubicando[p.id];
      await api.pedir(
        'POST',
        `/datos/admin/tabulador/propuestas/${p.id}/${accion}`,
        accion === 'aprobar' && punto?.lat != null ? { lat: punto.lat, lng: punto.lng } : {},
      );
      await cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : t.error);
    } finally {
      setOcupado(null);
    }
  }

  const m = (n: number, moneda: string) => montoATexto(n, moneda);
  const { visibles: propuestasVisibles, selector: filtroCiudad } = useFiltroCiudad(
    lista ?? [],
    idioma,
  );

  // C-TABULADOR-APROBAR-TODAS: primero se ve viejo → nuevo de cada sector; aplica solo al confirmar.
  const [vista, setVista] = useState<VistaTodas | null>(null);
  const [hecho, setHecho] = useState('');
  const zonasPorDecidir = [
    ...new Set(
      (lista ?? [])
        .filter((p) => p.estado === 'pendiente' || p.estado === 'revisar')
        .map((p) => p.zona),
    ),
  ];
  async function todas(zona: string, confirmar: boolean) {
    setOcupado(`zona:${zona}`);
    setError('');
    setHecho('');
    try {
      const r = await api.pedir<VistaTodas & { aplicado: boolean }>(
        'POST',
        `/datos/admin/tabulador/zonas/${zona}/aprobar-todas`,
        { confirmar },
      );
      if (confirmar) {
        setVista(null);
        setHecho(t.hechoTodas(r.aplicables));
        await cargar();
      } else setVista(r);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : t.error);
    } finally {
      setOcupado(null);
    }
  }

  return (
    <section className="tarjeta-form" id="tabulador" data-testid="tabulador-propuestas-admin">
      <h2>{t.titulo}</h2>
      <p className="pd-detalle">{t.detalle}</p>
      {error ? <p role="alert">{error}</p> : null}
      {lista && !lista.length ? <p>{t.nada}</p> : null}
      {hecho ? (
        <p className="insignia insignia-aprobado" role="status">
          {hecho}
        </p>
      ) : null}
      {puedeDecidir && !vista
        ? zonasPorDecidir.map((zona) => (
            <button
              key={zona}
              type="button"
              className="boton"
              data-testid={`aprobar-todas-${zona}`}
              disabled={ocupado === `zona:${zona}`}
              onClick={() => void todas(zona, false)}
            >
              {t.todas.replace('{zona}', zona)}
            </button>
          ))
        : null}
      {vista ? (
        <div className="tarjeta-form" data-testid="aprobar-todas-vista">
          <h3>{t.todas.replace('{zona}', vista.zona.nombre)}</h3>
          <p className="pd-detalle">{t.todasDetalle}</p>
          <ul className="tabulador-lista">
            {vista.cambios
              .filter((x) => x.aplicable)
              .map((x) => (
                <li key={x.id} data-testid="aprobar-todas-cambio">
                  <b>{x.lugar}</b> ·{' '}
                  {x.servicio === 'moto' ? 'Moto' : idioma === 'en' ? 'Car' : 'Carro'} ·{' '}
                  {x.antes != null ? m(x.antes, vista.zona.moneda) : '—'} →{' '}
                  <b>{m(x.despues ?? 0, vista.zona.moneda)}</b>
                </li>
              ))}
          </ul>
          {vista.sinPunto ? (
            <p className="pd-detalle">{t.sinPuntoTodas.replace('{n}', String(vista.sinPunto))}</p>
          ) : null}
          <div className="acciones">
            <button
              type="button"
              className="boton"
              data-testid="aprobar-todas-confirmar"
              disabled={!vista.aplicables || ocupado === `zona:${vista.zona.id}`}
              onClick={() => void todas(vista.zona.id, true)}
            >
              {t.confirmarTodas.replace('{n}', String(vista.aplicables))}
            </button>
            <button type="button" className="boton secundario" onClick={() => setVista(null)}>
              {t.cancelar}
            </button>
          </div>
        </div>
      ) : null}
      {filtroCiudad}
      <ListaCasos testId="tabulador-propuestas">
        {propuestasVisibles.map((p) => (
          <TarjetaCaso
            key={p.id}
            testId={`propuesta-${p.estado}`}
            quien={p.lugar}
            ciudad={p.ciudad}
            monto={m(p.precio, p.moneda)}
            montoTono="neutro"
            acciones={
              puedeDecidir && (p.estado === 'pendiente' || p.estado === 'revisar') ? (
                <>
                  <button
                    type="button"
                    className="boton"
                    disabled={
                      ocupado === p.id ||
                      (p.estado === 'revisar' && !p.punto && ubicando[p.id]?.lat == null)
                    }
                    onClick={() => void hacer(p, 'aprobar')}
                  >
                    {t.aprobar(p.lugar)}
                  </button>
                  <button
                    type="button"
                    className="boton secundario"
                    disabled={ocupado === p.id}
                    onClick={() => void hacer(p, 'rechazar')}
                  >
                    {t.rechazar(p.lugar)}
                  </button>
                </>
              ) : puedeDecidir && p.estado === 'aplicada' ? (
                <button
                  type="button"
                  className="boton secundario"
                  disabled={ocupado === p.id}
                  onClick={() => void hacer(p, 'deshacer')}
                >
                  {t.deshacer(p.lugar)}
                </button>
              ) : null
            }
          >
            <p>
              {p.zona} · {p.servicio === 'moto' ? 'Moto' : idioma === 'en' ? 'Car' : 'Carro'}{' '}
              <span className={`insignia ${CLASE_ESTADO.get(p.estado) ?? ''}`}>
                {t.estados[p.estado]}
              </span>
            </p>
            <small>
              {p.calculado != null && p.rango
                ? `${t.tarifa}: ${m(p.calculado, p.moneda)} · ${t.rango
                    .replace('{min}', m(p.rango.minimo, p.moneda))
                    .replace('{max}', m(p.rango.maximo, p.moneda))}`
                : t.sinTarifa}
              {p.estado === 'aplicada'
                ? ` · ${p.rutaNueva || p.precioAnterior == null ? t.nuevo : t.antes.replace('{p}', m(p.precioAnterior, p.moneda))}`
                : ''}
            </small>
            {puedeDecidir && p.estado === 'revisar' && !p.punto ? (
              <CampoDireccion
                etiqueta={t.ubicar}
                placeholder={t.buscar}
                valor={ubicando[p.id]?.texto ?? p.lugar}
                pais={p.zona.slice(0, 2)}
                cambiar={(x) => setUbicando((o) => ({ ...o, [p.id]: { texto: x } }))}
                alElegir={(d) =>
                  setUbicando((o) => ({
                    ...o,
                    [p.id]: { texto: d.direccion, lat: d.punto.lat, lng: d.punto.lng },
                  }))
                }
              />
            ) : null}
          </TarjetaCaso>
        ))}
      </ListaCasos>
    </section>
  );
}

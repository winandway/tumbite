import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  montoATexto,
  textoAMonto,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { CampoDireccion } from '../sitio/CampoDireccion';

/**
 * C-TABULADOR-SECTORES (8 dic 2026, orden de Richard): Configuración → Tarifas por país o ciudad. La
 * tabla de sectores de la ciudad con su zona, moto y carro; el interruptor del precio exacto; agregar un
 * sector con el buscador de direcciones (C-DIRECCION-SUGERENCIAS); importar desde texto o CSV con vista
 * previa (nada se guarda sin «Guardar»); y la tarifa por km calibrada para lo que no está en la tabla.
 */

type Precio = { id: string; precio: number; calculado: number | null } | null;
export type SectorVista = {
  nombre: string;
  zona: number | null;
  rango: string | null;
  lat: number;
  lng: number;
  radioKm: number;
  km: number;
  revisar: boolean;
  todaLaCiudad: boolean;
  moto: Precio;
  carro: Precio;
};
type ResumenTarifa = { base: number; porKm: number; porMinuto: number; minimo: number };
type Calibracion = {
  antes: ResumenTarifa & { errorMedio: number };
  despues: ResumenTarifa & { errorMedio: number };
  puntos: number;
} | null;
export type Vista = {
  ciudades: { id: string; nombre: string; pais: string; conTabulador: boolean }[];
  zona?: { id: string; nombre: string; moneda: string };
  nucleo?: { nombre: string; radioKm: number };
  exacto?: boolean;
  sectores?: SectorVista[];
  tarifas?: { moto: ResumenTarifa | null; carro: ResumenTarifa | null };
  calibracion?: { moto?: Calibracion; carro?: Calibracion };
  avisoDiferenciaPb?: number;
};
type FilaVista = {
  nombre: string;
  zona: number;
  moto: number | null;
  carro: number | null;
  estado: 'nuevo' | 'cambia' | 'igual';
  antes: { moto: number | null; carro: number | null } | null;
  direccion: string | null;
  sinPunto: boolean;
  lat: number;
  lng: number;
};
type Edicion = { zona: string; moto: string; carro: string };

const T = {
  es: {
    titulo: 'Tarifas por país o ciudad',
    intro:
      'El tabulador de cada ciudad: lo que cuesta ir desde la salida hasta cada sector, en moto y en carro. Con el precio exacto encendido, ese viaje cobra lo que dice la tabla, de ida y de vuelta. Lo que no está en la tabla cobra la tarifa por kilómetro de la ciudad.',
    ciudad: 'Ciudad',
    elegir: 'Elige una ciudad',
    conTabulador: 'con tabulador',
    exacto: 'Cobrar el precio exacto del tabulador',
    exactoAyuda:
      'Encendido: el viaje entre la salida y un sector cobra lo de la tabla, sea más caro o más barato que la tarifa por kilómetro. Apagado: el pasajero paga el menor de los dos.',
    salida: (n: string, r: number) => `Salida: ${n} (todo lo que está a ${r} km de su centro).`,
    sector: 'Sector',
    zona: 'Zona',
    km: 'Distancia',
    moto: 'Moto',
    carro: 'Carro',
    porKm: 'Tarifa por km',
    estado: 'Estado',
    porRevisar: 'Punto por revisar: no se cobra fijo',
    todaCiudad: 'Desde cualquier punto de la ciudad',
    diferencia: 'Lejos de la tarifa por km',
    ok: 'Cobrando',
    sinSectores: 'Esta ciudad todavía no tiene sectores. Agrégalos uno por uno o impórtalos abajo.',
    guardar: 'Guardar cambios',
    guardando: 'Guardando…',
    sinCambios: 'No hay cambios para guardar.',
    guardado: (n: number, c: number) =>
      `Guardado: ${n} ${n === 1 ? 'sector nuevo' : 'sectores nuevos'} y ${c} ${c === 1 ? 'cambio' : 'cambios'}. Ya cobra así en la app.`,
    sinPunto: (l: string) =>
      `Sin punto en el mapa (quedan por revisar, no se cobran fijo hasta ubicarlos): ${l}.`,
    agregar: 'Agregar un sector',
    buscar: 'Escribe el sector y elige la dirección',
    agregarBoton: 'Agregar sector',
    faltaPunto: 'Elige el sector de la lista para tener su punto en el mapa.',
    faltaPrecio: 'Escribe la zona y al menos un precio (moto o carro).',
    importar: 'Importar desde texto o CSV',
    importarAyuda:
      'Pega el tabulador del equipo («Core 8 · Zona 3 · 8 a 14 km · moto $5,00 · carro $7,50») o columnas de una hoja de cálculo: sector; zona; moto; carro (y, si quieres, lat; lng). Primero ves qué cambia; nada se guarda hasta que toques «Guardar».',
    pegar: 'Tabulador',
    ver: 'Ver qué cambia',
    leyendo: 'Leyendo…',
    nuevo: 'Nuevo',
    cambia: 'Cambia',
    igual: 'Igual',
    antesAhora: 'Antes → ahora',
    punto: 'Punto en el mapa',
    sinPuntoCorto: 'No lo encontré: queda por revisar',
    puntoGuardado: 'El que ya tenía',
    lineasMalas: 'Líneas que no se pudieron leer',
    linea: (n: number) => `Línea ${n}`,
    guardarImportados: (n: number) => `Guardar ${n} ${n === 1 ? 'sector' : 'sectores'}`,
    nadaQueImportar: 'No hay nada que cambie.',
    calibrar: 'Tarifa por km para lo que no está en la tabla',
    calibrarAyuda:
      'La base y el precio por kilómetro que más se parecen a los precios de la tabla. Así un viaje entre dos sectores cobra parecido a lo que cobraría la calle.',
    ahora: 'Ahora',
    calibrada: 'Calibrada',
    base: 'Base',
    precioKm: 'Por km',
    precioMinuto: 'Por minuto',
    minimo: 'Mínimo',
    errorMedio: 'Se aparta de la tabla, en promedio',
    aplicar: 'Usar la tarifa calibrada',
    aplicada: 'La tarifa calibrada ya está cobrando.',
    yaCalibrada: 'La tarifa ya es la calibrada.',
    confirmarAplicar:
      '¿Usar la tarifa calibrada en esta ciudad? Cambia el precio de los viajes que no están en la tabla.',
    error: 'No se pudo cargar el tabulador. Inténtalo otra vez.',
    zonaInvalida: (n: string) => `Revisa la zona o los precios de ${n}.`,
  },
  en: {
    titulo: 'Fares by country or city',
    intro:
      "Each city's fare table: what a ride from the starting point to each area costs, by moto and by car. With exact prices on, that ride charges what the table says, both ways. Anything not in the table charges the city's per-km fare.",
    ciudad: 'City',
    elegir: 'Choose a city',
    conTabulador: 'with fare table',
    exacto: 'Charge the exact table price',
    exactoAyuda:
      'On: a ride between the starting point and an area charges the table price, higher or lower than the distance fare. Off: the rider pays the lower of the two.',
    salida: (n: string, r: number) =>
      `Starting point: ${n} (anything within ${r} km of its center).`,
    sector: 'Area',
    zona: 'Zone',
    km: 'Distance',
    moto: 'Moto',
    carro: 'Car',
    porKm: 'Per-km fare',
    estado: 'Status',
    porRevisar: 'Location to review: not charged as fixed',
    todaCiudad: 'From anywhere in the city',
    diferencia: 'Far from the distance fare',
    ok: 'Charging',
    sinSectores: 'This city has no areas yet. Add them one by one or import them below.',
    guardar: 'Save changes',
    guardando: 'Saving…',
    sinCambios: 'There are no changes to save.',
    guardado: (n: number, c: number) =>
      `Saved: ${n} new ${n === 1 ? 'area' : 'areas'} and ${c} ${c === 1 ? 'change' : 'changes'}. The app already charges this.`,
    sinPunto: (l: string) =>
      `No location on the map (they stay under review and are not charged as fixed until placed): ${l}.`,
    agregar: 'Add an area',
    buscar: 'Type the area and pick the address',
    agregarBoton: 'Add area',
    faltaPunto: 'Pick the area from the list so it has its location on the map.',
    faltaPrecio: 'Enter the zone and at least one price (moto or car).',
    importar: 'Import from text or CSV',
    importarAyuda:
      "Paste the team's table («Core 8 · Zona 3 · 8 a 14 km · moto $5,00 · carro $7,50») or spreadsheet columns: area; zone; moto; car (and, optionally, lat; lng). You see what changes first; nothing is saved until you tap «Save».",
    pegar: 'Fare table',
    ver: 'See what changes',
    leyendo: 'Reading…',
    nuevo: 'New',
    cambia: 'Changes',
    igual: 'Same',
    antesAhora: 'Before → now',
    punto: 'Map location',
    sinPuntoCorto: 'Not found: stays under review',
    puntoGuardado: 'The one it already had',
    lineasMalas: 'Lines that could not be read',
    linea: (n: number) => `Line ${n}`,
    guardarImportados: (n: number) => `Save ${n} ${n === 1 ? 'area' : 'areas'}`,
    nadaQueImportar: 'Nothing changes.',
    calibrar: 'Distance fare for anything not in the table',
    calibrarAyuda:
      'The base and per-km price closest to the table prices. A ride between two areas then charges close to what the street charges.',
    ahora: 'Now',
    calibrada: 'Calibrated',
    base: 'Base',
    precioKm: 'Per km',
    precioMinuto: 'Per minute',
    minimo: 'Minimum',
    errorMedio: 'Average gap from the table',
    aplicar: 'Use the calibrated fare',
    aplicada: 'The calibrated fare is now charging.',
    yaCalibrada: 'The fare is already the calibrated one.',
    confirmarAplicar:
      'Use the calibrated fare in this city? It changes the price of rides that are not in the table.',
    error: 'Could not load the fare table. Try again.',
    zonaInvalida: (n: string) => `Check the zone or the prices of ${n}.`,
  },
};

const VACIO = { texto: '', nombre: '', lat: '', lng: '', zona: '', moto: '', carro: '' };
const PREFERIDA = 'VE-BOL-GUAYANA';

/** ¿El precio de la tabla se aparta de la tarifa por km más que el aviso? (para revisarlo). */
export function lejosDeLaTarifa(p: Precio, avisoPb: number): boolean {
  if (!p || p.calculado == null || p.calculado <= 0) return false;
  return Math.abs(p.precio - p.calculado) * 10_000 > avisoPb * p.calculado;
}

export function TabuladorSectores({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [vista, setVista] = useState<Vista | null>(null);
  const [zona, setZona] = useState('');
  const [ediciones, setEdiciones] = useState<Record<string, Edicion>>({});
  const [filasImportar, setFilasImportar] = useState<FilaVista[] | null>(null);
  const [errores, setErrores] = useState<{ linea: number; texto: string; motivo: string }[]>([]);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const b = useBorrador({
    formulario: 'tabulador-sectores',
    inicial: VACIO,
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const moneda = vista?.zona?.moneda ?? 'USD';
  const dinero = (c: number | null | undefined) =>
    c == null ? '—' : formatearMonto(c, moneda, idioma);

  const zonaMostrada = useRef<string | undefined>(undefined);
  const cargar = useCallback(
    (id: string) =>
      pedir<Vista>(
        'GET',
        `/datos/admin/tabulador/sectores${id ? `?zona=${encodeURIComponent(id)}` : ''}`,
      )
        .then((d) => {
          setVista(d);
          // C-TABULADOR-NO-BORRA-LO-ESCRITO: lo escrito se borra solo al CAMBIAR de ciudad. Al abrir, la
          // pantalla carga dos veces (la lista y después la ciudad elegida, que suele ser la misma): si la
          // segunda llegaba tarde, borraba en silencio el precio que la persona ya había escrito.
          if (zonaMostrada.current !== d.zona?.id) setEdiciones({});
          zonaMostrada.current = d.zona?.id;
          if (!id) {
            const primera =
              d.ciudades.find((c) => c.id === PREFERIDA) ??
              d.ciudades.find((c) => c.conTabulador) ??
              d.ciudades[0];
            if (primera) setZona(primera.id);
          }
        })
        .catch(() => setError(t.error)),
    [t.error],
  );
  useEffect(() => {
    void cargar(zona);
  }, [cargar, zona]);

  const enviar = async (cuerpo: object): Promise<boolean> => {
    setOcupado(true);
    setError('');
    setMensaje('');
    try {
      const r = await pedir<
        Vista & { resumen: { nuevos: number; cambiados: number }; sinPunto: string[] }
      >('PUT', '/datos/admin/tabulador/sectores', { zona, ...cuerpo });
      setVista((x) => ({ ...r, ciudades: x?.ciudades ?? r.ciudades }));
      setEdiciones({});
      setMensaje(
        [
          t.guardado(r.resumen.nuevos, r.resumen.cambiados),
          r.sinPunto.length ? t.sinPunto(r.sinPunto.join(', ')) : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
      return true;
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : String(e));
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const editar = (s: SectorVista, campo: keyof Edicion, valor: string) =>
    setEdiciones((x) => ({
      ...x,
      [s.nombre]: {
        zona: x[s.nombre]?.zona ?? String(s.zona ?? ''),
        moto: x[s.nombre]?.moto ?? (s.moto ? montoATexto(s.moto.precio, moneda) : ''),
        carro: x[s.nombre]?.carro ?? (s.carro ? montoATexto(s.carro.precio, moneda) : ''),
        [campo]: valor,
      },
    }));

  const precioDe = (texto: string) => {
    if (!texto.trim()) return null;
    const n = textoAMonto(texto, moneda);
    return Number.isInteger(n) && n > 0 ? n : Number.NaN;
  };

  const guardarTabla = async () => {
    const cambios = Object.entries(ediciones);
    if (!cambios.length) {
      setMensaje(t.sinCambios);
      return;
    }
    const sectores = [];
    for (const [nombre, e] of cambios) {
      const s = vista?.sectores?.find((x) => x.nombre === nombre);
      const zonaN = Number(e.zona);
      const moto = precioDe(e.moto);
      const carro = precioDe(e.carro);
      if (
        !s ||
        !Number.isInteger(zonaN) ||
        zonaN < 1 ||
        Number.isNaN(moto) ||
        Number.isNaN(carro) ||
        (moto == null && carro == null)
      ) {
        setError(t.zonaInvalida(nombre));
        return;
      }
      sectores.push({ nombre, zona: zonaN, rango: s.rango, moto, carro, lat: s.lat, lng: s.lng });
    }
    await enviar({ sectores });
  };

  const agregar = async () => {
    const lat = Number(v.lat);
    const lng = Number(v.lng);
    if (!v.lat || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      setError(t.faltaPunto);
      return;
    }
    const zonaN = Number(v.zona);
    const moto = precioDe(v.moto);
    const carro = precioDe(v.carro);
    if (
      !Number.isInteger(zonaN) ||
      zonaN < 1 ||
      Number.isNaN(moto) ||
      Number.isNaN(carro) ||
      (moto == null && carro == null)
    ) {
      setError(t.faltaPrecio);
      return;
    }
    const ok = await enviar({
      sectores: [{ nombre: v.nombre.trim(), zona: zonaN, moto, carro, lat, lng }],
    });
    if (ok)
      b.setValores((x) => ({ ...x, nombre: '', lat: '', lng: '', zona: '', moto: '', carro: '' }));
  };

  const verImportar = async () => {
    setOcupado(true);
    setError('');
    setMensaje('');
    try {
      const r = await pedir<{ filas: FilaVista[]; errores: typeof errores }>(
        'POST',
        '/datos/admin/tabulador/sectores/vista',
        { zona, texto: v.texto },
      );
      setFilasImportar(r.filas);
      setErrores(r.errores);
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  };

  const guardarImportados = async () => {
    const cambian = (filasImportar ?? []).filter((f) => f.estado !== 'igual');
    const ok = await enviar({
      sectores: cambian.map((f) => ({
        nombre: f.nombre,
        zona: f.zona,
        moto: f.moto,
        carro: f.carro,
        ...(f.sinPunto ? {} : { lat: f.lat, lng: f.lng }),
      })),
      motivo: 'Tabulador importado en el panel',
    });
    if (ok) {
      setFilasImportar(null);
      setErrores([]);
      await b.limpiar();
    }
  };

  const aplicarCalibrada = async () => {
    if (!window.confirm(t.confirmarAplicar)) return;
    setOcupado(true);
    setError('');
    try {
      const r = await pedir<Vista>('POST', '/datos/admin/tabulador/calibrar', {
        zona,
        aplicar: true,
      });
      setVista((x) => ({ ...x, ...r, ciudades: x?.ciudades ?? [] }));
      setMensaje(t.aplicada);
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  };

  const aviso = vista?.avisoDiferenciaPb ?? 1500;
  const cambiosImportar = (filasImportar ?? []).filter((f) => f.estado !== 'igual').length;

  return (
    <section
      className="tarjeta-form"
      aria-labelledby="tarifas-ciudad-titulo"
      data-testid="tarifas-ciudad"
    >
      <h2 id="tarifas-ciudad-titulo">
        {t.titulo} <AyudaAqui guia="city-fare-table" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.intro}</p>
      <label>
        {t.ciudad}
        <select value={zona} onChange={(e) => setZona(e.target.value)} aria-label={t.ciudad}>
          {!zona ? <option value="">{t.elegir}</option> : null}
          {(vista?.ciudades ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre} · {c.pais}
              {c.conTabulador ? ` · ${t.conTabulador}` : ''}
            </option>
          ))}
        </select>
      </label>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {mensaje ? (
        <p className="exito-general" role="status">
          {mensaje}
        </p>
      ) : null}
      {vista?.zona ? (
        <>
          <label className="casilla-fila">
            <input
              type="checkbox"
              checked={vista.exacto === true}
              disabled={ocupado}
              onChange={(e) => void enviar({ exacto: e.target.checked })}
            />{' '}
            {t.exacto}
          </label>
          <p className="pista">{t.exactoAyuda}</p>
          {vista.nucleo ? (
            <p className="pista">{t.salida(vista.nucleo.nombre, vista.nucleo.radioKm)}</p>
          ) : null}
          {vista.sectores?.length ? (
            <div className="tabla-ancha">
              <table className="tabla" aria-label={t.titulo}>
                <thead>
                  <tr>
                    <th>{t.sector}</th>
                    <th>{t.zona}</th>
                    <th>{t.km}</th>
                    <th>{t.moto}</th>
                    <th>{t.carro}</th>
                    <th>{t.porKm}</th>
                    <th>{t.estado}</th>
                  </tr>
                </thead>
                <tbody>
                  {vista.sectores.map((s) => {
                    const e = ediciones[s.nombre];
                    const lejos = lejosDeLaTarifa(s.moto, aviso) || lejosDeLaTarifa(s.carro, aviso);
                    return (
                      <tr key={s.nombre} data-testid={`sector-${s.nombre}`}>
                        <th scope="row">
                          {s.nombre}
                          {s.rango ? <small className="pista"> · {s.rango}</small> : null}
                        </th>
                        <td>
                          <input
                            className="casilla-corta"
                            inputMode="numeric"
                            aria-label={`${t.zona} · ${s.nombre}`}
                            value={e?.zona ?? String(s.zona ?? '')}
                            onChange={(x) => editar(s, 'zona', x.target.value)}
                          />
                        </td>
                        <td>{s.todaLaCiudad ? '—' : `${s.km.toLocaleString(idioma)} km`}</td>
                        <td>
                          <input
                            className="casilla-corta"
                            inputMode="decimal"
                            aria-label={`${t.moto} · ${s.nombre}`}
                            value={e?.moto ?? (s.moto ? montoATexto(s.moto.precio, moneda) : '')}
                            onChange={(x) => editar(s, 'moto', x.target.value)}
                          />
                        </td>
                        <td>
                          <input
                            className="casilla-corta"
                            inputMode="decimal"
                            aria-label={`${t.carro} · ${s.nombre}`}
                            value={e?.carro ?? (s.carro ? montoATexto(s.carro.precio, moneda) : '')}
                            onChange={(x) => editar(s, 'carro', x.target.value)}
                          />
                        </td>
                        <td>
                          {dinero(s.moto?.calculado)} · {dinero(s.carro?.calculado)}
                        </td>
                        <td>
                          {s.revisar ? (
                            <span className="insignia-pendiente">{t.porRevisar}</span>
                          ) : s.todaLaCiudad ? (
                            <span className="insignia-aprobado">{t.todaCiudad}</span>
                          ) : lejos ? (
                            <span className="insignia-pendiente">{t.diferencia}</span>
                          ) : (
                            <span className="insignia-aprobado">{t.ok}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="pista">{t.sinSectores}</p>
          )}
          {vista.sectores?.length ? (
            <div className="fila-botones">
              <button
                type="button"
                className="boton"
                disabled={ocupado}
                onClick={() => void guardarTabla()}
              >
                {ocupado ? t.guardando : t.guardar}
              </button>
            </div>
          ) : null}

          <h3>{t.agregar}</h3>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <div className="flex-form">
            <CampoDireccion
              etiqueta={t.sector}
              placeholder={t.buscar}
              valor={v.nombre}
              pais={vista.ciudades.find((c) => c.id === zona)?.pais ?? null}
              cambiar={(x) => b.setValores((o) => ({ ...o, nombre: x, lat: '', lng: '' }))}
              alElegir={(d) =>
                b.setValores((o) => ({
                  ...o,
                  nombre: d.direccion.split(',')[0] || d.direccion,
                  lat: String(d.punto.lat),
                  lng: String(d.punto.lng),
                }))
              }
            />
            <label>
              {t.zona}
              <input
                inputMode="numeric"
                value={v.zona}
                onChange={(e) => b.cambiar('zona', e.target.value)}
              />
            </label>
            <label>
              {t.moto}
              <input
                inputMode="decimal"
                value={v.moto}
                onChange={(e) => b.cambiar('moto', e.target.value)}
              />
            </label>
            <label>
              {t.carro}
              <input
                inputMode="decimal"
                value={v.carro}
                onChange={(e) => b.cambiar('carro', e.target.value)}
              />
            </label>
            <div className="fila-botones">
              <button
                type="button"
                className="boton"
                disabled={ocupado}
                onClick={() => void agregar()}
              >
                {t.agregarBoton}
              </button>
            </div>
          </div>

          <h3>{t.importar}</h3>
          <p className="pista">{t.importarAyuda}</p>
          <label>
            {t.pegar}
            <textarea
              rows={6}
              value={v.texto}
              onChange={(e) => {
                b.cambiar('texto', e.target.value);
                setFilasImportar(null);
              }}
            />
          </label>
          <div className="fila-botones">
            <button
              type="button"
              className="boton secundario"
              disabled={ocupado || !v.texto.trim()}
              onClick={() => void verImportar()}
            >
              {ocupado ? t.leyendo : t.ver}
            </button>
          </div>
          {errores.length ? (
            <div role="alert">
              <p className="error-general">{t.lineasMalas}</p>
              <ul>
                {errores.map((x) => (
                  <li key={x.linea}>
                    {t.linea(x.linea)}: {x.motivo} <small className="pista">{x.texto}</small>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {filasImportar ? (
            filasImportar.length && cambiosImportar ? (
              <>
                <div className="tabla-ancha">
                  <table className="tabla" aria-label={t.importar}>
                    <thead>
                      <tr>
                        <th>{t.sector}</th>
                        <th>{t.estado}</th>
                        <th>{t.zona}</th>
                        <th>
                          {t.moto} · {t.antesAhora}
                        </th>
                        <th>
                          {t.carro} · {t.antesAhora}
                        </th>
                        <th>{t.punto}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filasImportar.map((f) => (
                        <tr key={f.nombre}>
                          <th scope="row">{f.nombre}</th>
                          <td>
                            <span
                              className={
                                f.estado === 'igual' ? 'insignia-aprobado' : 'insignia-pendiente'
                              }
                            >
                              {f.estado === 'nuevo'
                                ? t.nuevo
                                : f.estado === 'cambia'
                                  ? t.cambia
                                  : t.igual}
                            </span>
                          </td>
                          <td>{f.zona}</td>
                          <td>
                            {f.antes ? `${dinero(f.antes.moto)} → ` : ''}
                            {dinero(f.moto)}
                          </td>
                          <td>
                            {f.antes ? `${dinero(f.antes.carro)} → ` : ''}
                            {dinero(f.carro)}
                          </td>
                          <td>{f.sinPunto ? t.sinPuntoCorto : (f.direccion ?? t.puntoGuardado)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="fila-botones">
                  <button
                    type="button"
                    className="boton"
                    disabled={ocupado}
                    onClick={() => void guardarImportados()}
                  >
                    {t.guardarImportados(cambiosImportar)}
                  </button>
                </div>
              </>
            ) : (
              <p className="pista">{t.nadaQueImportar}</p>
            )
          ) : null}

          <h3>{t.calibrar}</h3>
          <p className="pista">{t.calibrarAyuda}</p>
          {(
            [
              ['moto', t.moto, vista.calibracion?.moto],
              ['carro', t.carro, vista.calibracion?.carro],
            ] as const
          ).map(([s, vehiculo, c]) => {
            if (!c) return null;
            const igual =
              c.antes.base === c.despues.base &&
              c.antes.porKm === c.despues.porKm &&
              c.antes.minimo === c.despues.minimo;
            return (
              <div className="tabla-ancha" key={s}>
                <table className="tabla" aria-label={`${t.calibrar} · ${vehiculo}`}>
                  <thead>
                    <tr>
                      <th>{vehiculo}</th>
                      <th>{t.base}</th>
                      <th>{t.precioKm}</th>
                      <th>{t.precioMinuto}</th>
                      <th>{t.minimo}</th>
                      <th>{t.errorMedio}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        [t.ahora, c.antes],
                        [t.calibrada, c.despues],
                      ] as const
                    ).map(([nombre, x]) => (
                      <tr key={nombre}>
                        <th scope="row">{nombre}</th>
                        <td>{dinero(x.base)}</td>
                        <td>{dinero(x.porKm)}</td>
                        <td>{dinero(x.porMinuto)}</td>
                        <td>{dinero(x.minimo)}</td>
                        <td>{dinero(x.errorMedio)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {igual ? <p className="pista">{t.yaCalibrada}</p> : null}
              </div>
            );
          })}
          {vista.calibracion?.moto || vista.calibracion?.carro ? (
            <div className="fila-botones">
              <button
                type="button"
                className="boton secundario"
                disabled={ocupado}
                onClick={() => void aplicarCalibrada()}
              >
                {t.aplicar}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma, montoATexto, textoAMonto } from '@tumbite/compartido';
import { api } from './api';
import { BotonCamara } from './camara';
import { CampoDireccion } from '../sitio/CampoDireccion';
import { PAGINAS_MAXIMAS, hojaAImagenes } from './hojaAImagenes';
import './listaPrecios.css';

/**
 * C-LISTA-PRECIOS (14 dic 2026, Richard por Gerencia: «que usted suba un PDF y que se cargue de forma
 * automática por dentro los precios… en tiempo real sin estar esperando que hay que compilar»).
 *
 * «Subir lista de precios»: se sube el PDF o la foto de la hoja, Divoox lee cada lugar con su precio de
 * día y de noche, la persona revisa la tabla (lo que cambia resaltado, lo dudoso en amarillo, cada fila se
 * corrige, lo nuevo se ubica en el mapa) y «Aplicar» lo deja en vivo al instante. Cada carga queda en el
 * historial con quién la hizo y se puede volver a la anterior. En el superadmin (cualquier ciudad) y en el
 * panel del Gerente de Zona (solo la suya).
 */
type Servicio = 'carro' | 'moto';
type Ciudad = { id: string; nombre: string; moneda?: string; pais?: string };
type RutaHoy = { id: string; lugar: string; dia: number; noche: number | null; parecido?: number };
type FilaLeida = {
  lugar: string;
  dia: number | null;
  noche: number | null;
  dudoso: boolean;
  ruta: RutaHoy | null;
};
type TarifaResumen = {
  base: number | null;
  porKm: number | null;
  porMinuto: number | null;
  minimo: number | null;
  nochePct: number | null;
};
type Leida = {
  zona: { id: string; nombre: string; moneda: string };
  servicio: Servicio;
  filas: FilaLeida[];
  tarifa: { hoy: (TarifaResumen & { id: string }) | null; leida: TarifaResumen | null };
};
type Fila = {
  clave: string;
  lugar: string;
  /** Cómo venía escrito en la hoja (se muestra si no es igual al lugar de la ciudad). */
  leido: string;
  dia: string;
  noche: string;
  dudoso: boolean;
  ruta: RutaHoy | null;
  punto: { lat: number; lng: number } | null;
  direccion: string;
};
type Carga = {
  id: string;
  servicio: Servicio;
  archivo: string | null;
  quien: string;
  creadaEn: string;
  estado: 'aplicada' | 'revertida';
  tarifa: boolean;
  cambios: { lugar: string; nueva: boolean }[];
};
type Grande = { lugar: string; hoy: number | null; nuevo: number };

const T = {
  es: {
    titulo: 'Subir lista de precios',
    detalle:
      'Sube el PDF o la foto de la hoja. Divoox lee cada lugar con su precio de día y de noche; tú revisas y al tocar «Aplicar» los precios quedan en vivo al instante.',
    ciudad: 'Ciudad',
    elegirCiudad: 'Elige la ciudad',
    servicio: 'Servicio',
    carro: 'Carro',
    moto: 'Moto',
    deQuien: 'Los precios de la hoja son',
    conductor: 'Lo que recibe el conductor',
    cliente: 'Lo que paga el cliente',
    subir: 'Subir PDF o fotos',
    leyendo: 'Leyendo la hoja…',
    preparando: 'Preparando las páginas…',
    paginas: `Hasta ${PAGINAS_MAXIMAS} páginas o fotos por vez.`,
    revisa: 'Revisa la tabla',
    revisaDetalle:
      'Lo que cambia va resaltado y lo dudoso en amarillo. Corrige lo que haga falta antes de aplicar.',
    lugar: 'Lugar',
    enLaHoja: 'En la hoja',
    hoy: 'Hoy',
    dia: 'Día',
    noche: 'Noche',
    estado: 'Estado',
    igual: 'Igual',
    cambia: 'Cambia',
    nuevo: 'Nuevo',
    dudoso: 'Revisar',
    quitar: 'Quitar',
    quitarFila: (l: string) => `Quitar ${l || 'esta fila'}`,
    ubicar: 'Ubica el lugar en el mapa',
    ubicado: 'Ubicado',
    agregar: 'Agregar fila',
    tarifa: 'Tarifa general de la ciudad',
    tarifaDetalle: 'La hoja trae la tarifa general. Marca la casilla para aplicarla también.',
    aplicarTarifa: 'Aplicar también la tarifa general',
    base: 'Base',
    porKm: 'Por km',
    porMinuto: 'Por minuto',
    minimo: 'Mínimo',
    nochePct: 'Noche (%)',
    aplicar: 'Aplicar',
    aplicando: 'Aplicando…',
    cancelar: 'Descartar',
    grandes: 'Estos precios cambian más de la mitad frente a hoy. Revísalos y confirma:',
    tarifaGrande: 'La tarifa general también cambia más de la mitad.',
    confirmar: 'Confirmar y aplicar',
    listo: (n: number) =>
      n === 1 ? 'Listo: 1 precio quedó en vivo.' : `Listo: ${n} precios quedaron en vivo.`,
    listoTarifa: ' La tarifa general también.',
    historial: 'Historial de listas',
    sinHistorial: 'Todavía no se ha subido ninguna lista en esta ciudad.',
    cambios: (n: number) => (n === 1 ? '1 precio' : `${n} precios`),
    conTarifa: ' y la tarifa',
    aplicada: 'En vivo',
    revertida: 'Deshecha',
    volver: 'Volver a la anterior',
    volviendo: 'Volviendo…',
    vuelta: 'Listo: los precios volvieron a como estaban.',
    faltaPrecio: (l: string) => `Escribe el precio de día de ${l || 'la fila'}.`,
    faltaLugar: 'Escribe el nombre de cada lugar.',
    faltaPunto: (l: string) => `Ubica ${l} en el mapa antes de aplicar.`,
    error: 'No pudimos completar eso. Intenta otra vez.',
    errorArchivo: 'No pudimos abrir ese archivo. Sube un PDF o una foto.',
    nadaLeido:
      'No encontramos precios en la hoja. Prueba con una foto más clara o escríbelos en la tabla.',
  },
  en: {
    titulo: 'Upload price list',
    detalle:
      'Upload the PDF or a photo of the sheet. Divoox reads each place with its day and night price; you review it and when you tap "Apply" the prices go live right away.',
    ciudad: 'City',
    elegirCiudad: 'Choose the city',
    servicio: 'Service',
    carro: 'Car',
    moto: 'Moto',
    deQuien: 'The prices on the sheet are',
    conductor: 'What the driver receives',
    cliente: 'What the rider pays',
    subir: 'Upload PDF or photos',
    leyendo: 'Reading the sheet…',
    preparando: 'Preparing the pages…',
    paginas: `Up to ${PAGINAS_MAXIMAS} pages or photos at a time.`,
    revisa: 'Review the table',
    revisaDetalle:
      'Changes are highlighted and anything unclear is in yellow. Fix what you need before applying.',
    lugar: 'Place',
    enLaHoja: 'On the sheet',
    hoy: 'Today',
    dia: 'Day',
    noche: 'Night',
    estado: 'Status',
    igual: 'Same',
    cambia: 'Changes',
    nuevo: 'New',
    dudoso: 'Check',
    quitar: 'Remove',
    quitarFila: (l: string) => `Remove ${l || 'this row'}`,
    ubicar: 'Find the place on the map',
    ubicado: 'Located',
    agregar: 'Add row',
    tarifa: 'City base rate',
    tarifaDetalle: 'The sheet includes the city base rate. Check the box to apply it too.',
    aplicarTarifa: 'Also apply the base rate',
    base: 'Base',
    porKm: 'Per km',
    porMinuto: 'Per minute',
    minimo: 'Minimum',
    nochePct: 'Night (%)',
    aplicar: 'Apply',
    aplicando: 'Applying…',
    cancelar: 'Discard',
    grandes: 'These prices change by more than half compared to today. Check them and confirm:',
    tarifaGrande: 'The base rate also changes by more than half.',
    confirmar: 'Confirm and apply',
    listo: (n: number) => (n === 1 ? 'Done: 1 price is live.' : `Done: ${n} prices are live.`),
    listoTarifa: ' The base rate too.',
    historial: 'Price list history',
    sinHistorial: 'No price list has been uploaded for this city yet.',
    cambios: (n: number) => (n === 1 ? '1 price' : `${n} prices`),
    conTarifa: ' and the base rate',
    aplicada: 'Live',
    revertida: 'Undone',
    volver: 'Go back to the previous one',
    volviendo: 'Going back…',
    vuelta: 'Done: the prices are back to how they were.',
    faltaPrecio: (l: string) => `Enter the day price for ${l || 'the row'}.`,
    faltaLugar: 'Enter the name of each place.',
    faltaPunto: (l: string) => `Find ${l} on the map before applying.`,
    error: "We couldn't complete that. Please try again.",
    errorArchivo: "We couldn't open that file. Upload a PDF or a photo.",
    nadaLeido:
      "We couldn't find prices on the sheet. Try a clearer photo or type them in the table.",
  },
};

const vacio = (): Fila => ({
  clave: crypto.randomUUID(),
  lugar: '',
  leido: '',
  dia: '',
  noche: '',
  dudoso: false,
  ruta: null,
  punto: null,
  direccion: '',
});

export function SubirListaPrecios({
  idioma,
  como,
  ciudad: ciudadFija,
}: {
  idioma: Idioma;
  /** «admin»: el superadmin elige la ciudad; «gerente»: el Gerente de Zona, solo la suya. */
  como: 'admin' | 'gerente';
  ciudad?: { id: string; nombre: string; moneda: string };
}) {
  const t = enIdioma(T, idioma);
  const raiz =
    como === 'admin' ? '/datos/admin/tabulador/lista' : '/datos/gerente-zona/tabulador/lista';
  const [ciudades, setCiudades] = useState<Ciudad[]>([]);
  const [zona, setZona] = useState(ciudadFija?.id ?? '');
  const [servicio, setServicio] = useState<Servicio>('carro');
  const [deQuien, setDeQuien] = useState<'conductor' | 'cliente'>('conductor');
  const [paso, setPaso] = useState<'' | 'preparando' | 'leyendo' | 'aplicando' | 'volviendo'>('');
  const [archivo, setArchivo] = useState('');
  const [leida, setLeida] = useState<Leida | null>(null);
  const [filas, setFilas] = useState<Fila[]>([]);
  const [tarifa, setTarifa] = useState<Record<keyof TarifaResumen, string> | null>(null);
  const [conTarifa, setConTarifa] = useState(false);
  const [grandes, setGrandes] = useState<{ lista: Grande[]; tarifa: boolean } | null>(null);
  const [historial, setHistorial] = useState<Carga[]>([]);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const entrada = useRef<HTMLInputElement>(null);
  const moneda =
    leida?.zona.moneda ??
    ciudadFija?.moneda ??
    ciudades.find((c) => c.id === zona)?.moneda ??
    'USD';
  const dinero = (n: number | null | undefined) => (n == null ? '—' : montoATexto(n, moneda));

  useEffect(() => {
    if (como !== 'admin') return;
    void api
      .pedir<{ ciudades: Ciudad[] }>('GET', '/datos/admin/tabulador/sectores')
      .then((d) => setCiudades(Array.isArray(d?.ciudades) ? d.ciudades : []))
      .catch(() => setCiudades([]));
  }, [como]);

  const cargarHistorial = useCallback(async () => {
    if (!zona) return setHistorial([]);
    try {
      const d = await api.pedir<{ cargas: Carga[] }>(
        'GET',
        `${raiz}/historial?zona=${encodeURIComponent(zona)}`,
      );
      setHistorial(Array.isArray(d?.cargas) ? d.cargas : []);
    } catch {
      setHistorial([]);
    }
  }, [raiz, zona]);
  useEffect(() => {
    if (!zona) return;
    let vivo = true;
    void api
      .pedir<{ cargas: Carga[] }>('GET', `${raiz}/historial?zona=${encodeURIComponent(zona)}`)
      .then((d) => {
        if (vivo) setHistorial(Array.isArray(d?.cargas) ? d.cargas : []);
      })
      .catch(() => {
        if (vivo) setHistorial([]);
      });
    return () => {
      vivo = false;
    };
  }, [raiz, zona]);

  function descartar() {
    setLeida(null);
    setFilas([]);
    setTarifa(null);
    setConTarifa(false);
    setGrandes(null);
    setArchivo('');
  }

  async function leer(archivos: File[]) {
    if (!archivos.length || !zona) return;
    setError('');
    setAviso('');
    descartar();
    setArchivo(
      archivos
        .map((a) => a.name)
        .join(', ')
        .slice(0, 160),
    );
    let paginas;
    try {
      setPaso('preparando');
      paginas = await hojaAImagenes(archivos);
    } catch {
      setPaso('');
      return setError(t.errorArchivo);
    }
    try {
      setPaso('leyendo');
      const d = await api.pedir<Leida>('POST', `${raiz}/leer`, {
        zona,
        servicio,
        paginas,
        precios: deQuien,
      });
      setLeida(d);
      setFilas(
        d.filas.map((f) => ({
          clave: crypto.randomUUID(),
          lugar: f.ruta?.lugar ?? f.lugar,
          leido: f.lugar,
          dia: f.dia == null ? '' : montoATexto(f.dia, d.zona.moneda),
          noche: f.noche == null ? '' : montoATexto(f.noche, d.zona.moneda),
          dudoso: f.dudoso,
          ruta: f.ruta,
          punto: null,
          direccion: f.ruta ? '' : f.lugar,
        })),
      );
      const l = d.tarifa.leida;
      if (l) {
        const txt = (n: number | null) => (n == null ? '' : montoATexto(n, d.zona.moneda));
        setTarifa({
          base: txt(l.base ?? d.tarifa.hoy?.base ?? null),
          porKm: txt(l.porKm ?? d.tarifa.hoy?.porKm ?? null),
          porMinuto: txt(l.porMinuto ?? d.tarifa.hoy?.porMinuto ?? null),
          minimo: txt(l.minimo ?? d.tarifa.hoy?.minimo ?? null),
          nochePct: String(l.nochePct ?? d.tarifa.hoy?.nochePct ?? 0),
        });
        setConTarifa(true);
      }
      if (!d.filas.length && !l) setError(t.nadaLeido);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : t.error);
    } finally {
      setPaso('');
    }
  }

  const cambiar = (clave: string, cambio: Partial<Fila>) =>
    setFilas((fs) => fs.map((f) => (f.clave === clave ? { ...f, ...cambio } : f)));

  function estadoDe(f: Fila): 'igual' | 'cambia' | 'nuevo' {
    if (!f.ruta) return 'nuevo';
    const dia = textoAMonto(f.dia, moneda);
    const noche = f.noche.trim() ? textoAMonto(f.noche, moneda) : null;
    return dia === f.ruta.dia && noche === f.ruta.noche ? 'igual' : 'cambia';
  }

  async function aplicar(confirmarGrandes = false) {
    if (!leida && !filas.length) return;
    setError('');
    setAviso('');
    const cuerpo = [];
    for (const f of filas) {
      if (f.lugar.trim().length < 2) return setError(t.faltaLugar);
      const dia = textoAMonto(f.dia, moneda);
      if (!Number.isFinite(dia) || dia <= 0) return setError(t.faltaPrecio(f.lugar));
      const noche = f.noche.trim() ? textoAMonto(f.noche, moneda) : null;
      if (!f.ruta && !f.punto) return setError(t.faltaPunto(f.lugar));
      if (estadoDe(f) === 'igual') continue;
      cuerpo.push({
        lugar: f.lugar.trim(),
        rutaId: f.ruta?.id ?? null,
        dia,
        noche: noche != null && Number.isFinite(noche) && noche > 0 ? noche : null,
        lat: f.punto?.lat ?? null,
        lng: f.punto?.lng ?? null,
      });
    }
    const tarifaCuerpo =
      conTarifa && tarifa
        ? {
            base: textoAMonto(tarifa.base, moneda),
            porKm: textoAMonto(tarifa.porKm, moneda),
            porMinuto: textoAMonto(tarifa.porMinuto, moneda),
            minimo: textoAMonto(tarifa.minimo, moneda),
            nochePct: Math.round(Number(tarifa.nochePct.replace(',', '.')) || 0),
          }
        : null;
    setPaso('aplicando');
    try {
      const d = await api.pedir<{ cambiados: number; nuevos: number; tarifa: boolean }>(
        'POST',
        `${raiz}/aplicar`,
        {
          zona,
          servicio,
          archivo: archivo || null,
          filas: cuerpo,
          tarifa: tarifaCuerpo,
          confirmarGrandes,
        },
      );
      descartar();
      setAviso(t.listo(d.cambiados + d.nuevos) + (d.tarifa ? t.listoTarifa : ''));
      void cargarHistorial();
    } catch (x) {
      if (x instanceof ErrorApi && x.estado === 409 && x.datos?.confirmar) {
        setGrandes({
          lista: (x.datos.grandes as Grande[]) ?? [],
          tarifa: Boolean(x.datos.tarifaGrande),
        });
      } else setError(x instanceof ErrorApi ? x.message : t.error);
    } finally {
      setPaso('');
    }
  }

  async function volver(id: string) {
    setError('');
    setAviso('');
    setPaso('volviendo');
    try {
      await api.pedir('POST', `${raiz}/${id}/volver`);
      setAviso(t.vuelta);
      void cargarHistorial();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : t.error);
    } finally {
      setPaso('');
    }
  }

  /** Los cinco números de la tarifa general, con lo de hoy al lado (sin índices sueltos). */
  const camposTarifa = (
    v: Record<keyof TarifaResumen, string>,
    hoy: TarifaResumen | null,
  ): { clave: keyof TarifaResumen; etiqueta: string; valor: string; hoy: string | null }[] => [
    { clave: 'base', etiqueta: t.base, valor: v.base, hoy: hoy ? dinero(hoy.base) : null },
    { clave: 'porKm', etiqueta: t.porKm, valor: v.porKm, hoy: hoy ? dinero(hoy.porKm) : null },
    {
      clave: 'porMinuto',
      etiqueta: t.porMinuto,
      valor: v.porMinuto,
      hoy: hoy ? dinero(hoy.porMinuto) : null,
    },
    { clave: 'minimo', etiqueta: t.minimo, valor: v.minimo, hoy: hoy ? dinero(hoy.minimo) : null },
    {
      clave: 'nochePct',
      etiqueta: t.nochePct,
      valor: v.nochePct,
      hoy: hoy ? `${hoy.nochePct ?? 0} %` : null,
    },
  ];

  const ocupado = paso !== '';
  const ultimaAplicada = historial.find((k) => k.estado === 'aplicada' && k.servicio === servicio);

  return (
    <section className="tarjeta-form lista-precios" data-testid="subir-lista-precios">
      <h2>{t.titulo}</h2>
      <p className="pd-detalle">{t.detalle}</p>
      <div className="lp-opciones">
        {como === 'admin' ? (
          <label className="campo">
            <span>{t.ciudad}</span>
            <select
              value={zona}
              onChange={(e) => {
                setZona(e.target.value);
                descartar();
              }}
              disabled={ocupado}
            >
              <option value="">{t.elegirCiudad}</option>
              {ciudades.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <fieldset className="lp-grupo">
          <legend>{t.servicio}</legend>
          {(['carro', 'moto'] as const).map((s) => (
            <label key={s} className="lp-opcion">
              <input
                type="radio"
                name="lp-servicio"
                checked={servicio === s}
                disabled={ocupado}
                onChange={() => {
                  setServicio(s);
                  descartar();
                }}
              />
              {s === 'carro' ? t.carro : t.moto}
            </label>
          ))}
        </fieldset>
        <fieldset className="lp-grupo">
          <legend>{t.deQuien}</legend>
          {(['conductor', 'cliente'] as const).map((q) => (
            <label key={q} className="lp-opcion">
              <input
                type="radio"
                name="lp-de-quien"
                checked={deQuien === q}
                disabled={ocupado}
                onChange={() => setDeQuien(q)}
              />
              {q === 'conductor' ? t.conductor : t.cliente}
            </label>
          ))}
        </fieldset>
      </div>
      <div className="lp-subir">
        <button
          type="button"
          className="boton"
          disabled={!zona || ocupado}
          onClick={() => entrada.current?.click()}
          data-testid="lp-subir"
        >
          {t.subir}
        </button>
        <BotonCamara
          idioma={idioma}
          alTomar={(a) => void leer([a])}
          alFallar={setError}
          deshabilitado={!zona || ocupado}
        />
        <span className="pd-detalle">{t.paginas}</span>
      </div>
      <input
        ref={entrada}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        multiple
        className="oculto"
        aria-label={t.subir}
        onChange={(e) => {
          const lista = Array.from(e.target.files ?? []);
          e.target.value = '';
          void leer(lista);
        }}
      />
      {paso === 'preparando' || paso === 'leyendo' ? (
        <p role="status" className="pd-detalle" data-testid="lp-leyendo">
          {paso === 'preparando' ? t.preparando : t.leyendo}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="error-general" data-testid="lp-error">
          {error}
        </p>
      ) : null}
      {aviso ? (
        <p role="status" className="exito-general" data-testid="lp-aviso">
          {aviso}
        </p>
      ) : null}

      {leida ? (
        <div className="lp-revision" data-testid="lp-revision">
          <h3>{t.revisa}</h3>
          <p className="pd-detalle">{t.revisaDetalle}</p>
          <div className="lp-tabla-marco">
            <table className="lp-tabla">
              <thead>
                <tr>
                  <th>{t.lugar}</th>
                  <th>
                    {t.hoy} ({t.dia} / {t.noche})
                  </th>
                  <th>{t.dia}</th>
                  <th>{t.noche}</th>
                  <th>{t.estado}</th>
                  <th aria-label={t.quitar} />
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => {
                  const e = estadoDe(f);
                  return (
                    <tr
                      key={f.clave}
                      className={`${f.dudoso ? 'lp-dudoso' : ''} ${e === 'cambia' ? 'lp-cambia' : ''} ${e === 'nuevo' ? 'lp-nuevo' : ''}`}
                      data-testid="lp-fila"
                    >
                      <td>
                        <input
                          className="lp-celda"
                          value={f.lugar}
                          aria-label={t.lugar}
                          onChange={(x) =>
                            cambiar(f.clave, { lugar: x.target.value, dudoso: false })
                          }
                        />
                        {f.ruta && f.leido && f.leido !== f.ruta.lugar ? (
                          <small className="lp-leido">
                            {t.enLaHoja}: {f.leido}
                          </small>
                        ) : null}
                        {!f.ruta ? (
                          f.punto ? (
                            <span className="lp-ubicado">{t.ubicado}</span>
                          ) : (
                            <CampoDireccion
                              valor={f.direccion}
                              cambiar={(v) => cambiar(f.clave, { direccion: v })}
                              alElegir={(d) =>
                                cambiar(f.clave, { punto: d.punto, direccion: d.direccion })
                              }
                              placeholder={t.ubicar}
                              etiqueta={t.ubicar}
                            />
                          )
                        ) : null}
                      </td>
                      <td className="lp-hoy">
                        {f.ruta ? `${dinero(f.ruta.dia)} / ${dinero(f.ruta.noche)}` : '—'}
                      </td>
                      <td>
                        <input
                          className="lp-celda lp-numero"
                          inputMode="decimal"
                          value={f.dia}
                          aria-label={`${t.dia} · ${f.lugar}`}
                          onChange={(x) => cambiar(f.clave, { dia: x.target.value, dudoso: false })}
                        />
                      </td>
                      <td>
                        <input
                          className="lp-celda lp-numero"
                          inputMode="decimal"
                          value={f.noche}
                          aria-label={`${t.noche} · ${f.lugar}`}
                          onChange={(x) =>
                            cambiar(f.clave, { noche: x.target.value, dudoso: false })
                          }
                        />
                      </td>
                      <td>
                        <span
                          className={`insignia ${f.dudoso ? 'insignia-pendiente' : e === 'igual' ? 'insignia-apagado' : 'insignia-aprobado'}`}
                        >
                          {f.dudoso
                            ? t.dudoso
                            : e === 'igual'
                              ? t.igual
                              : e === 'cambia'
                                ? t.cambia
                                : t.nuevo}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="boton secundario lp-quitar"
                          aria-label={t.quitarFila(f.lugar)}
                          onClick={() => setFilas((fs) => fs.filter((x) => x.clave !== f.clave))}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            className="boton secundario"
            onClick={() => setFilas((fs) => [...fs, vacio()])}
          >
            {t.agregar}
          </button>

          {tarifa ? (
            <div className="lp-tarifa" data-testid="lp-tarifa">
              <h3>{t.tarifa}</h3>
              <p className="pd-detalle">{t.tarifaDetalle}</p>
              <div className="lp-tarifa-campos">
                {camposTarifa(tarifa, leida.tarifa.hoy).map((campo) => (
                  <label key={campo.clave} className="campo">
                    <span>
                      {campo.etiqueta}
                      {campo.hoy != null ? (
                        <small className="lp-hoy">
                          {' '}
                          ({t.hoy}: {campo.hoy})
                        </small>
                      ) : null}
                    </span>
                    <input
                      inputMode="decimal"
                      value={campo.valor}
                      onChange={(x) => setTarifa({ ...tarifa, [campo.clave]: x.target.value })}
                    />
                  </label>
                ))}
              </div>
              <label className="lp-opcion">
                <input
                  type="checkbox"
                  checked={conTarifa}
                  onChange={(x) => setConTarifa(x.target.checked)}
                />
                {t.aplicarTarifa}
              </label>
            </div>
          ) : null}

          {grandes ? (
            <div className="lp-grandes" role="alert" data-testid="lp-grandes">
              <p>{t.grandes}</p>
              <ul>
                {grandes.lista.map((g) => (
                  <li key={g.lugar}>
                    {g.lugar}: {dinero(g.hoy)} → {dinero(g.nuevo)}
                  </li>
                ))}
              </ul>
              {grandes.tarifa ? <p>{t.tarifaGrande}</p> : null}
              <button
                type="button"
                className="boton"
                disabled={ocupado}
                onClick={() => void aplicar(true)}
                data-testid="lp-confirmar"
              >
                {paso === 'aplicando' ? t.aplicando : t.confirmar}
              </button>
            </div>
          ) : (
            <div className="lp-acciones">
              <button
                type="button"
                className="boton"
                disabled={ocupado}
                onClick={() => void aplicar(false)}
                data-testid="lp-aplicar"
              >
                {paso === 'aplicando' ? t.aplicando : t.aplicar}
              </button>
              <button type="button" className="boton secundario" onClick={descartar}>
                {t.cancelar}
              </button>
            </div>
          )}
        </div>
      ) : null}

      {zona ? (
        <div className="lp-historial" data-testid="lp-historial">
          <h3>{t.historial}</h3>
          {historial.length ? (
            <ul>
              {historial.map((k) => (
                <li key={k.id}>
                  <span>
                    {new Date(`${k.creadaEn.replace(' ', 'T')}Z`).toLocaleString(
                      idioma === 'en' ? 'en-US' : 'es',
                      { dateStyle: 'medium', timeStyle: 'short' },
                    )}
                    {' · '}
                    {k.servicio === 'carro' ? t.carro : t.moto} · {k.quien} ·{' '}
                    {t.cambios(k.cambios.length)}
                    {k.tarifa ? t.conTarifa : ''}
                    {k.archivo ? ` · ${k.archivo}` : ''}
                  </span>
                  <span
                    className={`insignia ${k.estado === 'aplicada' ? 'insignia-aprobado' : 'insignia-apagado'}`}
                  >
                    {k.estado === 'aplicada' ? t.aplicada : t.revertida}
                  </span>
                  {ultimaAplicada?.id === k.id ? (
                    <button
                      type="button"
                      className="boton secundario"
                      disabled={ocupado}
                      onClick={() => void volver(k.id)}
                      data-testid="lp-volver"
                    >
                      {paso === 'volviendo' ? t.volviendo : t.volver}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="pd-detalle">{t.sinHistorial}</p>
          )}
        </div>
      ) : null}
    </section>
  );
}

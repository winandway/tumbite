import { useCallback, useEffect, useState } from 'react';
import {
  type ClaveComision,
  COMISION_RESTAURANTE_ARRANQUE_PB,
  COMISION_RESTAURANTE_PB,
  type ComisionQueRige,
  ErrorApi,
  GRUPOS_COMISION,
  type Idioma,
  MAXIMO_COMISION_PB,
  MESES_COMISION_ARRANQUE,
  type PoliticaFinanciera,
  almacenNavegador,
  comisionQueRige,
  enIdioma,
  grupoComision,
  nombrePais,
  politicasQueReemplaza,
  porcentajeAPb,
  prioridadNueva,
  revisionDelMercado,
  useBorrador,
} from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';
import { Insignia } from './diseno/Insignia';
import { usePermisos } from './permisosPanel';
import './superComisiones.css';

/**
 * C-COMISIONES-POR-CIUDAD (11 dic 2026, Richard: «¿dónde se mueven los porcentajes?»): ciudad,
 * porcentaje, guardar. Muestra qué rige hoy y de dónde sale, permite volver al general y cambia el
 * general de cada país. Escribe las MISMAS reglas que cobran (`politicas_financieras`) por las rutas
 * de siempre: una regla nueva y el cierre de la anterior, cada una en la auditoría de dinero.
 */
type Politica = PoliticaFinanciera & { revisionLegalNota: string; valida: boolean };
type Zona = { id: string; nombre: string; pais: string; moneda: string; activa: boolean };

const pct = (pb: number) => String(pb / 100);

const T = {
  es: {
    titulo: 'Comisiones por ciudad',
    intro:
      'El porcentaje que gana Divoox. Elige la ciudad, escribe el porcentaje y guarda. Rige desde que guardas, para lo que se pida a partir de ese momento.',
    volver: '← Configuración',
    cargando: 'Cargando…',
    porCiudad: 'Por ciudad',
    ciudad: 'Ciudad',
    elige: 'Elige una ciudad',
    sinAbrir: 'todavía sin abrir',
    general: 'General de cada país',
    generalAyuda: 'Lo heredan todas las ciudades que no tienen un porcentaje propio, y las nuevas.',
    pais: 'País',
    nombres: {
      moto: 'Moto y envíos',
      carro: 'Carro y camiones',
      comercios: 'Comercios',
    },
    quienes: {
      moto: 'Lo paga el Motodriver: viajes y envíos de paquetes.',
      carro: 'Lo paga el Autodriver y el conductor de camión de carga.',
      comercios: 'Restaurantes, tiendas y todo comercio, sobre lo que vende.',
    },
    hoy: 'Hoy rige',
    propia: (c: string) => `Propio de ${c}`,
    delGeneral: (p: string) => `General de ${p}`,
    automatica: 'Automática',
    textoAutomatica: `${pct(COMISION_RESTAURANTE_ARRANQUE_PB)} % los primeros ${MESES_COMISION_ARRANQUE} meses y después ${pct(COMISION_RESTAURANTE_PB)} %`,
    ninguna: 'No se cobra',
    otraForma: 'Regla especial (no es un porcentaje)',
    elGeneralEs: (v: string) => `El general es: ${v}.`,
    nuevo: 'Porcentaje nuevo',
    guardar: 'Guardar',
    guardando: 'Guardando…',
    volverGeneral: 'Volver al general',
    volverAutomatica: 'Volver a la automática',
    guardado: 'Guardado. Rige desde ahora.',
    malPorcentaje: `Escribe un porcentaje mayor que 0 y de ${MAXIMO_COMISION_PB / 100} como máximo, por ejemplo 15 o 12.5.`,
    medias: 'La regla nueva se guardó, pero no se pudo cerrar la anterior. Toca Guardar otra vez.',
    sinMercado:
      'En este país no se cobra comisión del saldo, así que aquí no se cambia. Desde esta pantalla nunca se enciende un cobro en un país nuevo.',
    soloVer:
      'Puedes ver los porcentajes. Para cambiarlos necesitas el permiso de configurar dinero.',
    recuperado: 'Recuperamos lo que estabas escribiendo.',
    empezar: 'Empezar de nuevo',
    nombreRegla: (que: string, donde: string) => `Comisión ${que} · ${donde}`,
    motivo: 'Cambio desde «Comisiones por ciudad»',
  },
  en: {
    titulo: 'Commissions by city',
    intro:
      'The percentage Divoox earns. Choose the city, type the percentage and save. It applies from the moment you save, to whatever is requested from then on.',
    volver: '← Configuration',
    cargando: 'Loading…',
    porCiudad: 'By city',
    ciudad: 'City',
    elige: 'Choose a city',
    sinAbrir: 'not open yet',
    general: 'Country default',
    generalAyuda: 'Every city without its own percentage uses it, and so do new cities.',
    pais: 'Country',
    nombres: {
      moto: 'Moto and deliveries',
      carro: 'Car and trucks',
      comercios: 'Businesses',
    },
    quienes: {
      moto: 'Paid by the Motodriver: rides and package deliveries.',
      carro: 'Paid by the Autodriver and the cargo truck driver.',
      comercios: 'Restaurants, stores and every business, on what they sell.',
    },
    hoy: 'In force today',
    propia: (c: string) => `Set for ${c}`,
    delGeneral: (p: string) => `${p} default`,
    automatica: 'Automatic',
    textoAutomatica: `${pct(COMISION_RESTAURANTE_ARRANQUE_PB)}% for the first ${MESES_COMISION_ARRANQUE} months, then ${pct(COMISION_RESTAURANTE_PB)}%`,
    ninguna: 'Not charged',
    otraForma: 'Special rule (not a percentage)',
    elGeneralEs: (v: string) => `The default is: ${v}.`,
    nuevo: 'New percentage',
    guardar: 'Save',
    guardando: 'Saving…',
    volverGeneral: 'Back to default',
    volverAutomatica: 'Back to automatic',
    guardado: 'Saved. It applies from now on.',
    malPorcentaje: `Enter a percentage above 0 and no higher than ${MAXIMO_COMISION_PB / 100}, for example 15 or 12.5.`,
    medias: 'The new rule was saved, but the previous one could not be closed. Tap Save again.',
    sinMercado:
      'This country does not charge a balance commission, so it is not changed here. This screen never turns on charging in a new country.',
    soloVer: 'You can see the percentages. To change them you need the money settings permission.',
    recuperado: 'We restored what you were typing.',
    empezar: 'Start over',
    nombreRegla: (que: string, donde: string) => `${que} commission · ${donde}`,
    motivo: 'Changed from “Commissions by city”',
  },
};
type Textos = (typeof T)['es'];

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
const enPorciento = (pb: number, idioma: Idioma) =>
  idioma === 'en' ? `${pct(pb)}%` : `${pct(pb)} %`;

function valorQueRige(r: ComisionQueRige<Politica>, t: Textos, idioma: Idioma) {
  if (r.origen === 'automatica') return t.textoAutomatica;
  if (r.origen === 'ninguna' || r.pb === 0) return t.ninguna;
  return r.pb === null ? t.otraForma : enPorciento(r.pb, idioma);
}

export function SuperComisiones({ idioma, base }: { idioma: Idioma; base: string }) {
  const t = enIdioma(T, idioma);
  const puedeCambiar = usePermisos().puedeVer('dinero.configurar');
  const [datos, setDatos] = useState<{ politicas: Politica[]; ahora: string } | null>(null);
  const [zonas, setZonas] = useState<Zona[] | null>(null);
  const [error, setError] = useState('');
  const b = useBorrador({
    formulario: 'super-comisiones',
    inicial: {
      ciudad: '',
      pais: 'VE',
      moto: '',
      carro: '',
      comercios: '',
      generalMoto: '',
      generalCarro: '',
      generalComercios: '',
    },
    almacen: almacenNavegador,
    noBastan: ['ciudad', 'pais'],
  });
  const v = b.valores;

  const cargar = useCallback(
    () =>
      Promise.all([
        pedir<{ politicas: Politica[]; ahora: string }>('GET', '/datos/admin/finanzas/politicas'),
        pedir<{ zonas: Zona[] }>('GET', '/datos/admin/zonas'),
      ]).then(
        ([p, z]) => {
          setDatos({ ...p, politicas: p.politicas.filter((x) => x.valida) });
          setZonas(z.zonas);
          setError('');
        },
        (x: unknown) => setError(mensaje(x)),
      ),
    [],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const zona = (zonas ?? []).find((z) => z.id === v.ciudad) ?? null;
  const paises = [...new Set((zonas ?? []).map((z) => z.pais))].sort((x, y) =>
    nombrePais(x, idioma).localeCompare(nombrePais(y, idioma)),
  );
  const pais = paises.includes(v.pais) ? v.pais : (paises[0] ?? v.pais);
  /** La moneda del país: la de la mayoría de sus ciudades. */
  const monedas = (zonas ?? []).filter((z) => z.pais === pais).map((z) => z.moneda);
  const moneda =
    [...monedas].sort(
      (x, y) => monedas.filter((m) => m === y).length - monedas.filter((m) => m === x).length,
    )[0] ?? 'USD';

  const escrito = new Map<string, string>(Object.entries(v));
  const comunes = datos ? { datos, idioma, t, puedeCambiar, recargar: cargar } : null;

  return (
    <section className="super comisiones">
      <p>
        <Enlace a={`${base}/configuration`}>{t.volver}</Enlace>
      </p>
      <h1>
        {t.titulo} <AyudaAqui guia="city-commissions" idioma={idioma} />
      </h1>
      <p>{t.intro}</p>
      {!puedeCambiar ? <p className="ficha-nota">{t.soloVer}</p> : null}
      {b.recuperado ? (
        <p className="aviso-borrador">
          {t.recuperado}{' '}
          <button type="button" className="enlace" onClick={() => void b.empezarDeNuevo()}>
            {t.empezar}
          </button>
        </p>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {!comunes || !zonas ? (
        error ? null : (
          <p>{t.cargando}</p>
        )
      ) : (
        <>
          <section className="tarjeta-form" aria-labelledby="comisiones-ciudad-titulo">
            <h2 id="comisiones-ciudad-titulo">{t.porCiudad}</h2>
            <div className="campo">
              <label htmlFor="com-ciudad">{t.ciudad}</label>
              <select
                id="com-ciudad"
                value={zona ? zona.id : ''}
                onChange={(e) => {
                  b.cambiar('ciudad', e.target.value);
                  for (const g of GRUPOS_COMISION) b.cambiar(g.clave, '');
                }}
              >
                <option value="">{t.elige}</option>
                {paises.map((p) => (
                  <optgroup key={p} label={nombrePais(p, idioma)}>
                    {zonas
                      .filter((z) => z.pais === p)
                      .map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.nombre}
                          {z.activa ? '' : ` (${t.sinAbrir})`}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </div>
            {zona
              ? GRUPOS_COMISION.map((g) => (
                  <Fila
                    {...comunes}
                    key={`${zona.id}:${g.clave}`}
                    clave={g.clave}
                    pais={zona.pais}
                    moneda={zona.moneda}
                    zona={zona}
                    valor={escrito.get(g.clave) ?? ''}
                    escribir={(x) => b.cambiar(g.clave, x)}
                  />
                ))
              : null}
          </section>
          <section className="tarjeta-form" aria-labelledby="comisiones-general-titulo">
            <h2 id="comisiones-general-titulo">{t.general}</h2>
            <p className="ficha-nota">{t.generalAyuda}</p>
            <div className="campo">
              <label htmlFor="com-pais">{t.pais}</label>
              <select
                id="com-pais"
                value={pais}
                onChange={(e) => {
                  b.cambiar('pais', e.target.value);
                  for (const k of CASILLAS_GENERAL) b.cambiar(k.casilla, '');
                }}
              >
                {paises.map((p) => (
                  <option key={p} value={p}>
                    {nombrePais(p, idioma)}
                  </option>
                ))}
              </select>
            </div>
            {CASILLAS_GENERAL.map(({ clave, casilla }) => (
              <Fila
                {...comunes}
                key={`${pais}:${clave}`}
                clave={clave}
                pais={pais}
                moneda={moneda}
                zona={null}
                valor={escrito.get(casilla) ?? ''}
                escribir={(x) => b.cambiar(casilla, x)}
              />
            ))}
          </section>
        </>
      )}
    </section>
  );
}

const CASILLAS_GENERAL = [
  { clave: 'moto', casilla: 'generalMoto' },
  { clave: 'carro', casilla: 'generalCarro' },
  { clave: 'comercios', casilla: 'generalComercios' },
] as const;

function Fila({
  clave,
  pais,
  moneda,
  zona,
  valor,
  escribir,
  datos,
  idioma,
  t,
  puedeCambiar,
  recargar,
}: {
  clave: ClaveComision;
  pais: string;
  moneda: string;
  /** null = el general del país. */
  zona: Zona | null;
  valor: string;
  escribir: (x: string) => void;
  datos: { politicas: Politica[]; ahora: string };
  idioma: Idioma;
  t: Textos;
  puedeCambiar: boolean;
  recargar: () => Promise<void>;
}) {
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const nombres = new Map(Object.entries(t.nombres));
  const quienes = new Map(Object.entries(t.quienes));
  const nombre = nombres.get(clave) ?? clave;
  const donde = { clave, pais, ciudad: zona?.id ?? null, moneda, en: datos.ahora };
  const rige = comisionQueRige(datos.politicas, donde);
  const general = comisionQueRige(datos.politicas, { ...donde, ciudad: null });
  const nota = revisionDelMercado(datos.politicas, donde);
  const anteriores = politicasQueReemplaza(datos.politicas, donde);
  const lugar = zona?.nombre ?? nombrePais(pais, idioma);
  const origen =
    rige.origen === 'propia'
      ? t.propia(lugar)
      : rige.origen === 'general'
        ? t.delGeneral(nombrePais(pais, idioma))
        : rige.origen === 'automatica'
          ? t.automatica
          : null;
  const seDevuelve = zona
    ? rige.origen === 'propia'
    : clave === 'comercios' && rige.origen === 'general';
  const id = `com-${zona ? 'c' : 'g'}-${clave}`;

  async function aplicar(pb: number | null) {
    setAviso(null);
    setEnviando(true);
    let creada = false;
    try {
      if (pb !== null) {
        const g = grupoComision(clave);
        await pedir('POST', '/datos/admin/finanzas/politicas', {
          nombre: t.nombreRegla(nombre, lugar).slice(0, 120),
          servicio: g.servicio,
          tipoCuenta: g.tipoCuenta,
          pais,
          ciudad: zona?.id ?? null,
          modalidad: 'prepago',
          moneda,
          regla: { tipo: 'porcentaje', pb },
          prioridad: prioridadNueva(anteriores, donde),
          motivo: t.motivo,
          revisionLegalAprobada: true,
          revisionLegalNota: nota,
        });
        creada = true;
      }
      for (const p of anteriores)
        await pedir('POST', `/datos/admin/finanzas/politicas/${p.id}/cerrar`, { motivo: t.motivo });
      escribir('');
      setAviso({ ok: true, texto: t.guardado });
    } catch (x) {
      // Lo escrito se queda en la casilla para reintentar.
      setAviso({ ok: false, texto: creada ? `${t.medias} ${mensaje(x)}` : mensaje(x) });
    } finally {
      await recargar();
      setEnviando(false);
    }
  }

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    const pb = porcentajeAPb(valor);
    if (pb === null) return setAviso({ ok: false, texto: t.malPorcentaje });
    void aplicar(pb);
  }

  return (
    <div className="comisiones-fila" data-testid={id}>
      <h3>{nombre}</h3>
      <p className="ficha-nota">{quienes.get(clave)}</p>
      <p className="comisiones-hoy">
        <span>{t.hoy}:</span> <strong>{valorQueRige(rige, t, idioma)}</strong>
        {origen ? (
          <Insignia tono={rige.origen === 'propia' ? 'hecho' : 'apagado'}>{origen}</Insignia>
        ) : null}
      </p>
      {zona && rige.origen === 'propia' ? (
        <p className="ficha-nota">{t.elGeneralEs(valorQueRige(general, t, idioma))}</p>
      ) : null}
      {nota === null ? (
        <p className="ficha-nota">{t.sinMercado}</p>
      ) : puedeCambiar ? (
        <form className="comisiones-form" noValidate onSubmit={guardar}>
          <div className="campo">
            <label htmlFor={id}>
              {t.nuevo} · {nombre}
            </label>
            <div className="comisiones-casilla">
              <input
                id={id}
                inputMode="decimal"
                autoComplete="off"
                maxLength={6}
                value={valor}
                onChange={(e) => escribir(e.target.value.replace(/[^\d.,%]/g, ''))}
              />
              <span aria-hidden="true">%</span>
            </div>
          </div>
          <button type="submit" className="boton" disabled={enviando || !valor}>
            {enviando ? t.guardando : t.guardar}
          </button>
          {seDevuelve ? (
            <button
              type="button"
              className="boton secundario"
              disabled={enviando}
              onClick={() => void aplicar(null)}
            >
              {zona ? t.volverGeneral : t.volverAutomatica}
            </button>
          ) : null}
        </form>
      ) : null}
      {aviso ? (
        <p
          className={aviso.ok ? 'comisiones-ok' : 'error-general'}
          role={aviso.ok ? 'status' : 'alert'}
        >
          {aviso.texto}
        </p>
      ) : null}
    </div>
  );
}

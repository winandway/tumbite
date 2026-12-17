import { useCallback, useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { Pastilla } from './armazon/Piezas';
import { usePermisos } from './permisosPanel';
import './medidorBases.css';

/**
 * C-MEDIDOR-BASES (F0-4, 16 dic 2026) — todos los países. «Capacidad de las bases» en el Resumen:
 * cuánto pesa cada base ahora (conductores en línea, viajes y pedidos por hora, cuentas y tamaño),
 * contra su tope, con lo más alto de las últimas 24 horas. Y «Topes del medidor» en Configuración:
 * desde qué cifra se avisa al equipo (al 70 % de cada tope). Mirar no escribe.
 */

type Medida = 'conductores' | 'viajesHora' | 'cuentas' | 'tamanoGb';
type Topes = Record<Medida, number | null>;
type Base = {
  base: string;
  responde: boolean;
  conductores: number;
  conectados: number;
  viajesHora: number;
  cuentas: number | null;
  tamanoMb: number;
  rechazos: number;
  picos24h: {
    conductores: number;
    viajesHora: number;
    cuentas: number;
    tamanoMb: number;
    rechazos: number;
  };
};
type Medicion = {
  medidoEn: string;
  avisoDesde: number;
  topes: Topes;
  estado: 'ok' | 'error' | 'pendiente';
  bases: Base[];
};

const T = {
  es: {
    titulo: 'Capacidad de las bases',
    ayuda:
      'Cuánto pesa cada base ahora mismo frente a su tope. Al 70 % de un tope se avisa al equipo por correo y por SMS; el aviso se calma cuando todo baja del 60 %.',
    estadoOk: 'Todo por debajo del 70 % de sus topes',
    estadoError: 'Una base pasó del 70 % de un tope: el equipo ya recibió el aviso',
    estadoPendiente: 'Esperando la primera medición del reloj',
    conductores: 'Conductores en línea',
    viajesHora: 'Viajes y pedidos por hora',
    cuentas: 'Cuentas',
    tamanoGb: 'Tamaño',
    de: (tope: string) => `de ${tope}`,
    sinTope: 'Sin tope: se cuenta y no avisa',
    bien: 'Bien',
    cerca: 'Cerca del tope',
    sobre: 'Sobre el tope',
    pico: (x: string) => `Lo más alto en 24 horas: ${x}`,
    conectados: (n: string) => `Con el interruptor encendido en las últimas 2 horas: ${n}`,
    rechazos: (n: string) => `Rechazos por base ocupada en el último minuto: ${n}`,
    sinRespuesta: 'Esta base no respondió a la medición. Mira la salud del sitio.',
    sinContar: 'Se cuentan una vez por hora',
    medido: (h: string) => `Medido a las ${h}. Se mide otra vez cada minuto mientras miras.`,
    cambiarTopes: 'Cambiar los topes',
    medirOtraVez: 'Medir otra vez',
    falla: 'No se pudo medir ahora. Se intenta otra vez en un minuto.',
    cargando: 'Midiendo las bases…',
  },
  en: {
    titulo: 'Database capacity',
    ayuda:
      'How much each database carries right now against its limit. At 70 % of a limit the team gets an email and a text; the alert clears when everything drops below 60 %.',
    estadoOk: 'Everything is below 70 % of its limits',
    estadoError: 'A database passed 70 % of a limit: the team was already alerted',
    estadoPendiente: 'Waiting for the clock’s first reading',
    conductores: 'Drivers online',
    viajesHora: 'Rides and orders per hour',
    cuentas: 'Accounts',
    tamanoGb: 'Size',
    de: (tope: string) => `of ${tope}`,
    sinTope: 'No limit: counted, no alert',
    bien: 'Fine',
    cerca: 'Near the limit',
    sobre: 'Over the limit',
    pico: (x: string) => `Highest in 24 hours: ${x}`,
    conectados: (n: string) => `Switch on in the last 2 hours: ${n}`,
    rechazos: (n: string) => `Busy-database rejections in the last minute: ${n}`,
    sinRespuesta: 'This database did not answer the reading. Check the site health.',
    sinContar: 'Counted once an hour',
    medido: (h: string) => `Measured at ${h}. It is measured again every minute while you watch.`,
    cambiarTopes: 'Change the limits',
    medirOtraVez: 'Measure again',
    falla: 'Could not measure right now. It tries again in a minute.',
    cargando: 'Measuring the databases…',
  },
};

const NOMBRE_BASE: Record<string, Record<Idioma, string>> = {
  central: { es: 'Base central', en: 'Central database' },
  US: { es: 'Estados Unidos', en: 'United States' },
  'VE-MER': { es: 'Mérida', en: 'Mérida' },
  'VE-BOL': { es: 'Bolívar', en: 'Bolívar' },
  'VE-ARA': { es: 'Aragua', en: 'Aragua' },
  'VE-CAR': { es: 'Carabobo', en: 'Carabobo' },
};
function nombreBase(base: string, idioma: Idioma) {
  const nombre = new Map(Object.entries(NOMBRE_BASE)).get(base);
  if (!nombre) return base;
  return idioma === 'en' ? nombre.en : nombre.es;
}

const numero = (n: number, idioma: Idioma) =>
  n.toLocaleString(idioma === 'en' ? 'en-US' : 'es', { maximumFractionDigits: 1 });
/** El tamaño: en MB hasta 1 GB, en GB con un decimal desde ahí. */
const tamano = (mb: number, idioma: Idioma) =>
  mb < 1024
    ? `${numero(mb, idioma)} MB`
    : `${numero(Math.round((mb / 1024) * 10) / 10, idioma)} GB`;

/** Una cifra contra su tope: valor, barra, porcentaje y estado con palabras (nunca solo color). */
function Cifra({
  titulo,
  valor,
  texto,
  tope,
  topeTexto,
  pico,
  avisoDesde,
  idioma,
  prueba,
}: {
  titulo: string;
  valor: number | null;
  texto: string;
  tope: number | null;
  topeTexto: string;
  pico: string;
  avisoDesde: number;
  idioma: Idioma;
  prueba: string;
}) {
  const t = enIdioma(T, idioma);
  const parte = tope && valor !== null ? valor / tope : null;
  const tono =
    parte === null ? 'neutro' : parte >= 1 ? 'problema' : parte >= avisoDesde ? 'espera' : 'exito';
  const estado =
    parte === null ? null : parte >= 1 ? t.sobre : parte >= avisoDesde ? t.cerca : t.bien;
  const pct = parte === null ? 0 : Math.min(100, Math.round(parte * 100));
  return (
    <div className="medidor-cifra" data-testid={prueba}>
      <p className="medidor-cifra-titulo">{titulo}</p>
      <p className="medidor-cifra-valor">
        <strong>{texto}</strong>{' '}
        {tope !== null ? <span className="suave">{t.de(topeTexto)}</span> : null}
      </p>
      {parte !== null ? (
        <>
          <div
            className={`medidor-barra medidor-barra-${tono}`}
            role="meter"
            aria-label={`${titulo}: ${texto} ${t.de(topeTexto)} (${Math.round(parte * 100)} %)`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(parte * 100)}
          >
            <span style={{ width: `${pct}%` }} />
          </div>
          <p className="medidor-cifra-estado">
            <Pastilla tono={tono}>{estado}</Pastilla> {Math.round(parte * 100)} %
          </p>
        </>
      ) : (
        <p className="pista">{valor === null ? t.sinContar : t.sinTope}</p>
      )}
      <p className="pista">{t.pico(pico)}</p>
    </div>
  );
}

export function CapacidadBases({ idioma, base }: { idioma: Idioma; base: string }) {
  const t = enIdioma(T, idioma);
  const [m, setM] = useState<Medicion | null>(null);
  const [error, setError] = useState('');
  const [midiendo, setMidiendo] = useState(false);
  // Mide y deja el resultado al llegar la respuesta. «Midiendo» lo enciende solo el botón: el efecto
  // no cambia nada al arrancar, solo cuando contesta el servidor.
  const medir = useCallback(
    () =>
      pedir<Medicion>('GET', '/datos/admin/medidor')
        .then((x) => {
          // Una respuesta sin bases o sin topes no se dibuja a medias: se dice que no se pudo medir.
          if (!Array.isArray(x?.bases) || !x.topes) throw new Error(t.falla);
          setM(x);
          setError('');
        })
        .catch((e: unknown) => setError(e instanceof ErrorApi && e.message ? e.message : t.falla))
        .finally(() => setMidiendo(false)),
    [t.falla],
  );
  useEffect(() => {
    void medir();
    const reloj = setInterval(() => void medir(), 60_000);
    return () => clearInterval(reloj);
  }, [medir]);

  const hora = m
    ? new Date(m.medidoEn).toLocaleTimeString(idioma === 'en' ? 'en-US' : 'es', {
        hour: 'numeric',
        minute: '2-digit',
      })
    : '';
  return (
    <section
      className="tarjeta-form medidor-bases"
      aria-labelledby="medidor-titulo"
      data-testid="medidor-bases"
    >
      <h2 id="medidor-titulo">
        {t.titulo}
        <AyudaAqui guia="capacity-meter" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {m ? (
        <p data-testid="medidor-estado">
          <Pastilla
            tono={m.estado === 'ok' ? 'exito' : m.estado === 'error' ? 'problema' : 'neutro'}
          >
            {m.estado === 'ok'
              ? t.estadoOk
              : m.estado === 'error'
                ? t.estadoError
                : t.estadoPendiente}
          </Pastilla>
        </p>
      ) : !error ? (
        <p className="suave">{t.cargando}</p>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {m?.bases.map((b) => (
        <article key={b.base} className="medidor-base" data-testid={`medidor-base-${b.base}`}>
          <h3>{nombreBase(b.base, idioma)}</h3>
          {!b.responde ? (
            <p className="error-general" role="alert">
              {t.sinRespuesta}
            </p>
          ) : (
            <>
              <div className="medidor-cifras">
                <Cifra
                  titulo={t.conductores}
                  valor={b.conductores}
                  texto={numero(b.conductores, idioma)}
                  tope={m.topes.conductores}
                  topeTexto={numero(m.topes.conductores ?? 0, idioma)}
                  pico={numero(b.picos24h.conductores, idioma)}
                  avisoDesde={m.avisoDesde}
                  idioma={idioma}
                  prueba={`medidor-${b.base}-conductores`}
                />
                <Cifra
                  titulo={t.viajesHora}
                  valor={b.viajesHora}
                  texto={numero(b.viajesHora, idioma)}
                  tope={m.topes.viajesHora}
                  topeTexto={numero(m.topes.viajesHora ?? 0, idioma)}
                  pico={numero(b.picos24h.viajesHora, idioma)}
                  avisoDesde={m.avisoDesde}
                  idioma={idioma}
                  prueba={`medidor-${b.base}-viajes`}
                />
                <Cifra
                  titulo={t.cuentas}
                  valor={b.cuentas}
                  texto={b.cuentas === null ? '—' : numero(b.cuentas, idioma)}
                  tope={m.topes.cuentas}
                  topeTexto={numero(m.topes.cuentas ?? 0, idioma)}
                  pico={numero(b.picos24h.cuentas, idioma)}
                  avisoDesde={m.avisoDesde}
                  idioma={idioma}
                  prueba={`medidor-${b.base}-cuentas`}
                />
                <Cifra
                  titulo={t.tamanoGb}
                  valor={b.tamanoMb / 1024}
                  texto={tamano(b.tamanoMb, idioma)}
                  tope={m.topes.tamanoGb}
                  topeTexto={`${numero(m.topes.tamanoGb ?? 0, idioma)} GB`}
                  pico={tamano(b.picos24h.tamanoMb, idioma)}
                  avisoDesde={m.avisoDesde}
                  idioma={idioma}
                  prueba={`medidor-${b.base}-tamano`}
                />
              </div>
              <p className="pista">
                {t.conectados(numero(b.conectados, idioma))} ·{' '}
                {t.rechazos(numero(b.rechazos, idioma))}
              </p>
            </>
          )}
        </article>
      ))}
      {m ? <p className="suave">{t.medido(hora)}</p> : null}
      <div className="fila-botones">
        <button
          type="button"
          className="boton secundario"
          disabled={midiendo}
          onClick={() => {
            setMidiendo(true);
            void medir();
          }}
        >
          {t.medirOtraVez}
        </button>
        <Enlace a={`${base}/configuration#topes-medidor`} className="boton secundario">
          {t.cambiarTopes}
        </Enlace>
      </div>
    </section>
  );
}

// ─────────────────────────────── Topes del medidor (Configuración)

const TT = {
  es: {
    titulo: 'Topes del medidor',
    ayuda:
      'Desde qué cifra se avisa al equipo, para cada base. El aviso sale al 70 % de un tope y se calma cuando todo baja del 60 %. Un tope vacío cuenta la cifra sin avisar. Vale desde la siguiente medición, en un minuto.',
    conductores: 'Conductores en línea a la vez',
    viajesHora: 'Viajes y pedidos por hora',
    cuentas: 'Cuentas por base',
    tamanoGb: 'Tamaño de la base (GB, hasta 10)',
    vacio: 'Sin tope',
    guardar: 'Guardar topes',
    guardando: 'Guardando…',
    guardado: 'Guardado. El medidor usa estos topes desde la siguiente medición.',
    numero: (campo: string) => `«${campo}» tiene que ser un número mayor que cero, o quedar vacío.`,
    entero: (campo: string) => `«${campo}» va sin decimales.`,
    tamanoFuera: 'El tamaño va de 0,1 a 10 GB.',
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    cambio: (f: string) => `Último cambio: ${f}`,
    recuperado: 'Recuperamos lo que estabas escribiendo.',
    deNuevo: 'Empezar de nuevo',
    falla: 'No se pudo guardar. Lo escrito sigue aquí: inténtalo otra vez.',
  },
  en: {
    titulo: 'Meter limits',
    ayuda:
      'The figure at which the team gets alerted, for each database. The alert goes out at 70 % of a limit and clears when everything drops below 60 %. An empty limit counts the figure without alerting. It applies from the next reading, within a minute.',
    conductores: 'Drivers online at once',
    viajesHora: 'Rides and orders per hour',
    cuentas: 'Accounts per database',
    tamanoGb: 'Database size (GB, up to 10)',
    vacio: 'No limit',
    guardar: 'Save limits',
    guardando: 'Saving…',
    guardado: 'Saved. The meter uses these limits from the next reading.',
    numero: (campo: string) => `“${campo}” must be a number greater than zero, or left empty.`,
    entero: (campo: string) => `“${campo}” takes no decimals.`,
    tamanoFuera: 'Size goes from 0.1 to 10 GB.',
    sinPermiso: 'Only people with settings permission can change it.',
    cambio: (f: string) => `Last change: ${f}`,
    recuperado: 'We recovered what you were typing.',
    deNuevo: 'Start over',
    falla: 'Could not save. What you typed is still here: try again.',
  },
};

type FormularioTopes = Record<Medida, string>;
const VACIO: FormularioTopes = { conductores: '', viajesHora: '', cuentas: '', tamanoGb: '' };
const formularioDe = (topes: Topes): FormularioTopes => ({
  conductores: topes.conductores === null ? '' : String(topes.conductores),
  viajesHora: topes.viajesHora === null ? '' : String(topes.viajesHora),
  cuentas: topes.cuentas === null ? '' : String(topes.cuentas),
  tamanoGb: topes.tamanoGb === null ? '' : String(topes.tamanoGb),
});

/** «2026-12-16 11:20:43» (UTC, como lo guarda la base) → fecha y hora local legible. */
function cuando(valor: string, idioma: Idioma) {
  const d = new Date(`${valor.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime())
    ? valor
    : d.toLocaleString(idioma === 'en' ? 'en-US' : 'es', {
        day: 'numeric',
        month: 'long',
        hour: 'numeric',
        minute: '2-digit',
      });
}

export function TopesMedidor({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(TT, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [actualizadoEn, setActualizadoEn] = useState<string | null>(null);
  const [cargado, setCargado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const b = useBorrador<FormularioTopes>({
    formulario: 'super-topes-medidor',
    inicial: VACIO,
    almacen: almacenNavegador,
  });
  const v = b.valores;
  useEffect(() => {
    pedir<{ topes: Topes; actualizadoEn: string | null }>('GET', '/datos/admin/medidor/topes')
      .then((r) => {
        // Si había algo a medio escribir, eso manda (useBorrador lo deja encima).
        b.cargarBase(formularioDe(r.topes));
        setActualizadoEn(r.actualizadoEn);
        setCargado(true);
      })
      .catch((e: unknown) =>
        setAviso({ ok: false, texto: e instanceof ErrorApi && e.message ? e.message : t.falla }),
      );
    // b.cargarBase es estable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Las cuatro casillas: qué tope guardan, su nombre y lo escrito. */
  const campos: [Medida, string, string][] = [
    ['conductores', t.conductores, v.conductores],
    ['viajesHora', t.viajesHora, v.viajesHora],
    ['cuentas', t.cuentas, v.cuentas],
    ['tamanoGb', t.tamanoGb, v.tamanoGb],
  ];

  /** Una casilla como tope: vacía = sin tope; el tamaño con un decimal, lo demás sin decimales. */
  function leerUno(
    medida: Medida,
    nombre: string,
    escrito: string,
  ): { valor: number | null } | { error: string } {
    const crudo = escrito.trim().replace(',', '.');
    if (!crudo) return { valor: null };
    const n = Number(crudo);
    if (!Number.isFinite(n) || n <= 0) return { error: t.numero(nombre) };
    if (medida === 'tamanoGb')
      return n < 0.1 || n > 10 ? { error: t.tamanoFuera } : { valor: Math.round(n * 10) / 10 };
    return Number.isInteger(n) ? { valor: n } : { error: t.entero(nombre) };
  }

  /** Lo escrito como topes; el primer error, si hay. */
  function leer(): { topes: Topes } | { error: string } {
    const c = leerUno('conductores', t.conductores, v.conductores);
    if ('error' in c) return c;
    const vh = leerUno('viajesHora', t.viajesHora, v.viajesHora);
    if ('error' in vh) return vh;
    const cu = leerUno('cuentas', t.cuentas, v.cuentas);
    if ('error' in cu) return cu;
    const ta = leerUno('tamanoGb', t.tamanoGb, v.tamanoGb);
    if ('error' in ta) return ta;
    return {
      topes: { conductores: c.valor, viajesHora: vh.valor, cuentas: cu.valor, tamanoGb: ta.valor },
    };
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    const r = leer();
    if ('error' in r) {
      setAviso({ ok: false, texto: r.error });
      return;
    }
    setEnviando(true);
    try {
      const x = await pedir<{ topes: Topes; actualizadoEn: string | null }>(
        'PUT',
        '/datos/admin/medidor/topes',
        r.topes,
      );
      // Guardado: el borrador se va y el formulario queda con lo que ya rige.
      b.cargar(formularioDe(x.topes));
      setActualizadoEn(x.actualizadoEn);
      setAviso({ ok: true, texto: t.guardado });
    } catch (x) {
      setAviso({ ok: false, texto: x instanceof ErrorApi && x.message ? x.message : t.falla });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section
      id="topes-medidor"
      className="tarjeta-form"
      aria-labelledby="topes-medidor-titulo"
      data-testid="topes-medidor"
    >
      <h2 id="topes-medidor-titulo">
        {t.titulo}
        <AyudaAqui guia="capacity-meter" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      <form className="medidor-topes" noValidate onSubmit={(e) => void guardar(e)}>
        {b.recuperado ? (
          <p className="aviso-borrador">
            {t.recuperado}{' '}
            <button type="button" className="enlace" onClick={() => void b.empezarDeNuevo()}>
              {t.deNuevo}
            </button>
          </p>
        ) : null}
        {campos.map(([k, nombre, escrito]) => (
          <div className="campo" key={k}>
            <label htmlFor={`tope-${k}`}>{nombre}</label>
            <input
              id={`tope-${k}`}
              type="text"
              inputMode={k === 'tamanoGb' ? 'decimal' : 'numeric'}
              value={escrito}
              placeholder={t.vacio}
              disabled={!puede || !cargado || enviando}
              onChange={(e) => b.cambiar(k, e.target.value)}
              data-testid={`tope-${k}`}
            />
          </div>
        ))}
        <div className="fila-botones">
          <button
            type="submit"
            className="boton"
            disabled={!puede || !cargado || enviando}
            title={puede ? undefined : t.sinPermiso}
            data-testid="topes-guardar"
          >
            {enviando ? t.guardando : t.guardar}
          </button>
        </div>
        {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
        {actualizadoEn ? <p className="suave">{t.cambio(cuando(actualizadoEn, idioma))}</p> : null}
      </form>
      {aviso ? (
        <p
          className={aviso.ok ? 'texto-exito' : 'error-general'}
          role={aviso.ok ? 'status' : 'alert'}
        >
          {aviso.texto}
        </p>
      ) : null}
    </section>
  );
}

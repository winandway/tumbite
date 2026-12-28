import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { usePermisos } from './permisosPanel';

/**
 * C-DESPERTAR-NO-APAGA (28 dic 2026) — todos los países · Driver Android. «Aviso que revive la
 * ubicación» en Configuración: apagado, solo en unas ciudades o en todas. Lo que se ve es siempre lo que
 * dijo el servidor: si no se pudo leer (o contesta algo que no se entiende), la tarjeta lo dice y no deja
 * encender nada. «Apagar» es un toque y está siempre a la vista, también sin lectura: apagar de más no
 * hace daño, y puede hacer falta justo cuando algo falla.
 */
type Ajuste = { modo: 'apagado' } | { modo: 'zonas'; zonas: string[] } | { modo: 'todos' };
type Modo = Ajuste['modo'];
type Zona = { id: string; nombre: string };

const RUTA = '/datos/admin/despertar-rastreo';

const T = {
  es: {
    titulo: 'Aviso que revive la ubicación de Driver',
    ayuda:
      'Cuando un conductor en línea lleva cinco minutos sin mandar su ubicación, su teléfono recibe un aviso silencioso para que Driver la vuelva a enviar. Solo sirve en Android con Driver 0.1.200 o más nueva.',
    cargando: 'Leyendo cómo está…',
    sinLeer:
      'No se pudo leer cómo está ahora: puede estar encendido o apagado. Hasta leerlo no se puede encender ni cambiar; apagar sí.',
    reintentar: 'Leer otra vez',
    modos: {
      apagado: 'Apagado',
      zonas: 'Solo estas ciudades',
      todos: 'Todas las ciudades',
    } satisfies Record<Modo, string>,
    ahora: 'Ahora:',
    estado: {
      apagado: 'Apagado.',
      zonas: (n: string) => `Encendido solo en: ${n}.`,
      todos: 'Encendido en todas las ciudades.',
    },
    elige: 'Marca las ciudades donde se enciende:',
    sinCiudades: 'No se pudo leer la lista de ciudades.',
    falta: 'Marca al menos una ciudad.',
    apagar: 'Apagar',
    guardar: 'Guardar',
    guardando: 'Guardando…',
    guardado: 'Guardado. Vale desde la siguiente vuelta, en un minuto.',
    apagadoYa: 'Apagado. Vale desde la siguiente vuelta, en un minuto.',
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    falla: 'No se pudo cambiar. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Alert that restores Driver’s location',
    ayuda:
      'When an online driver has gone five minutes without sending their location, their phone gets a silent alert so Driver starts sending it again. It only works on Android with Driver 0.1.200 or newer.',
    cargando: 'Reading the current setting…',
    sinLeer:
      'Could not read the current setting: it may be on or off. Until it is read it can’t be turned on or changed; it can be turned off.',
    reintentar: 'Read again',
    modos: {
      apagado: 'Off',
      zonas: 'Only these cities',
      todos: 'Every city',
    } satisfies Record<Modo, string>,
    ahora: 'Now:',
    estado: {
      apagado: 'Off.',
      zonas: (n: string) => `On only in: ${n}.`,
      todos: 'On in every city.',
    },
    elige: 'Check the cities where it is on:',
    sinCiudades: 'Could not read the list of cities.',
    falta: 'Check at least one city.',
    apagar: 'Turn off',
    guardar: 'Save',
    guardando: 'Saving…',
    guardado: 'Saved. It applies from the next round, within a minute.',
    apagadoYa: 'Off. It applies from the next round, within a minute.',
    sinPermiso: 'Only people with settings permission can change it.',
    falla: 'Could not change it. Try again.',
  },
};

/** Lo que contestó el servidor. Algo que no se entiende NO es «apagado»: es no saber. */
function comoAjuste(d: unknown): Ajuste | null {
  const r = (d ?? {}) as { modo?: unknown; zonas?: unknown };
  if (r.modo === 'apagado' || r.modo === 'todos') return { modo: r.modo };
  if (r.modo === 'zonas' && Array.isArray(r.zonas) && r.zonas.length)
    return { modo: 'zonas', zonas: r.zonas.map(String) };
  return null;
}

/** Los tres estados. Se arma de nuevo con cada lectura: parte siempre de lo que dijo el servidor. */
function Elegir({
  leido,
  zonas,
  idioma,
  quieto,
  enviando,
  alGuardar,
}: {
  leido: Ajuste;
  zonas: Zona[] | null;
  idioma: Idioma;
  quieto: boolean;
  enviando: boolean;
  alGuardar: (nuevo: Ajuste) => void;
}) {
  const t = enIdioma(T, idioma);
  const deAntes = leido.modo === 'zonas' ? leido.zonas : [];
  const [modo, setModo] = useState<Modo>(leido.modo);
  const [elegidas, setElegidas] = useState<string[]>(deAntes);
  const [falta, setFalta] = useState(false);
  // Una ciudad guardada que ya no está en la lista se sigue mostrando por su código.
  const lista = [
    ...(zonas ?? []),
    ...deAntes.filter((id) => !zonas?.some((z) => z.id === id)).map((id) => ({ id, nombre: id })),
  ];
  const cambio =
    modo !== leido.modo ||
    (modo === 'zonas' &&
      (elegidas.length !== deAntes.length || elegidas.some((id) => !deAntes.includes(id))));

  function guardar() {
    if (modo !== 'zonas') return alGuardar({ modo });
    if (!elegidas.length) return setFalta(true);
    alGuardar({ modo, zonas: elegidas });
  }

  return (
    <>
      <fieldset className="configuracion-grupo">
        <legend className="solo-lector">{t.titulo}</legend>
        {(['apagado', 'zonas', 'todos'] as const).map((m) => (
          <label key={m} className="configuracion-opcion">
            <input
              type="radio"
              name="despertar-rastreo"
              value={m}
              checked={modo === m}
              disabled={quieto}
              onChange={() => {
                setModo(m);
                setFalta(false);
              }}
            />{' '}
            {m === 'apagado' ? t.modos.apagado : m === 'zonas' ? t.modos.zonas : t.modos.todos}
          </label>
        ))}
      </fieldset>
      {modo === 'zonas' ? (
        <div role="group" aria-label={t.elige}>
          <p className="pista">{t.elige}</p>
          {zonas === null ? (
            <p className="error-general" role="alert">
              {t.sinCiudades}
            </p>
          ) : null}
          {lista.map((z) => (
            <label key={z.id} className="casilla-fila">
              <input
                type="checkbox"
                checked={elegidas.includes(z.id)}
                disabled={quieto}
                onChange={(e) => {
                  setFalta(false);
                  setElegidas((antes) =>
                    e.target.checked ? [...antes, z.id] : antes.filter((id) => id !== z.id),
                  );
                }}
              />{' '}
              {z.nombre}
            </label>
          ))}
        </div>
      ) : null}
      {falta ? (
        <p className="error-general" role="alert">
          {t.falta}
        </p>
      ) : null}
      <div className="fila-botones">
        <button
          type="button"
          className="boton"
          disabled={quieto || !cambio}
          onClick={guardar}
          data-testid="despertar-rastreo-guardar"
        >
          {enviando ? t.guardando : t.guardar}
        </button>
      </div>
    </>
  );
}

export function DespertarRastreo({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [lectura, setLectura] = useState<Ajuste | 'leyendo' | 'fallo'>('leyendo');
  const [vez, setVez] = useState(0);
  const [zonas, setZonas] = useState<Zona[] | null>([]);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  const leer = useCallback(
    () =>
      pedir<unknown>('GET', RUTA)
        .then((r) => comoAjuste(r) ?? ('fallo' as const))
        .catch((e: unknown) => {
          console.warn('despertar: no se pudo leer el interruptor', e);
          return 'fallo' as const;
        })
        .then((r) => {
          setLectura(r);
          setVez((n) => n + 1);
        }),
    [],
  );
  const leerZonas = useCallback(() => {
    pedir<{ zonas: Zona[] }>('GET', '/datos/admin/zonas')
      .then((r) => setZonas([...r.zonas].sort((a, b) => a.nombre.localeCompare(b.nombre, idioma))))
      .catch((e: unknown) => {
        console.warn('despertar: no se pudo leer la lista de ciudades', e);
        setZonas(null);
      });
  }, [idioma]);
  useEffect(() => {
    void leer();
  }, [leer]);
  useEffect(leerZonas, [leerZonas]);

  async function mandar(nuevo: Ajuste) {
    setEnviando(true);
    setAviso(null);
    try {
      await pedir('PUT', RUTA, nuevo);
      setAviso({ ok: true, texto: nuevo.modo === 'apagado' ? t.apagadoYa : t.guardado });
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla });
    } finally {
      // También si falló: sin respuesta no se sabe si el servidor llegó a guardarlo.
      await leer();
      setEnviando(false);
    }
  }

  const ajuste = typeof lectura === 'string' ? null : lectura;
  const nombre = (id: string) => zonas?.find((z) => z.id === id)?.nombre ?? id;
  const ahora = !ajuste
    ? null
    : ajuste.modo === 'zonas'
      ? t.estado.zonas(ajuste.zonas.map(nombre).join(', '))
      : ajuste.modo === 'todos'
        ? t.estado.todos
        : t.estado.apagado;

  return (
    <section
      className="tarjeta-form"
      aria-labelledby="despertar-rastreo-titulo"
      data-testid="despertar-rastreo"
    >
      <h2 id="despertar-rastreo-titulo">
        {t.titulo}
        <AyudaAqui guia="location-restore-alert" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {ahora ? (
        <p data-testid="despertar-rastreo-estado">
          {t.ahora} <strong>{ahora}</strong>
        </p>
      ) : lectura === 'leyendo' ? (
        <p className="suave">{t.cargando}</p>
      ) : (
        <p className="error-general" role="alert" data-testid="despertar-rastreo-sin-leer">
          {t.sinLeer}
        </p>
      )}
      <div className="fila-botones">
        <button
          type="button"
          className="boton boton-peligro"
          disabled={!puede || enviando}
          title={puede ? undefined : t.sinPermiso}
          onClick={() => void mandar({ modo: 'apagado' })}
          data-testid="despertar-rastreo-apagar"
        >
          {t.apagar}
        </button>
        {lectura === 'fallo' ? (
          <button
            type="button"
            className="boton secundario"
            disabled={enviando}
            onClick={() => {
              void leer();
              leerZonas();
            }}
          >
            {t.reintentar}
          </button>
        ) : null}
      </div>
      {ajuste ? (
        <Elegir
          key={vez}
          leido={ajuste}
          zonas={zonas}
          idioma={idioma}
          quieto={!puede || enviando}
          enviando={enviando}
          alGuardar={(nuevo) => void mandar(nuevo)}
        />
      ) : null}
      {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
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

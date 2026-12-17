import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { usePermisos } from './permisosPanel';

/**
 * C-PREGUNTA-CORTA (F0-6, 16 dic 2026) — todos los países. «Pregunta corta» en Configuración: por app
 * y por ciudad, si las apps preguntan cada pocos segundos solo «¿hay algo nuevo?» y piden lo completo
 * cuando cambia algo o cada minuto. Nace apagada en todas; apagada, cada app sigue como antes. Vale en
 * la siguiente pregunta, sin publicar nada. Solo la usan las versiones de las apps que ya la conocen.
 */
type App = 'driver' | 'restaurante' | 'panel' | 'cliente';
type Modo = 'apagada' | 'ciudades' | 'todas';
type ModoApp = { modo: Modo; ciudades: string[] };
type Estado = { apps: Record<App, ModoApp>; actualizadoEn: string | null };
type Zona = { id: string; nombre: string };

const APPS: App[] = ['driver', 'restaurante', 'panel', 'cliente'];

const T = {
  es: {
    titulo: 'Pregunta corta de las apps',
    ayuda:
      'Encendida, la app pregunta cada cinco segundos solo «¿hay algo nuevo?», y pide todo lo demás cuando algo cambió o cada minuto. Así cada teléfono le cuesta mucho menos a la base, y las ofertas y los pedidos llegan igual de rápido. Apagada, la app pregunta todo cada vez, como antes. Se enciende por app y por ciudad, y vale en la siguiente pregunta, sin publicar nada. Solo la usan las versiones de las apps que ya la conocen: las anteriores siguen como antes.',
    apps: {
      driver: 'Divoox Driver',
      restaurante: 'Divoox Merchant (app del restaurante)',
      panel: 'Panel web del restaurante',
      cliente: 'App Divoox (seguimiento del pedido y del viaje)',
    } satisfies Record<App, string>,
    modos: {
      apagada: 'Apagada (como antes)',
      ciudades: 'Solo en estas ciudades',
      todas: 'En todas las ciudades',
    } satisfies Record<Modo, string>,
    resumen: (m: ModoApp) =>
      m.modo === 'todas'
        ? 'Encendida en todas las ciudades.'
        : m.modo === 'ciudades'
          ? m.ciudades.length === 1
            ? 'Encendida en una ciudad.'
            : `Encendida en ${m.ciudades.length} ciudades.`
          : 'Apagada.',
    eligeCiudades: 'Marca las ciudades donde se enciende:',
    guardar: 'Guardar',
    guardando: 'Guardando…',
    cambio: (f: string) => `Último cambio: ${f}`,
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    guardado: (app: string, m: ModoApp) =>
      `${app}: ${
        m.modo === 'apagada'
          ? 'apagada. Sigue como antes desde la siguiente pregunta.'
          : 'guardado. Vale desde la siguiente pregunta.'
      }`,
    faltaCiudad: 'Marca al menos una ciudad.',
    falla: 'No se pudo cambiar. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Apps’ quick check',
    ayuda:
      'On, the app asks every five seconds only “is there anything new?”, and fetches everything else when something changed or every minute. Each phone then costs the database far less, and offers and orders arrive just as fast. Off, the app asks for everything every time, as before. It is turned on per app and per city, and it applies on the next check, with no release. Only app versions that already know it use it: earlier ones keep working as before.',
    apps: {
      driver: 'Divoox Driver',
      restaurante: 'Divoox Merchant (restaurant app)',
      panel: 'Restaurant web panel',
      cliente: 'Divoox app (order and ride tracking)',
    } satisfies Record<App, string>,
    modos: {
      apagada: 'Off (as before)',
      ciudades: 'Only in these cities',
      todas: 'In every city',
    } satisfies Record<Modo, string>,
    resumen: (m: ModoApp) =>
      m.modo === 'todas'
        ? 'On in every city.'
        : m.modo === 'ciudades'
          ? m.ciudades.length === 1
            ? 'On in one city.'
            : `On in ${m.ciudades.length} cities.`
          : 'Off.',
    eligeCiudades: 'Check the cities where it is on:',
    guardar: 'Save',
    guardando: 'Saving…',
    cambio: (f: string) => `Last change: ${f}`,
    sinPermiso: 'Only people with settings permission can change it.',
    guardado: (app: string, m: ModoApp) =>
      `${app}: ${
        m.modo === 'apagada'
          ? 'off. It works as before from the next check.'
          : 'saved. It applies from the next check.'
      }`,
    faltaCiudad: 'Check at least one city.',
    falla: 'Could not change it. Try again.',
  },
};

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

function FormularioApp({
  app,
  guardado,
  zonas,
  idioma,
  puede,
  alGuardar,
}: {
  app: App;
  guardado: ModoApp;
  zonas: Zona[];
  idioma: Idioma;
  puede: boolean;
  alGuardar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const nombre = new Map(Object.entries(t.apps)).get(app) ?? app;
  const [modo, setModo] = useState<Modo>(guardado.modo);
  const [ciudades, setCiudades] = useState<string[]>(guardado.ciudades);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const cambio =
    modo !== guardado.modo ||
    (modo === 'ciudades' &&
      (ciudades.length !== guardado.ciudades.length ||
        ciudades.some((c) => !guardado.ciudades.includes(c))));
  // Una ciudad guardada que ya no está en la lista se sigue mostrando por su código.
  const lista = [
    ...zonas,
    ...guardado.ciudades
      .filter((c) => !zonas.some((z) => z.id === c))
      .map((c) => ({ id: c, nombre: c })),
  ];

  async function guardar() {
    if (modo === 'ciudades' && !ciudades.length) {
      setAviso({ ok: false, texto: t.faltaCiudad });
      return;
    }
    setEnviando(true);
    setAviso(null);
    try {
      const nuevo = { modo, ciudades: modo === 'ciudades' ? ciudades : [] };
      await pedir('PUT', '/datos/admin/pregunta-corta', { app, ...nuevo });
      setAviso({ ok: true, texto: t.guardado(nombre, nuevo) });
      alGuardar();
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <fieldset className="configuracion-grupo" data-testid={`pregunta-corta-${app}`}>
      <legend>{nombre}</legend>
      <p className="suave" data-testid={`pregunta-corta-${app}-resumen`}>
        {t.resumen(guardado)}
      </p>
      {(['apagada', 'ciudades', 'todas'] as const).map((m) => (
        <label key={m} className="configuracion-opcion">
          <input
            type="radio"
            name={`pregunta-corta-${app}`}
            value={m}
            checked={modo === m}
            disabled={!puede || enviando}
            onChange={() => setModo(m)}
          />{' '}
          {new Map(Object.entries(t.modos)).get(m)}
        </label>
      ))}
      {modo === 'ciudades' ? (
        <div role="group" aria-label={`${nombre}: ${t.eligeCiudades}`}>
          <p className="pista">{t.eligeCiudades}</p>
          {lista.map((z) => (
            <label key={z.id} className="casilla-fila">
              <input
                type="checkbox"
                checked={ciudades.includes(z.id)}
                disabled={!puede || enviando}
                onChange={(e) =>
                  setCiudades((antes) =>
                    e.target.checked ? [...antes, z.id] : antes.filter((c) => c !== z.id),
                  )
                }
              />{' '}
              {z.nombre}
            </label>
          ))}
        </div>
      ) : null}
      {puede ? (
        <div className="fila-botones">
          <button
            type="button"
            className="boton"
            disabled={!cambio || enviando}
            onClick={() => void guardar()}
            data-testid={`pregunta-corta-${app}-guardar`}
          >
            {enviando ? t.guardando : t.guardar}
          </button>
        </div>
      ) : null}
      {aviso ? (
        <p
          className={aviso.ok ? 'texto-exito' : 'error-general'}
          role={aviso.ok ? 'status' : 'alert'}
        >
          {aviso.texto}
        </p>
      ) : null}
    </fieldset>
  );
}

export function PreguntaCorta({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [zonas, setZonas] = useState<Zona[]>([]);
  const [falla, setFalla] = useState<string | null>(null);
  const cargar = useCallback(() => {
    pedir<Estado>('GET', '/datos/admin/pregunta-corta')
      .then(setEstado)
      .catch((e: unknown) => setFalla(e instanceof ErrorApi ? e.message : t.falla));
  }, [t.falla]);
  useEffect(cargar, [cargar]);
  useEffect(() => {
    pedir<{ zonas: Zona[] }>('GET', '/datos/admin/zonas')
      .then((r) => setZonas([...r.zonas].sort((a, b) => a.nombre.localeCompare(b.nombre, idioma))))
      .catch(() => setZonas([]));
  }, [idioma]);

  return (
    <section
      className="tarjeta-form"
      aria-labelledby="pregunta-corta-titulo"
      data-testid="pregunta-corta"
    >
      <h2 id="pregunta-corta-titulo">
        {t.titulo}
        <AyudaAqui guia="apps-quick-check" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {estado ? (
        <>
          {APPS.map((app) => (
            <FormularioApp
              key={app}
              app={app}
              guardado={
                new Map(Object.entries(estado.apps)).get(app) ?? { modo: 'apagada', ciudades: [] }
              }
              zonas={zonas}
              idioma={idioma}
              puede={puede}
              alGuardar={cargar}
            />
          ))}
          {estado.actualizadoEn ? (
            <p className="suave">{t.cambio(cuando(estado.actualizadoEn, idioma))}</p>
          ) : null}
          {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
        </>
      ) : null}
      {falla ? (
        <p className="error-general" role="alert">
          {falla}
        </p>
      ) : null}
    </section>
  );
}

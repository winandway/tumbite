import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma, partesVersion } from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { usePermisos } from './permisosPanel';

/**
 * C-AVISO-ACTUALIZAR (6 dic 2026) — todos los países. «Versiones de las apps» en Configuración: cuando
 * la tienda aprueba una versión, el equipo pone aquí su número como «última». Las apps que van atrás
 * muestran el aviso de actualizar y sus teléfonos reciben un aviso, una vez por versión. La «mínima»
 * es la que deja de servir: por debajo, la app pide actualizar y no se puede cerrar el aviso.
 */
type Fila = {
  app: 'cliente' | 'repartidor' | 'restaurante';
  nombre: string;
  ultima: string | null;
  minima: string | null;
  actualizado: string | null;
};

const T = {
  es: {
    titulo: 'Versiones de las apps',
    ayuda:
      'Cuando Google Play o el App Store aprueben una versión, pon aquí su número como «Última». Quien tenga una más vieja ve el aviso «Actualizar» al abrir la app y recibe un aviso en el celular, una sola vez por versión. La «Mínima» es opcional: por debajo de ella la app ya no deja seguir sin actualizar.',
    ultima: 'Última aprobada en la tienda',
    minima: 'Mínima que sigue sirviendo (opcional)',
    ejemplo: 'Por ejemplo 0.1.52',
    guardar: 'Guardar',
    guardado: 'Guardado. Los avisos salen en los próximos minutos.',
    malNumero: 'Escribe la versión con tres números, como 0.1.52.',
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    nunca: 'Sin versión puesta',
    cambiado: (f: string) => `Cambiado el ${f}`,
  },
  en: {
    titulo: 'App versions',
    ayuda:
      'When Google Play or the App Store approves a version, enter its number here as “Latest”. Anyone on an older one sees the “Update” notice when opening the app and gets a notification on their phone, once per version. “Minimum” is optional: below it, the app won’t continue without updating.',
    ultima: 'Latest approved in the store',
    minima: 'Minimum that still works (optional)',
    ejemplo: 'For example 0.1.52',
    guardar: 'Save',
    guardado: 'Saved. Notifications go out in the next few minutes.',
    malNumero: 'Enter the version with three numbers, like 0.1.52.',
    sinPermiso: 'Only people with configuration permission can change it.',
    nunca: 'No version set',
    cambiado: (f: string) => `Changed on ${f}`,
  },
};

/** «2026-12-06 18:40:00» (UTC) → «6 de diciembre de 2026» / «December 6, 2026». */
function fechaEnPalabras(valor: string, idioma: Idioma): string {
  const d = new Date(`${valor.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return valor.slice(0, 10);
  return d.toLocaleDateString(idioma === 'en' ? 'en-US' : 'es', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function FilaVersion({
  fila,
  idioma,
  puede,
  alGuardar,
}: {
  fila: Fila;
  idioma: Idioma;
  puede: boolean;
  alGuardar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [ultima, setUltima] = useState(fila.ultima ?? '');
  const [minima, setMinima] = useState(fila.minima ?? '');
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  async function guardar() {
    setAviso('');
    setError('');
    const u = ultima.trim();
    const m = minima.trim();
    if ((u && !partesVersion(u)) || (m && !partesVersion(m))) return setError(t.malNumero);
    try {
      await pedir('PUT', '/datos/admin/versiones-app', {
        app: fila.app,
        ultima: u || null,
        minima: m || null,
      });
      setAviso(t.guardado);
      alGuardar();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : t.malNumero);
    }
  }
  return (
    <div className="tarjeta" data-testid={`version-${fila.app}`}>
      <h3>{fila.nombre}</h3>
      <p className="suave">
        {fila.actualizado ? t.cambiado(fechaEnPalabras(fila.actualizado, idioma)) : t.nunca}
      </p>
      <div className="fila-botones">
        <label className="campo">
          <span>{t.ultima}</span>
          <input
            inputMode="decimal"
            placeholder={t.ejemplo}
            value={ultima}
            disabled={!puede}
            onChange={(e) => setUltima(e.target.value)}
            data-testid={`version-${fila.app}-ultima`}
          />
        </label>
        <label className="campo">
          <span>{t.minima}</span>
          <input
            inputMode="decimal"
            placeholder={t.ejemplo}
            value={minima}
            disabled={!puede}
            onChange={(e) => setMinima(e.target.value)}
            data-testid={`version-${fila.app}-minima`}
          />
        </label>
        <button
          type="button"
          className="boton"
          disabled={!puede}
          title={puede ? undefined : t.sinPermiso}
          onClick={() => void guardar()}
          data-testid={`version-${fila.app}-guardar`}
        >
          {t.guardar}
        </button>
      </div>
      {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
      {aviso ? (
        <p role="status" className="ok">
          {aviso}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function VersionesApps({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const cargar = useCallback(() => {
    pedir<{ apps: Fila[] }>('GET', '/datos/admin/versiones-app')
      .then((r) => setFilas(r.apps))
      .catch((e: unknown) => console.error('versiones de las apps', e));
  }, []);
  useEffect(cargar, [cargar]);
  return (
    <section
      className="tarjeta-form"
      aria-labelledby="versiones-titulo"
      data-testid="versiones-apps"
    >
      <h2 id="versiones-titulo">
        {t.titulo}
        <AyudaAqui guia="app-versions-update-notice" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {(filas ?? []).map((f) => (
        <FilaVersion
          key={f.app}
          fila={f}
          idioma={idioma}
          puede={puedeVer('config.editar')}
          alGuardar={cargar}
        />
      ))}
    </section>
  );
}

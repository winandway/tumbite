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
  /** C-MINIMA-CON-AVISO: puesta a mano (el reloj no la toca) y lo anunciado con plazo. */
  aMano?: boolean;
  pendiente?: string | null;
  pendienteDesde?: string | null;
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
    aMano:
      'Puesta a mano: el sistema no la sube solo ni avisa con plazo. Guardar aquí una mínima la hace obligatoria al instante.',
    automatico: 'Volver al automático',
    automaticoAyuda:
      'El sistema avisa a quienes van atrás, espera ocho horas y hace obligatoria la última cuando ya actualizó la mitad.',
    automaticoListo: 'Listo. El aviso con plazo sale en los próximos minutos.',
    automaticoFallo: 'No se pudo volver al automático. Inténtalo de nuevo.',
    anunciada: (v: string, f: string) =>
      `La ${v} ya está anunciada: será obligatoria desde el ${f}, cuando la mitad haya actualizado.`,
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
    aMano:
      'Set by hand: the system won’t raise it on its own or give notice. Saving a minimum here makes it required right away.',
    automatico: 'Back to automatic',
    automaticoAyuda:
      'The system notifies people on older versions, waits eight hours, and makes the latest one required once half have updated.',
    automaticoListo: 'Done. The notice with a deadline goes out in the next few minutes.',
    automaticoFallo: 'Could not go back to automatic. Try again.',
    anunciada: (v: string, f: string) =>
      `Version ${v} is already announced: it becomes required from ${f}, once half have updated.`,
    cambiado: (f: string) => `Changed on ${f}`,
  },
};

/** El plazo es de horas: se dice el día Y la hora, en la hora de quien mira el panel. */
function fechaConHora(valor: string, idioma: Idioma): string {
  const d = new Date(`${valor.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return valor.slice(0, 16);
  return d.toLocaleString(idioma === 'en' ? 'en-US' : 'es', {
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  });
}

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
  async function volverAlAutomatico() {
    setAviso('');
    setError('');
    try {
      await pedir('POST', '/datos/admin/versiones-app/automatico', { app: fila.app });
      setAviso(t.automaticoListo);
      alGuardar();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : t.automaticoFallo);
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
      {fila.pendiente && fila.pendienteDesde ? (
        <p className="suave" data-testid={`version-${fila.app}-anunciada`}>
          {t.anunciada(fila.pendiente, fechaConHora(fila.pendienteDesde, idioma))}
        </p>
      ) : null}
      {fila.aMano ? (
        <div data-testid={`version-${fila.app}-a-mano`}>
          <p className="suave">{t.aMano}</p>
          <button
            type="button"
            className="boton secundario"
            disabled={!puede}
            title={puede ? t.automaticoAyuda : t.sinPermiso}
            onClick={() => void volverAlAutomatico()}
            data-testid={`version-${fila.app}-automatico`}
          >
            {t.automatico}
          </button>
          <p className="suave">{t.automaticoAyuda}</p>
        </div>
      ) : null}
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

import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma, partesVersion, versionMenor } from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { usePermisos } from './permisosPanel';

/**
 * C-AVISO-ACTUALIZAR (6 dic 2026) — todos los países. «Versiones de las apps» en Configuración: cuando
 * la tienda aprueba una versión, el equipo pone aquí su número como «última». Las apps que van atrás
 * muestran el aviso de actualizar y sus teléfonos reciben un aviso, una vez por versión. La «mínima»
 * es la que deja de servir: por debajo, la app pide actualizar y no se puede cerrar el aviso.
 * C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026): antes de guardar una mínima se ve a cuántos teléfonos y
 * conductores conectados toca, y se confirma con ese número delante. «Crítica» solo se marca aquí.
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
  /** C-ACTUALIZAR-COMO-LOS-GRANDES: la crítica vigente y a cuántos toca cada versión. */
  critica?: string | null;
  telefonos?: { plataforma: string; version: string; cuantos: number }[];
  conectados?: { version: string; cuantos: number }[] | null;
};

const T = {
  es: {
    titulo: 'Versiones de las apps',
    ayuda:
      'Cuando Google Play o el App Store aprueben una versión, pon aquí su número como «Última». Quien tenga una más vieja ve el aviso «Actualizar» al abrir la app y recibe un aviso en el celular, una sola vez por versión. La «Mínima» es opcional: por debajo de ella hay que actualizar para seguir. A un conductor se le exige solo al conectarse, desde la madrugada de su ciudad (de 3 a 5 a. m.); si ya está conectado, sigue recibiendo.',
    ultima: 'Última aprobada en la tienda',
    minima: 'Mínima que sigue sirviendo (opcional)',
    ejemplo: 'Por ejemplo 0.1.52',
    guardar: 'Guardar',
    guardado: 'Guardado. Los avisos salen en los próximos minutos.',
    malNumero: 'Escribe la versión con tres números, como 0.1.52.',
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    nunca: 'Sin versión puesta',
    aMano:
      'Puesta a mano: el sistema no la sube solo ni avisa con plazo. Guardar aquí una mínima la hace obligatoria sin plazo. En Driver, desde la madrugada de cada ciudad; la crítica, al instante.',
    automatico: 'Volver al automático',
    automaticoAyuda:
      'El sistema avisa a quienes van atrás, espera ocho horas y hace obligatoria la última cuando ya actualizó la mitad. En Driver empieza de madrugada, a la hora de cada ciudad.',
    automaticoListo: 'Listo. El aviso con plazo sale en los próximos minutos.',
    automaticoFallo: 'No se pudo volver al automático. Inténtalo de nuevo.',
    anunciada: (v: string, f: string) =>
      `La ${v} ya está anunciada: será obligatoria desde el ${f}, cuando la mitad haya actualizado.`,
    uso: 'Teléfonos usados en las últimas 24 horas',
    sinUso: 'Ningún teléfono usado en las últimas 24 horas.',
    version: 'Versión',
    telefonos: 'Teléfonos',
    conectados: 'Conductores conectados ahora',
    conductoresDebajo: (n: number, de: number) =>
      `Con esa mínima, ${n} de ${de} conductores conectados quedan por debajo.`,
    telefonosDebajo: (n: number, de: number) =>
      `Con esa mínima, ${n} de ${de} teléfonos Android quedan por debajo.`,
    critica: 'Crítica: dejar sin ofertas nuevas a quien esté por debajo, aunque esté conectado',
    criticaAyuda:
      'Solo para una versión que hace daño (cobros mal, seguridad). Quien lleva un viaje o pedido lo termina hasta el cobro.',
    criticaVigente: (v: string) =>
      `Crítica vigente: quien tenga una versión más vieja que la ${v} no recibe ofertas ni conectado.`,
    quitarCritica: 'Quitar la marca de crítica',
    criticaQuitada: 'Listo. Vuelven a recibir ofertas en la próxima vuelta del reparto.',
    confirmarSinMinima: '¿Guardar sin mínima?',
    seQuitaCritica: (v: string) =>
      `Se quita la crítica de la ${v}: quienes estaban por debajo vuelven a recibir ofertas.`,
    confirmarTitulo: (v: string) => `¿Guardar la ${v} como mínima?`,
    confirmarConductores: (n: number) =>
      n === 1
        ? '1 conductor conectado tiene una versión más vieja.'
        : `${n} conductores conectados tienen una versión más vieja.`,
    confirmarTelefonos: (n: number) =>
      n === 1
        ? '1 teléfono Android usado hoy tiene una versión más vieja.'
        : `${n} teléfonos Android usados hoy tienen una versión más vieja.`,
    efectoRutina:
      'Mientras sigan conectados, siguen recibiendo viajes y pedidos. Se les pide actualizar al conectarse, desde la madrugada de su ciudad (de 3 a 5 a. m.).',
    efectoCritica:
      'Es crítica: dejan de recibir ofertas desde ya. Quien lleva un viaje o pedido lo termina hasta el cobro.',
    efectoOtras: 'Se les pide actualizar al abrir la app, cuando no tengan nada en curso.',
    confirmar: 'Sí, guardar',
    cancelar: 'Cancelar',
    cambiado: (f: string) => `Cambiado el ${f}`,
  },
  en: {
    titulo: 'App versions',
    ayuda:
      'When Google Play or the App Store approves a version, enter its number here as “Latest”. Anyone on an older one sees the “Update” notice when opening the app and gets a notification on their phone, once per version. “Minimum” is optional: below it, people must update to continue. Drivers are asked only when going online, starting early morning in their city (3 to 5 a.m.); if they’re already online, they keep getting offers.',
    ultima: 'Latest approved in the store',
    minima: 'Minimum that still works (optional)',
    ejemplo: 'For example 0.1.52',
    guardar: 'Save',
    guardado: 'Saved. Notifications go out in the next few minutes.',
    malNumero: 'Enter the version with three numbers, like 0.1.52.',
    sinPermiso: 'Only people with configuration permission can change it.',
    nunca: 'No version set',
    aMano:
      'Set by hand: the system won’t raise it on its own or give notice. Saving a minimum here makes it required with no deadline. For Driver, starting early morning in each city; critical, right away.',
    automatico: 'Back to automatic',
    automaticoAyuda:
      'The system notifies people on older versions, waits eight hours, and makes the latest one required once half have updated. For Driver it starts early morning, local time in each city.',
    automaticoListo: 'Done. The notice with a deadline goes out in the next few minutes.',
    automaticoFallo: 'Could not go back to automatic. Try again.',
    anunciada: (v: string, f: string) =>
      `Version ${v} is already announced: it becomes required from ${f}, once half have updated.`,
    uso: 'Phones used in the last 24 hours',
    sinUso: 'No phones used in the last 24 hours.',
    version: 'Version',
    telefonos: 'Phones',
    conectados: 'Drivers online now',
    conductoresDebajo: (n: number, de: number) =>
      `With that minimum, ${n} of ${de} online drivers are below it.`,
    telefonosDebajo: (n: number, de: number) =>
      `With that minimum, ${n} of ${de} Android phones are below it.`,
    critica: 'Critical: stop new offers for anyone below it, even if they’re online',
    criticaAyuda:
      'Only for a version that does harm (wrong charges, safety). Anyone on a trip or order finishes it, payment included.',
    criticaVigente: (v: string) =>
      `Critical in effect: anyone on a version older than ${v} gets no offers, even online.`,
    quitarCritica: 'Remove the critical mark',
    criticaQuitada: 'Done. They get offers again in the next dispatch round.',
    confirmarSinMinima: 'Save with no minimum?',
    seQuitaCritica: (v: string) =>
      `This removes the critical mark on ${v}: drivers who were below it get offers again.`,
    confirmarTitulo: (v: string) => `Save ${v} as the minimum?`,
    confirmarConductores: (n: number) =>
      n === 1
        ? '1 online driver is on an older version.'
        : `${n} online drivers are on an older version.`,
    confirmarTelefonos: (n: number) =>
      n === 1
        ? '1 Android phone used today is on an older version.'
        : `${n} Android phones used today are on an older version.`,
    efectoRutina:
      'While they stay online, they keep getting trips and orders. They’re asked to update when going online, starting early morning in their city (3 to 5 a.m.).',
    efectoCritica:
      'It’s critical: they stop getting offers right away. Anyone on a trip or order finishes it, payment included.',
    efectoOtras: 'They’re asked to update when they open the app with nothing in progress.',
    confirmar: 'Yes, save',
    cancelar: 'Cancel',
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
  const esDriver = fila.app === 'repartidor';
  // Siempre nace desmarcada, también tras guardar: marcar «Crítica» es un acto aparte cada vez.
  const [critica, setCritica] = useState(false);
  const [porConfirmar, setPorConfirmar] = useState(false);
  // A quién toca la mínima escrita. En Driver, los conectados; en las otras, los teléfonos Android.
  const cuentas = esDriver
    ? (fila.conectados ?? [])
    : (fila.telefonos ?? []).filter((x) => x.plataforma === 'android');
  const m = minima.trim();
  const sumar = (l: { cuantos: number }[]) => l.reduce((n, x) => n + x.cuantos, 0);
  const total = sumar(cuentas);
  const debajo = sumar(cuentas.filter((x) => versionMenor(x.version, m)));
  const quitaCritica =
    fila.critica && !critica && (!m || versionMenor(m, fila.critica)) ? fila.critica : null;
  async function guardar(confirmado = false) {
    setAviso('');
    setError('');
    const u = ultima.trim();
    if ((u && !partesVersion(u)) || (m && !partesVersion(m))) return setError(t.malNumero);
    const marca = esDriver && critica && Boolean(m);
    if (!confirmado && (marca || quitaCritica || (m && m !== fila.minima))) {
      alGuardar(); // los números, frescos
      return setPorConfirmar(true);
    }
    setPorConfirmar(false);
    try {
      await pedir('PUT', '/datos/admin/versiones-app', {
        app: fila.app,
        ultima: u || null,
        minima: m || null,
        critica: marca,
        confirmar: confirmado,
      });
      setAviso(t.guardado);
      setCritica(false);
      alGuardar();
    } catch (e) {
      if (e instanceof ErrorApi && e.datos?.codigo === 'confirmar_minima') {
        alGuardar();
        return setPorConfirmar(true);
      }
      setError(e instanceof ErrorApi ? e.message : t.malNumero);
    }
  }
  async function quitarCritica() {
    setAviso('');
    setError('');
    try {
      await pedir('POST', '/datos/admin/versiones-app/quitar-critica', { app: fila.app });
      setCritica(false);
      setAviso(t.criticaQuitada);
      alGuardar();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : t.automaticoFallo);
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
            onChange={(e) => {
              setMinima(e.target.value);
              setPorConfirmar(false);
            }}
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
      {esDriver ? (
        <label>
          <input
            type="checkbox"
            checked={critica}
            disabled={!puede || !m}
            onChange={(e) => {
              setCritica(e.target.checked);
              setPorConfirmar(false);
            }}
            data-testid={`version-${fila.app}-critica`}
          />{' '}
          {t.critica}
          <span className="suave"> {t.criticaAyuda}</span>
        </label>
      ) : null}
      {partesVersion(m) && (fila.telefonos || fila.conectados) ? (
        <p className="suave" data-testid={`version-${fila.app}-por-debajo`}>
          {esDriver ? t.conductoresDebajo(debajo, total) : t.telefonosDebajo(debajo, total)}
        </p>
      ) : null}
      {porConfirmar ? (
        <div role="alertdialog" className="tarjeta" data-testid={`version-${fila.app}-confirmar`}>
          <h4>{m ? t.confirmarTitulo(m) : t.confirmarSinMinima}</h4>
          {m ? (
            <>
              <p>{esDriver ? t.confirmarConductores(debajo) : t.confirmarTelefonos(debajo)}</p>
              <p>{!esDriver ? t.efectoOtras : critica ? t.efectoCritica : t.efectoRutina}</p>
            </>
          ) : null}
          {quitaCritica ? <p>{t.seQuitaCritica(quitaCritica)}</p> : null}
          <div className="fila-botones">
            <button
              type="button"
              className="boton"
              onClick={() => void guardar(true)}
              data-testid={`version-${fila.app}-confirmar-si`}
            >
              {t.confirmar}
            </button>
            <button
              type="button"
              className="boton secundario"
              onClick={() => setPorConfirmar(false)}
              data-testid={`version-${fila.app}-confirmar-no`}
            >
              {t.cancelar}
            </button>
          </div>
        </div>
      ) : null}
      {fila.critica ? (
        <div>
          <p>{t.criticaVigente(fila.critica)}</p>
          <button
            type="button"
            className="boton secundario"
            disabled={!puede}
            title={puede ? undefined : t.sinPermiso}
            onClick={() => void quitarCritica()}
            data-testid={`version-${fila.app}-quitar-critica`}
          >
            {t.quitarCritica}
          </button>
        </div>
      ) : null}
      {fila.telefonos ? <UsoPorVersion fila={fila} idioma={idioma} /> : null}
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

/** Cuántos teléfonos y conductores conectados hay en cada versión, la más nueva primero. */
function UsoPorVersion({ fila, idioma }: { fila: Fila; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const telefonos = fila.telefonos ?? [];
  if (!telefonos.length) return <p className="suave">{t.sinUso}</p>;
  const conectados = new Map((fila.conectados ?? []).map((x) => [x.version, x.cuantos]));
  return (
    <details data-testid={`version-${fila.app}-uso`} open>
      <summary>{t.uso}</summary>
      <table className="tabla">
        <thead>
          <tr>
            <th scope="col">{t.version}</th>
            <th scope="col">{t.telefonos}</th>
            {fila.conectados ? <th scope="col">{t.conectados}</th> : null}
          </tr>
        </thead>
        <tbody>
          {telefonos.map((x) => (
            <tr key={`${x.plataforma}-${x.version}`}>
              <td>
                {x.version} · {x.plataforma === 'ios' ? 'iPhone' : 'Android'}
              </td>
              <td>{x.cuantos}</td>
              {fila.conectados ? (
                <td>{x.plataforma === 'ios' ? '' : (conectados.get(x.version) ?? 0)}</td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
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

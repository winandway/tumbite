import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { useHora } from './horario';
import { usePermisos } from './permisosPanel';

/**
 * C-COPIA-A-SU-HORA (16 dic 2026, fase cero F0-9) — todos los países. «Copia de la base» en
 * Configuración: la última copia completa (cuándo empezó y terminó, cuántas tablas y filas), la que
 * va en curso y el interruptor. Encendido, la copia la hace el reloj de cada minuto a las 08:00 UTC
 * en punto, por partes; apagado, queda solo el reloj de GitHub, como antes (la vuelta atrás).
 */
type Copia = {
  dia: string;
  empezada: string;
  terminada: string;
  tablas: number | null;
  filas: number | null;
  origen: string | null;
};
type Resumen = {
  porReloj: boolean;
  horaUtc: number;
  horasMaximas: number;
  estado: 'ok' | 'atrasado' | 'error' | 'pendiente';
  ultima: Copia | null;
  enCurso: { dia: string; empezada: string; origen: string; tablas: number; filas: number } | null;
};

const T = {
  es: {
    titulo: 'Copia de la base',
    ayuda: (hora: number, horas: number) =>
      `Cada día, a las ${String(hora).padStart(2, '0')}:00 UTC, se guarda una copia completa de la base, tabla por tabla. Se guardan los últimos 30 días. Si pasan más de ${horas} horas sin una copia completa, la salud se pone en rojo y avisa al equipo.`,
    interruptor: 'La hace el reloj de cada minuto, a su hora',
    encendido: 'Encendido: empieza a su hora en punto y avanza por partes, un poco cada minuto.',
    apagado: 'Apagado: la pide solo el reloj de GitHub, como antes (puede atrasarse horas).',
    estado: {
      ok: 'Al día',
      error: (horas: number) => `Atrasada: más de ${horas} horas sin una copia completa`,
      atrasado: 'Todavía no hay ninguna copia en el almacén',
      pendiente: 'El almacén no está disponible',
    },
    ultima: 'Última copia completa',
    deA: (a: string, b: string) => `De ${a} a ${b}`,
    cuanto: (tablas: number | null, filas: number | null) =>
      tablas == null
        ? 'Copia anterior al cambio: sin conteo de tablas'
        : `${tablas.toLocaleString('es')} tablas · ${(filas ?? 0).toLocaleString('es')} filas`,
    origen: { reloj: 'La hizo el reloj', github: 'La pidió GitHub', a_pedido: 'Pedida a mano' },
    enCurso: (tablas: number, filas: number) =>
      `Copia en curso: ${tablas.toLocaleString('es')} tablas y ${filas.toLocaleString('es')} filas copiadas`,
    desde: 'Empezó',
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    guardadoEncendido: 'Encendido. La próxima copia la empieza el reloj a su hora.',
    guardadoApagado: 'Apagado. La copia queda solo con el reloj de GitHub.',
    falla: 'No se pudo cambiar. Inténtalo otra vez.',
    fallaCarga: 'No se pudo leer el estado de la copia. Recarga la página.',
  },
  en: {
    titulo: 'Database backup',
    ayuda: (hora: number, horas: number) =>
      `Every day at ${String(hora).padStart(2, '0')}:00 UTC, a full copy of the database is saved, table by table. The last 30 days are kept. If more than ${horas} hours go by without a full copy, the health check turns red and alerts the team.`,
    interruptor: 'Made by the every-minute clock, on time',
    encendido: 'On: it starts right on time and moves forward in parts, a little every minute.',
    apagado: 'Off: only the GitHub clock asks for it, as before (it can run hours late).',
    estado: {
      ok: 'Up to date',
      error: (horas: number) => `Late: more than ${horas} hours without a full copy`,
      atrasado: 'There is no copy in the storage yet',
      pendiente: 'The storage is not available',
    },
    ultima: 'Last full copy',
    deA: (a: string, b: string) => `From ${a} to ${b}`,
    cuanto: (tablas: number | null, filas: number | null) =>
      tablas == null
        ? 'Copy from before the change: no table count'
        : `${tablas.toLocaleString('en-US')} tables · ${(filas ?? 0).toLocaleString('en-US')} rows`,
    origen: {
      reloj: 'Made by the clock',
      github: 'Requested by GitHub',
      a_pedido: 'Requested by hand',
    },
    enCurso: (tablas: number, filas: number) =>
      `Copy in progress: ${tablas.toLocaleString('en-US')} tables and ${filas.toLocaleString('en-US')} rows copied`,
    desde: 'Started',
    sinPermiso: 'Only people with configuration permission can change it.',
    guardadoEncendido: 'On. The clock starts the next copy on time.',
    guardadoApagado: 'Off. Only the GitHub clock makes the copy.',
    falla: 'Could not change it. Try again.',
    fallaCarga: 'Could not read the backup status. Reload the page.',
  },
};

/** Quién hizo la copia, sin índices sueltos. */
function nombreOrigen(
  o: { reloj: string; github: string; a_pedido: string },
  origen: string | null,
) {
  return origen === 'reloj'
    ? o.reloj
    : origen === 'github'
      ? o.github
      : origen === 'a_pedido'
        ? o.a_pedido
        : null;
}

export function CopiaBase({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const hora = useHora(idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [r, setR] = useState<Resumen | null>(null);
  const [errorCarga, setErrorCarga] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const cargar = useCallback(() => {
    pedir<Resumen>('GET', '/datos/admin/copia-base')
      .then((x) => {
        setR(x);
        setErrorCarga(false);
      })
      .catch((e: unknown) => {
        console.error('copia de la base', e);
        setErrorCarga(true);
      });
  }, []);
  useEffect(cargar, [cargar]);

  async function cambiar(porReloj: boolean) {
    setEnviando(true);
    setAviso(null);
    try {
      setR(await pedir<Resumen>('PUT', '/datos/admin/copia-base', { porReloj }));
      setAviso({ ok: true, texto: porReloj ? t.guardadoEncendido : t.guardadoApagado });
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla });
    } finally {
      setEnviando(false);
    }
  }

  const estado = r
    ? r.estado === 'error'
      ? t.estado.error(r.horasMaximas)
      : r.estado === 'ok'
        ? t.estado.ok
        : r.estado === 'atrasado'
          ? t.estado.atrasado
          : t.estado.pendiente
    : null;
  return (
    <section className="tarjeta-form" aria-labelledby="copia-base-titulo" data-testid="copia-base">
      <h2 id="copia-base-titulo">
        {t.titulo}
        <AyudaAqui guia="database-backup" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda(r?.horaUtc ?? 8, r?.horasMaximas ?? 25)}</p>
      {errorCarga ? (
        <p className="error-general" role="alert">
          {t.fallaCarga}
        </p>
      ) : null}
      {r ? (
        <>
          <p
            className={
              r.estado === 'ok' ? 'texto-exito' : r.estado === 'error' ? 'error-general' : 'suave'
            }
            data-testid="copia-base-estado"
          >
            {estado}
          </p>
          {r.ultima ? (
            <div className="tarjeta" data-testid="copia-base-ultima">
              <h3>{t.ultima}</h3>
              <p>{t.deA(hora.fecha(r.ultima.empezada), hora.fecha(r.ultima.terminada))}</p>
              <p className="suave">{t.cuanto(r.ultima.tablas, r.ultima.filas)}</p>
              {nombreOrigen(t.origen, r.ultima.origen) ? (
                <p className="suave">{nombreOrigen(t.origen, r.ultima.origen)}</p>
              ) : null}
            </div>
          ) : null}
          {r.enCurso ? (
            <p className="suave" data-testid="copia-base-en-curso">
              {t.enCurso(r.enCurso.tablas, r.enCurso.filas)} · {t.desde}{' '}
              {hora.fecha(r.enCurso.empezada)}
            </p>
          ) : null}
          <label className="casilla-fila">
            <input
              type="checkbox"
              role="switch"
              checked={r.porReloj}
              disabled={!puede || enviando}
              title={puede ? undefined : t.sinPermiso}
              aria-label={t.interruptor}
              onChange={(e) => void cambiar(e.target.checked)}
              data-testid="copia-base-interruptor"
            />{' '}
            {t.interruptor}
          </label>
          <p className="suave">{r.porReloj ? t.encendido : t.apagado}</p>
          {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
          {aviso ? (
            <p
              className={aviso.ok ? 'texto-exito' : 'error-general'}
              role={aviso.ok ? 'status' : 'alert'}
            >
              {aviso.texto}
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

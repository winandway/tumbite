import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { usePermisos } from './permisosPanel';

/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026) — todos los países. En Configuración: hasta cuántos
 * minutos después de terminar cuenta un viaje, pedido o ruta como «en curso» para una emergencia (de
 * eso dependen la sirena, la franja roja y los SMS). Vale desde la siguiente emergencia.
 */
type Estado = { minutos: number; min: number; max: number; deFabrica: number };

const T = {
  es: {
    titulo: 'Emergencias: qué cuenta como en curso',
    ayuda:
      'Cuando alguien toca «emergencia», la sirena y los avisos salen si tiene un viaje, pedido o ruta en curso, o si lo terminó hace estos minutos o menos. Si no, el caso entra a la lista sin sonar. Los 30 de fábrica son decisión de Divoox, no un estándar publicado.',
    casilla: 'Minutos después de terminar',
    rango: (e: Estado) => `De ${e.min} a ${e.max} minutos. De fábrica: ${e.deFabrica}.`,
    guardar: 'Guardar',
    guardado: 'Guardado. Vale desde la siguiente emergencia.',
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    falla: 'No se pudo guardar. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Emergencies: what counts as in progress',
    ayuda:
      'When someone presses “emergency”, the siren and the alerts go out if they have a ride, order or route in progress, or finished it this many minutes ago or less. Otherwise the case goes to the list without ringing. The default of 30 is Divoox’s own decision, not a published standard.',
    casilla: 'Minutes after finishing',
    rango: (e: Estado) => `From ${e.min} to ${e.max} minutes. Default: ${e.deFabrica}.`,
    guardar: 'Save',
    guardado: 'Saved. It applies from the next emergency.',
    sinPermiso: 'Only people with settings permission can change it.',
    falla: 'Could not save it. Try again.',
  },
};

const RUTA = '/datos/admin/emergencia-en-curso';
const VACIO = { minutos: '' };

export function EmergenciaEnCurso({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const puede = usePermisos().puedeVer('config.editar');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const b = useBorrador<{ minutos: string }>({
    formulario: 'emergencia-en-curso',
    inicial: VACIO,
    almacen: almacenNavegador,
  });
  const { cargarBase, cargar: cargarGuardado, cambiar } = b;

  const cargar = useCallback(() => {
    pedir<Estado>('GET', RUTA)
      .then((e) => {
        setEstado(e);
        cargarBase({ minutos: String(e.minutos) });
      })
      .catch((e: unknown) =>
        setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla }),
      );
  }, [cargarBase, t.falla]);
  useEffect(cargar, [cargar]);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!estado) return;
    const n = Number(b.valores.minutos);
    if (!Number.isInteger(n) || n < estado.min || n > estado.max) {
      setAviso({ ok: false, texto: t.rango(estado) });
      return;
    }
    setAviso(null);
    setEnviando(true);
    try {
      const r = await pedir<{ minutos: number }>('PUT', RUTA, { minutos: n });
      cargarGuardado({ minutos: String(r.minutos) });
      setAviso({ ok: true, texto: t.guardado });
    } catch (x) {
      setAviso({ ok: false, texto: x instanceof ErrorApi ? x.message : t.falla });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section
      className="tarjeta-form"
      aria-labelledby="emergencia-en-curso-titulo"
      data-testid="emergencia-en-curso"
    >
      <h2 id="emergencia-en-curso-titulo">
        {t.titulo}
        <AyudaAqui guia="panic-case-step-by-step" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {estado ? (
        <form onSubmit={(e) => void guardar(e)} noValidate>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <label className="campo">
            <span>{t.casilla}</span>
            <input
              type="number"
              inputMode="numeric"
              min={estado.min}
              max={estado.max}
              step={1}
              value={b.valores.minutos}
              disabled={!puede || enviando}
              onChange={(e) => cambiar('minutos', e.target.value)}
              style={{ maxWidth: 110 }}
            />
          </label>
          <p className="suave">{t.rango(estado)}</p>
          {puede ? (
            <button type="submit" className="boton" disabled={enviando}>
              {t.guardar}
            </button>
          ) : (
            <p className="suave">{t.sinPermiso}</p>
          )}
        </form>
      ) : null}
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

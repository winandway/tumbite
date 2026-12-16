import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { usePermisos } from './permisosPanel';

/**
 * C-TURNO-REPARTO (F0-2, 16 dic 2026) — todos los países. «Orden del reparto» en Configuración: el
 * interruptor que decide cómo se reparten los viajes y los pedidos que esperan conductor. Encendido,
 * por turnos entre ciudades; apagado, por orden de llegada, como antes. Vale en la siguiente
 * vuelta, sin publicar nada.
 */
const T = {
  es: {
    titulo: 'Orden del reparto',
    ayuda:
      'Cómo se reparten los viajes y los pedidos de Comida que esperan conductor. Encendido: cada ciudad tiene su turno, el viaje que se acaba de pedir y el conductor que se libera se buscan primero, y quien espera desde antes elige conductor primero. Apagado: se reparten por orden de llegada, como antes. El cambio vale en la siguiente vuelta, en segundos.',
    encendido: 'Por turnos entre ciudades (recomendado)',
    apagado: 'Por orden de llegada (como antes)',
    cambio: (f: string) => `Último cambio: ${f}`,
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    guardadoEncendido: 'Encendido. La siguiente vuelta ya reparte por turnos.',
    guardadoApagado: 'Apagado. La siguiente vuelta reparte por orden de llegada, como antes.',
    falla: 'No se pudo cambiar. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Dispatch order',
    ayuda:
      'How rides and Food orders waiting for a driver are handed out. On: every city gets its turn, the ride just requested and the driver who just became free are matched first, and whoever has waited longest picks a driver first. Off: they are handed out by arrival order, as before. The change applies on the next round, within seconds.',
    encendido: 'By turns across cities (recommended)',
    apagado: 'By arrival order (as before)',
    cambio: (f: string) => `Last change: ${f}`,
    sinPermiso: 'Only people with settings permission can change it.',
    guardadoEncendido: 'On. The next round already dispatches by turns.',
    guardadoApagado: 'Off. The next round dispatches by arrival order, as before.',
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

export function RepartoTurnos({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [estado, setEstado] = useState<{ encendido: boolean; actualizadoEn: string | null } | null>(
    null,
  );
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const cargar = useCallback(() => {
    pedir<{ encendido: boolean; actualizadoEn: string | null }>(
      'GET',
      '/datos/admin/reparto-turnos',
    )
      .then(setEstado)
      .catch((e: unknown) =>
        setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla }),
      );
  }, [t.falla]);
  useEffect(cargar, [cargar]);

  async function cambiar(encendido: boolean) {
    setEnviando(true);
    setAviso(null);
    try {
      await pedir('PUT', '/datos/admin/reparto-turnos', { encendido });
      setAviso({ ok: true, texto: encendido ? t.guardadoEncendido : t.guardadoApagado });
      cargar();
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section
      className="tarjeta-form"
      aria-labelledby="reparto-turnos-titulo"
      data-testid="reparto-turnos"
    >
      <h2 id="reparto-turnos-titulo">
        {t.titulo}
        <AyudaAqui guia="dispatch-order" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {estado ? (
        <>
          <label className="casilla-fila">
            <input
              type="checkbox"
              role="switch"
              checked={estado.encendido}
              disabled={!puede || enviando}
              title={puede ? undefined : t.sinPermiso}
              aria-label={t.titulo}
              onChange={(e) => void cambiar(e.target.checked)}
              data-testid="reparto-turnos-interruptor"
            />{' '}
            {estado.encendido ? t.encendido : t.apagado}
          </label>
          {estado.actualizadoEn ? (
            <p className="suave">{t.cambio(cuando(estado.actualizadoEn, idioma))}</p>
          ) : null}
          {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
        </>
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

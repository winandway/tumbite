import { useCallback, useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { pedir } from './api';
import { fechaSuper } from './horario';

/**
 * C-ROBOT-IDENTIDAD (30 nov 2026, roadmap 0.5): Verificaciones → Configuración. El robot aprueba la
 * identidad SOLO cuando todo está en verde (la misma regla de «Aprobar en verde»), con lo ya guardado
 * y sin IA. Aquí se enciende, se le pone el tope por hora y se ve la muestra del día para revisarla.
 */
const T = {
  es: {
    titulo: 'Robot de verificación',
    detalle:
      'Aprueba solo la identidad que está toda en verde: las fotos comprobadas, la cara igual a la del documento y nada que no cuadre con lo que escribió. Nunca aprueba a alguien bloqueado o con un regalo en revisión. Corre al llegar cada verificación y cada hora.',
    encendido: 'Encendido',
    topeHora: 'Máximo de aprobaciones por hora',
    muestraDia: 'Tamaño de la muestra del día',
    guardar: 'Guardar',
    guardado: (n: number) => (n ? `Guardado. Aprobó ${n} que estaban en verde.` : 'Guardado.'),
    ultimaHora: 'Última hora',
    dia: 'Últimas 24 horas',
    muestra: 'Muestra del día para revisar',
    muestraAyuda:
      'Mira estas fichas: si alguna no debió pasar, quita su aprobación en su ficha y apaga el robot.',
    sinMuestra: 'Todavía no aprobó a nadie en las últimas 24 horas.',
    verFicha: 'Ver ficha',
    error: 'No se pudo cargar el robot.',
  },
  en: {
    titulo: 'Verification robot',
    detalle:
      'It only approves identities that are fully green: checked photos, a face that matches the ID and nothing that contradicts what they typed. It never approves someone blocked or with a gift under review. It runs as each verification arrives and every hour.',
    encendido: 'On',
    topeHora: 'Maximum approvals per hour',
    muestraDia: 'Size of the daily sample',
    guardar: 'Save',
    guardado: (n: number) => (n ? `Saved. It approved ${n} that were green.` : 'Saved.'),
    ultimaHora: 'Last hour',
    dia: 'Last 24 hours',
    muestra: 'Today’s sample to review',
    muestraAyuda:
      'Check these profiles: if any shouldn’t have passed, remove its approval in its profile and turn the robot off.',
    sinMuestra: 'It hasn’t approved anyone in the last 24 hours.',
    verFicha: 'See profile',
    error: 'The robot couldn’t be loaded.',
  },
};

type Datos = {
  config: { activo: boolean; topeHora: number; muestraDia: number };
  aprobadas24h: number;
  aprobadasUltimaHora: number;
  muestra: { id: string; nombre: string; aprobada: string; ciudad: string | null }[];
};

export function RobotIdentidad({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [d, setD] = useState<Datos | null>(null);
  const [activo, setActivo] = useState(false);
  const [topeHora, setTopeHora] = useState('20');
  const [muestraDia, setMuestraDia] = useState('5');
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const x = await pedir<Partial<Datos>>('GET', '/datos/admin/robot-identidad');
      // Una respuesta incompleta (servidor de antes) no rompe la pantalla: valores de fábrica.
      const r: Datos = {
        config: x.config ?? { activo: false, topeHora: 20, muestraDia: 5 },
        aprobadas24h: Number(x.aprobadas24h ?? 0),
        aprobadasUltimaHora: Number(x.aprobadasUltimaHora ?? 0),
        muestra: Array.isArray(x.muestra) ? x.muestra : [],
      };
      setD(r);
      setActivo(r.config.activo);
      setTopeHora(String(r.config.topeHora));
      setMuestraDia(String(r.config.muestraDia));
      setError('');
    } catch {
      setError(t.error);
    }
  }, [t.error]);
  useEffect(() => {
    const x = setTimeout(() => void cargar(), 0);
    return () => clearTimeout(x);
  }, [cargar]);

  async function guardar() {
    setOcupado(true);
    setAviso('');
    setError('');
    try {
      const r = await pedir<{ aprobadas: number }>('PUT', '/datos/admin/robot-identidad', {
        activo,
        topeHora: Number(topeHora),
        muestraDia: Number(muestraDia),
      });
      setAviso(t.guardado(r.aprobadas));
      await cargar();
    } catch (x) {
      setError(x instanceof Error ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="robot-identidad" data-testid="robot-identidad">
      <h2>{t.titulo}</h2>
      <p className="suave">{t.detalle}</p>
      <label className="fila-check">
        <input
          type="checkbox"
          checked={activo}
          onChange={(e) => setActivo(e.target.checked)}
          data-testid="robot-encendido"
        />{' '}
        {t.encendido}
      </label>
      <div className="fila-botones">
        <label>
          {t.topeHora}{' '}
          <input
            type="number"
            min={1}
            max={200}
            value={topeHora}
            onChange={(e) => setTopeHora(e.target.value)}
            data-testid="robot-tope"
          />
        </label>
        <label>
          {t.muestraDia}{' '}
          <input
            type="number"
            min={1}
            max={50}
            value={muestraDia}
            onChange={(e) => setMuestraDia(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="boton chico"
          disabled={ocupado}
          onClick={() => void guardar()}
          data-testid="robot-guardar"
        >
          {t.guardar}
        </button>
      </div>
      {aviso ? (
        <p className="texto-exito" role="status">
          {aviso}
        </p>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {d ? (
        <>
          <p>
            {t.ultimaHora}: <strong>{d.aprobadasUltimaHora}</strong> · {t.dia}:{' '}
            <strong>{d.aprobadas24h}</strong>
          </p>
          <h3>{t.muestra}</h3>
          {d.muestra.length ? (
            <>
              <p className="pista">{t.muestraAyuda}</p>
              <ul className="robot-muestra" data-testid="robot-muestra">
                {d.muestra.map((m) => (
                  <li key={m.id}>
                    <strong>{m.nombre}</strong>
                    {m.ciudad ? ` · ${m.ciudad}` : ''} · {fechaSuper(m.aprobada, idioma)}{' '}
                    <Enlace a={`${base}/verifications/${m.id}`}>{t.verFicha}</Enlace>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="suave">{t.sinMuestra}</p>
          )}
        </>
      ) : null}
    </div>
  );
}

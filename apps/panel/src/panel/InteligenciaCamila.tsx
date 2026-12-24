import { useState } from 'react';
import { pedir } from './api';
const modos = {
  observacion: ['Observación', 'Observe'],
  piloto: ['Piloto del 10 %', '10% pilot'],
  activo: ['Activo', 'Live'],
  pausa: ['Pausa', 'Paused'],
};
const grupos = new Map([
  ['ausencia', ['Ausencia declarada', 'Reported absence']],
  ['tecnico', ['Revisión técnica', 'Technical review']],
  ['demanda', ['Demanda de viajes', 'Ride demand']],
  ['inactividad', ['Inactividad', 'Inactive']],
  ['inicio', ['Primera conexión', 'First connection']],
  ['revision', ['Atención personal', 'Personal assistance']],
]);
export const grupoCamila = (g: string, en: boolean) => grupos.get(g)?.at(en ? 1 : 0) ?? g;
export type MotorCamila = {
  modo: keyof typeof modos;
  fecha: string;
  vueltas: number;
  procesando: number;
  datos: {
    mensajes: number;
    humanas: number;
    usos: number;
    activas: number;
    confirmadas: number;
    fallidas: number;
    canales: { canal: string; n: number }[];
    incidentes: { tema: string; n: number }[];
    temas: {
      tema: string;
      ruta: string;
      exitos: number;
      avances?: number;
      fallos: number;
      apta: boolean;
      personas: number;
    }[];
  };
  conteos: {
    tickets: { abiertos: number; vencidos: number; libres: number };
    casos: { abiertos: number; vencidos: number };
    grupos: Record<string, number>;
  };
};
export function InteligenciaCamila({
  m,
  en,
  recargar,
}: {
  m: MotorCamila;
  en: boolean;
  recargar: (s: string) => void;
}) {
  const [modo, elegir] = useState(m.modo);
  const [error, avisar] = useState('');
  const [ocupado, esperar] = useState(false);
  const t = (es: string, ingles: string) => (en ? ingles : es);
  const d = m.datos;
  const nombres = new Map([
    ['drivers/get-started', t('Registro de conductor', 'Driver registration')],
    ['drivers/driver-notifications', t('Notificaciones', 'Notifications')],
    ['drivers/online-for-several-services', t('Cómo conectarse', 'Going online')],
  ]);
  const indicadores = [
    [m.conteos.tickets.abiertos, 'Tickets', 'Tickets'],
    [m.conteos.tickets.libres, 'Sin asignar', 'Unassigned'],
    [m.conteos.tickets.vencidos, 'Tickets sin actividad en 24 h', 'Tickets inactive for 24h'],
    [m.conteos.casos.vencidos, 'Casos de más de 24 h', 'Cases over 24h'],
    [d.mensajes, 'Mensajes analizados', 'Messages analyzed'],
    [d.humanas, 'Respuestas del equipo', 'Team replies'],
    [d.activas, 'Guías aptas', 'Eligible guides'],
    [d.usos, 'Usos del aprendizaje', 'Learned replies'],
    [d.confirmadas, 'Éxitos confirmados', 'Confirmed successes'],
    [d.fallidas, 'Fallos detectados', 'Detected failures'],
  ] as const;
  return (
    <section
      className="flex-tarjeta"
      aria-label="Camila 2.0"
      style={{ marginBottom: 20, overflowWrap: 'anywhere' }}
    >
      <h3>Camila 2.0 · {modos[m.modo].at(en ? 1 : 0)}</h3>
      <p className="pista">
        {m.fecha
          ? t('Último análisis completo', 'Last full analysis') +
            ' · ' +
            new Date(m.fecha).toLocaleString(en ? 'en-US' : 'es-US')
          : t('Primer análisis pendiente', 'First analysis pending')}{' '}
        · {m.procesando} {t('en proceso', 'in progress')}
      </p>
      <dl
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(min(130px,100%),1fr))',
          gap: 12,
        }}
      >
        {indicadores.map(([n, es, ingles]) => (
          <div key={es} style={{ borderTop: '1px solid #ddd', paddingTop: 8 }}>
            <dt className="pista">{t(es, ingles)}</dt>
            <dd style={{ margin: 0, fontWeight: 700, fontSize: 24 }}>{n}</dd>
          </div>
        ))}
      </dl>
      <p>{d.canales.map((c) => c.canal + ' · ' + c.n).join('   ')}</p>
      <h4>{t('Cuentas que necesitan atención', 'Accounts needing attention')}</h4>
      {Object.entries(m.conteos.grupos).map(([k, n]) => (
        <div key={k}>
          {grupoCamila(k, en)} · <strong>{n}</strong>
        </div>
      ))}
      <h4>{t('Resultados por guía', 'Guide results')}</h4>
      <p className="pista">
        {t(
          'Cada guía necesita tres cuentas distintas. Un avance en 48 horas indica progreso. Solo una confirmación expresa acredita una solución. Un fallo suspende la recomendación.',
          'Each guide needs three distinct accounts. Progress within 48 hours is tracked separately from explicit confirmations. One failure suspends the recommendation.',
        )}
      </p>
      {!d.temas.length && (
        <p>{t('Aún no hay evidencia suficiente.', 'Not enough evidence yet.')}</p>
      )}
      {d.temas.map((e) => (
        <p key={e.tema + e.ruta}>
          <strong>{e.apta ? t('Apta', 'Eligible') : t('Revisar', 'Review')}</strong> ·{' '}
          <a href={'https://divoox.com' + (en ? '' : '/es') + '/docs/' + e.ruta}>
            {nombres.get(e.ruta) ?? e.ruta}
          </a>{' '}
          ·{' '}
          {e.avances ? (
            <>
              {e.avances}{' '}
              {e.tema === 'avisos'
                ? t('primeros registros de dispositivo', 'first device registrations')
                : e.tema === 'conectar'
                  ? t('primeras ofertas generadas', 'first offers generated')
                  : t('primeras cargas de licencia', 'first license uploads')}{' '}
              ·{' '}
            </>
          ) : null}
          {e.exitos} {t('confirmaciones', 'confirmations')} · {e.fallos} {t('fallos', 'failures')}
        </p>
      ))}
      {d.incidentes
        .filter((i) => i.n >= 5)
        .map((i) => (
          <p key={i.tema}>
            {t('Consultas repetidas en 24 h', 'Repeated questions in 24h')} · {i.tema} ({i.n})
          </p>
        ))}
      <p className="pista">
        {t(
          'Observación solo analiza. El piloto activa la prioridad automática para tickets vencidos y ofrece guías aprendidas al 10 % de las cuentas elegibles. Pausa detiene ambas funciones.',
          'Observe only analyzes. The pilot prioritizes overdue tickets and offers learned guides to 10% of eligible accounts. Pause stops both features.',
        )}
      </p>
      <div className="fila-botones">
        <select
          aria-label={t('Modo de Camila', 'Camila mode')}
          value={modo}
          onChange={(e) => elegir(e.target.value as typeof modo)}
        >
          {Object.entries(modos).map(([k, v]) => (
            <option
              key={k}
              value={k}
              disabled={
                (k === 'activo' && m.modo !== 'piloto' && m.modo !== 'activo') ||
                (!m.vueltas && k === 'piloto')
              }
            >
              {v.at(en ? 1 : 0)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="boton secundario"
          disabled={ocupado || modo === m.modo}
          onClick={async () => {
            esperar(true);
            avisar('');
            try {
              await pedir('PUT', '/datos/admin/camila/aprendizaje/modo', { modo });
              recargar(t('Modo actualizado', 'Mode updated'));
            } catch {
              avisar(
                t(
                  'No se pudo cambiar el modo. Revisa tus permisos y vuelve a cargar.',
                  'Could not change mode. Check your permissions and reload.',
                ),
              );
            } finally {
              esperar(false);
            }
          }}
        >
          {t('Guardar modo', 'Save mode')}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

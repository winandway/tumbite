import { useContext, useState, useEffect, useCallback } from 'react';
import { AvisoBorrador } from './AvisoBorrador';
import { SesionArmazon } from './armazon/Armazon';
import { almacenNavegador, useBorrador, type Idioma } from '@tumbite/compartido';
import { api } from './api';
import { usePermisos } from './permisosPanel';

type Zona = { id: string; nombre: string; pais: string; tz: string };
type Registro = {
  id: string;
  zona: string | null;
  pais: string;
  tz: string;
  porcentaje: number;
  autor: string;
  cancelo: string | null;
  inicio: number;
  fin: number;
  cancelada: number | null;
  cantidad: number;
};
type Datos = { puedeProgramar?: boolean; zonas: Zona[]; historial: Registro[]; ahora: number };
export function TarifasEspeciales({
  idioma,
  nacional = false,
}: {
  idioma: Idioma;
  nacional?: boolean;
}) {
  const permisos = usePermisos();
  const es = idioma === 'es';
  const t = (a: string, b: string) => (es ? a : b);
  const ruta = '/datos/' + (nacional ? 'admin' : 'gerente-zona') + '/tarifas-especiales';
  const [abierto, abrir] = useState(false);
  const [datos, setDatos] = useState<Datos>();
  const [error, fallo] = useState('');
  const [aviso, avisar] = useState('');
  const cuenta = useContext(SesionArmazon).usuario?.id;
  const b = useBorrador({
    formulario: nacional ? 'especial-nacional' : 'especial-zona',
    cuenta,
    almacen: almacenNavegador,
    inicial: { destino: '', pct: '', desde: '', hasta: '', base: '' },
  });
  const { pct, desde, hasta, base } = b.valores;
  const [ahora, inmediato] = useState(false);
  const [ocupado, ocupar] = useState(false);
  const cargar = useCallback(async () => {
    try {
      const d = await api.pedir<Datos>('GET', ruta);
      setDatos(d);
      fallo('');
    } catch (e) {
      fallo(String(e));
      setDatos(undefined);
    }
  }, [ruta]);
  useEffect(() => {
    if (!abierto) return;
    const reloj = window.setInterval(() => void cargar(), 60000);
    return () => window.clearInterval(reloj);
  }, [abierto, cargar]);
  if (
    nacional &&
    (!permisos.puedeVer('viajes.tarifas_especiales') || !permisos.puedeVer('viajes.ver'))
  )
    return null;
  const zonas = datos?.zonas ?? [];
  const destino = b.valores.destino || (!nacional && zonas.length === 1 ? zonas[0]!.id : '');
  const aplicar = zonas.filter((z) => (nacional ? z.pais : z.id) === destino);
  const paises = new Intl.DisplayNames([es ? 'es' : 'en'], { type: 'region' });
  const opciones = new Map(
    zonas.map((z) => (nacional ? [z.pais, paises.of(z.pais) ?? z.pais] : [z.id, z.nombre])),
  );
  const alcance = opciones.get(destino);
  const dinero = (n: number) =>
    new Intl.NumberFormat(es ? 'es-VE' : 'en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n / 100);
  const antes = Math.round(Number(base) * 100);
  const despues = antes + Math.round((antes * Number(pct)) / 100);
  const hora = (n: number, tz: string) =>
    new Date(n).toLocaleString(es ? 'es-VE' : 'en-US', {
      timeZone: tz,
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  async function enviar(r?: Registro) {
    if (ocupado || (!r && (!alcance || datos?.puedeProgramar !== true))) return;
    const mensaje = r
      ? t(
          '¿Cancelar esta tarifa y volver al cálculo habitual?',
          'Cancel this fare and restore standard pricing?',
        ) +
        ' ' +
        (r.zona ?? r.pais) +
        ' +' +
        r.porcentaje +
        '% · ' +
        hora(r.inicio, r.tz)
      : t('¿Confirmas el aumento en ', 'Confirm increase in ') +
        alcance +
        ' (' +
        aplicar.length +
        t(' zonas) +', ' zones) +') +
        pct +
        '% · ' +
        (ahora ? t('Ahora', 'Now') : desde) +
        ' → ' +
        hasta +
        ' · ' +
        t('hora local de cada ciudad', 'local time in each city');
    if (!window.confirm(mensaje)) return;
    ocupar(true);
    fallo('');
    avisar('');
    try {
      await api.pedir(
        'POST',
        ruta + (r ? '/cancelar' : ''),
        r
          ? { id: r.id }
          : {
              ...(nacional ? { pais: destino } : { zona: destino }),
              porcentaje: Number(pct),
              ...(!ahora ? { desde } : {}),
              hasta,
            },
      );
      if (!r) {
        await b.limpiar();
        inmediato(false);
      }
      avisar(
        r
          ? t('Tarifa cancelada.', 'Fare canceled.')
          : t('Tarifa guardada. Revisa el historial.', 'Fare saved. Check the history.'),
      );
      await cargar();
    } catch (e) {
      fallo(e instanceof Error ? e.message : String(e));
    } finally {
      ocupar(false);
    }
  }
  return (
    <details
      className="tarjeta-form"
      onToggle={(e) => {
        abrir(e.currentTarget.open);
        if (e.currentTarget.open) void cargar();
      }}
    >
      <summary style={{ fontWeight: 700, cursor: 'pointer', fontSize: 18 }}>
        {t('Tarifas especiales', 'Special fares')}
      </summary>
      {error && (
        <p role="alert">
          {error}{' '}
          <button type="button" onClick={() => void cargar()}>
            {t('Actualizar', 'Refresh')}
          </button>
        </p>
      )}
      {aviso && <p role="status">{aviso}</p>}
      {datos && (
        <>
          <p>
            {t(
              'El aumento sustituye los recargos por noche, madrugada y demanda. Al finalizar, vuelve el cálculo habitual.',
              'This increase replaces nighttime, late-night and demand surcharges. Standard pricing resumes automatically.',
            )}
          </p>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => {
              inmediato(false);
              void b.empezarDeNuevo();
            }}
          />
          <form
            style={{
              display: 'grid',
              gap: 12,
              gridTemplateColumns: 'minmax(0,1fr)',
              maxWidth: 560,
            }}
            onSubmit={(e) => {
              e.preventDefault();
              void enviar();
            }}
          >
            <label className="campo">
              {nacional ? t('País completo', 'Entire country') : t('Ciudad', 'City')}
              <select
                required
                value={alcance ? destino : ''}
                onChange={(e) => b.cambiar('destino', e.target.value)}
              >
                <option value="">{t('Selecciona', 'Select')}</option>
                {[...opciones].map(([id, n]) => (
                  <option key={id} value={id}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            {aplicar.length > 0 && (
              <small>
                {t('Hora local de cada ciudad', 'Local time in each city')} ·{' '}
                {[...new Set(aplicar.map((z) => z.tz))].join(', ')}
              </small>
            )}
            <label className="campo">
              {t('Aumento (%)', 'Increase (%)')}
              <input
                type="number"
                min="1"
                max="100"
                required
                value={pct}
                onChange={(e) => {
                  b.cambiar('destino', destino);
                  b.cambiar('pct', e.target.value);
                }}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={ahora}
                onChange={(e) => inmediato(e.target.checked)}
              />{' '}
              {t('Empezar ahora', 'Start now')}
            </label>
            {!ahora && (
              <label className="campo">
                {t('Inicio', 'Start')}
                <input
                  style={{ minWidth: 0, width: '100%' }}
                  type="datetime-local"
                  required
                  value={desde}
                  onChange={(e) => {
                    b.cambiar('destino', destino);
                    b.cambiar('desde', e.target.value);
                  }}
                />
              </label>
            )}
            <label className="campo">
              {t('Fin automático', 'Automatic end')}
              <input
                style={{ minWidth: 0, width: '100%' }}
                type="datetime-local"
                required
                value={hasta}
                onChange={(e) => {
                  b.cambiar('destino', destino);
                  b.cambiar('hasta', e.target.value);
                }}
              />
            </label>
            <div style={{ background: '#f5f5f5', borderRadius: 12, padding: 14 }}>
              <label className="campo">
                {t('Simular con un precio base', 'Preview a base fare')}
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={base}
                  onChange={(e) => {
                    b.cambiar('destino', destino);
                    b.cambiar('base', e.target.value);
                  }}
                />
              </label>
              {antes > 0 && Number(pct) > 0 && Number(pct) <= 100 && (
                <output style={{ fontSize: 21, fontWeight: 700 }}>
                  {dinero(antes)} → {dinero(despues)}
                </output>
              )}
              <small style={{ display: 'block' }}>
                {t(
                  'Solo el viaje, antes de cargos adicionales.',
                  'Ride only, before additional fees.',
                )}
              </small>
            </div>
            {datos.puedeProgramar !== true && (
              <p role="status">
                {t(
                  'La programación de aumentos está desactivada. Puedes simular precios y consultar el historial.',
                  'Fare increases are disabled. You can preview prices and view the history.',
                )}
              </p>
            )}
            <button
              className="boton"
              disabled={ocupado || !alcance || datos.puedeProgramar !== true}
            >
              {ahora
                ? t('Activar ahora', 'Activate now')
                : t('Programar aumento', 'Schedule increase')}
            </button>
          </form>
          <h3>{t('Programación e historial', 'Schedule and history')}</h3>
          {!datos.historial.length && (
            <p>{t('Sin aumentos activos ni programados.', 'No active or scheduled increases.')}</p>
          )}
          {datos.historial.map((r) => {
            const pendiente = !r.cancelada && r.fin > datos.ahora;
            return (
              <article key={r.id + r.tz} style={{ borderTop: '1px solid #ddd', paddingBlock: 14 }}>
                <b>
                  {zonas.find((z) => z.id === r.zona)?.nombre ?? r.pais} · +{r.porcentaje}% ·{' '}
                  {r.cancelada
                    ? t('Cancelada', 'Canceled')
                    : !pendiente
                      ? t('Finalizada', 'Ended')
                      : r.inicio > datos.ahora
                        ? t('Programada', 'Scheduled')
                        : t('Activa', 'Active')}
                </b>
                <p>
                  {hora(r.inicio, r.tz)} → {hora(r.fin, r.tz)} · {r.tz}
                </p>
                <p>
                  {t('Autorizó', 'Approved by')} {r.autor}
                  {r.cancelada
                    ? ' · ' +
                      t('Canceló', 'Canceled by') +
                      ' ' +
                      r.cancelo +
                      ' · ' +
                      hora(r.cancelada, r.tz)
                    : ''}
                </p>
                {pendiente && (nacional || r.zona) && (
                  <button
                    type="button"
                    className="boton"
                    disabled={ocupado}
                    onClick={() => void enviar(r)}
                  >
                    {!r.zona
                      ? t('Cancelar en todo el país', 'Cancel nationwide')
                      : r.inicio > datos.ahora
                        ? t('Cancelar programación', 'Cancel schedule')
                        : t('Volver al precio normal', 'Restore standard pricing')}
                  </button>
                )}
              </article>
            );
          })}
        </>
      )}
    </details>
  );
}

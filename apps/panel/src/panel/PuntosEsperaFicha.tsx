import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma, formatearMonto, relojEspera } from '@tumbite/compartido';
import { pedir } from './api';
import { fechaSuper } from './horario';

/**
 * C-ESPERA-PUNTOS (13 dic 2026, Richard por Gerencia). En la ficha del cliente: cuántos puntos de espera
 * tiene, cuánto valen, lo ganado y lo usado, y cada movimiento (viaje, minutos esperados, puntos). Solo
 * lee `GET /datos/admin/clientes/:id/puntos-espera`; el libro es inmutable y nadie lo edita a mano.
 */
type Movimiento = {
  id: string;
  operacionId: string | null;
  tipo: 'ganados' | 'usados' | 'devueltos';
  puntos: number;
  segundos: number | null;
  montoCentavos: number;
  motivo: string;
  creadoEn: string;
};
type Respuesta = {
  saldo: number;
  valorCentavos: number;
  ganados: number;
  usados: number;
  movimientos: Movimiento[];
};

const T = {
  es: {
    titulo: 'Puntos de espera',
    saldo: 'Puntos disponibles',
    valor: 'Valen',
    ganados: 'Ganados en total',
    usados: 'Usados en total',
    vacio: 'Todavía no tiene movimientos de puntos.',
    regla:
      'Gana puntos por esperar al conductor según la promoción de su ciudad (Configuración → «Espera con puntos»), solo si el viaje termina. Cada punto guarda el valor con que se ganó y pagan solo el Servicio Divoox.',
    fecha: 'Fecha',
    tipo: 'Movimiento',
    puntos: 'Puntos',
    espera: 'Esperó',
    monto: 'Monto',
    viaje: 'Viaje',
    tipos: {
      ganados: 'Ganados por esperar',
      usados: 'Usados en el servicio',
      devueltos: 'Devueltos (viaje no hecho)',
    },
  },
  en: {
    titulo: 'Wait points',
    saldo: 'Points available',
    valor: 'Worth',
    ganados: 'Earned in total',
    usados: 'Used in total',
    vacio: 'No point activity yet.',
    regla:
      'Earns points for waiting for the driver under their city’s promotion (Settings → “Wait points”), only if the ride is completed. Each point keeps the value it was earned with, and points only pay the Divoox service fee.',
    fecha: 'Date',
    tipo: 'Activity',
    puntos: 'Points',
    espera: 'Waited',
    monto: 'Amount',
    viaje: 'Ride',
    tipos: {
      ganados: 'Earned by waiting',
      usados: 'Used on the service fee',
      devueltos: 'Returned (ride not completed)',
    },
  },
};

export function PuntosEsperaFicha({ id, idioma }: { id: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [x, setX] = useState<Respuesta | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    pedir<Respuesta>('GET', `/datos/admin/clientes/${encodeURIComponent(id)}/puntos-espera`)
      // Siempre números enteros y una lista, aunque la respuesta venga incompleta.
      .then((d) =>
        setX({
          saldo: Number(d?.saldo) || 0,
          valorCentavos: Math.round(Number(d?.valorCentavos) || 0),
          ganados: Number(d?.ganados) || 0,
          usados: Number(d?.usados) || 0,
          movimientos: Array.isArray(d?.movimientos) ? d.movimientos : [],
        }),
      )
      .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : String(e)));
  }, [id]);
  return (
    <div className="tarjeta-form" data-testid="ficha-puntos-espera">
      <h2>{t.titulo}</h2>
      {!x ? (
        <p role={error ? 'alert' : 'status'}>{error || '…'}</p>
      ) : (
        <>
          <ul className="super-tarjetas">
            <li className="super-tarjeta">
              <span>{t.saldo}</span>
              <strong data-testid="puntos-espera-saldo">{x.saldo}</strong>
            </li>
            <li className="super-tarjeta">
              <span>{t.valor}</span>
              <strong>{formatearMonto(x.valorCentavos, 'USD', idioma)}</strong>
            </li>
            <li className="super-tarjeta">
              <span>{t.ganados}</span>
              <strong>{x.ganados}</strong>
            </li>
            <li className="super-tarjeta">
              <span>{t.usados}</span>
              <strong>{x.usados}</strong>
            </li>
          </ul>
          <p className="ayuda">{t.regla}</p>
          {x.movimientos.length === 0 ? (
            <p>{t.vacio}</p>
          ) : (
            <div className="tabla-scroll">
              <table className="tabla" data-testid="puntos-espera-movimientos">
                <thead>
                  <tr>
                    <th>{t.fecha}</th>
                    <th>{t.tipo}</th>
                    <th>{t.puntos}</th>
                    <th>{t.espera}</th>
                    <th>{t.monto}</th>
                    <th>{t.viaje}</th>
                  </tr>
                </thead>
                <tbody>
                  {x.movimientos.map((m) => (
                    <tr key={m.id}>
                      <td>{fechaSuper(m.creadoEn, idioma)}</td>
                      <td>{t.tipos[m.tipo]}</td>
                      <td>{m.puntos > 0 ? `+${m.puntos}` : m.puntos}</td>
                      <td>{m.segundos == null ? '—' : relojEspera(m.segundos)}</td>
                      <td>
                        {m.montoCentavos > 0 ? formatearMonto(m.montoCentavos, 'USD', idioma) : '—'}
                      </td>
                      <td>{m.operacionId ? m.operacionId.slice(0, 8) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

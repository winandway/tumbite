import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { AvisoBorrador } from './AvisoBorrador';
import { CampoFecha } from './CampoFecha';

/**
 * C-CORTE-BONO-RUTA en el panel (9 dic 2026, emergencia; orden de Richard por Gerencia) — todos los
 * países. Dentro de «Regalos automáticos» (Configuración): la fecha de corte de la bienvenida de
 * clientes y el vencimiento de su saldo. Todo el equipo las ve; solo el DUEÑO las cambia, con motivo,
 * y cada cambio queda en la auditoría con su nombre (lo decide el servidor, no esta pantalla).
 */
type Cortes = {
  finClientes: { valor: string | null; efectivo: string | null; actualizadoEn: string | null };
  saldoVence: { valor: string | null; actualizadoEn: string | null };
  dueno: boolean;
};

const T = {
  es: {
    titulo: 'Corte de la bienvenida de clientes',
    nota: 'Las cuentas creadas desde esta fecha ya no reciben la bienvenida. Vacía la fecha para que la reciban todas las nuevas, dentro del cupo de cada ciudad.',
    finClientes: 'Fecha de corte (día UTC)',
    horaFin: 'Hora del corte (UTC)',
    saldoVence: 'El saldo de bienvenida vence (día UTC)',
    horaVence: 'Hora en que vence (UTC)',
    quitar: 'Quitar la fecha',
    sinCorte: 'Sin corte: todas las cuentas nuevas la reciben',
    noVence: 'No vence por fecha',
    rige: 'Rige ahora',
    motivo: 'Motivo del cambio',
    guardar: 'Guardar',
    guardado: 'Guardado. Quedó en la auditoría con tu nombre.',
    soloDueno: 'Solo el dueño de Divoox cambia estas fechas.',
    cargando: 'Cargando…',
  },
  en: {
    titulo: 'New customer welcome cutoff',
    nota: 'Accounts created from this date on no longer get the welcome credit. Clear the date so every new account gets it, within each city’s quota.',
    finClientes: 'Cutoff date (UTC day)',
    horaFin: 'Cutoff time (UTC)',
    saldoVence: 'Welcome credit expires (UTC day)',
    horaVence: 'Expiry time (UTC)',
    quitar: 'Remove the date',
    sinCorte: 'No cutoff: every new account gets it',
    noVence: 'Does not expire by date',
    rige: 'In effect now',
    motivo: 'Reason for the change',
    guardar: 'Save',
    guardado: 'Saved. It’s in the audit log with your name.',
    soloDueno: 'Only the Divoox owner can change these dates.',
    cargando: 'Loading…',
  },
};

/** Lo guardado es «día hora» en UTC; las casillas piden el día y la hora por separado. */
const partes = (valor: string | null): [string, string] => {
  const [dia = '', hora = ''] = (valor ?? '').split(' ');
  return [dia, hora];
};
const juntar = (dia: string, hora: string) =>
  dia ? `${dia} ${(hora || '00:00:00').padEnd(8, ':00')}` : '';

export function CorteBienvenida({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [cortes, setCortes] = useState<Cortes | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const b = useBorrador({
    formulario: 'corte-bienvenida',
    cuenta: 'superadmin',
    inicial: { finDia: '', finHora: '', venceDia: '', venceHora: '', motivo: '' },
    almacen: almacenNavegador,
  });
  const v = b.valores;
  useEffect(() => {
    let vivo = true;
    pedir<Cortes>('GET', '/datos/admin/saldo-regalos/corte-bono')
      .then((d) => vivo && setCortes(d))
      .catch((x: unknown) => vivo && setError(x instanceof ErrorApi ? x.message : String(x)));
    return () => {
      vivo = false;
    };
  }, []);
  // Lo guardado sale en las casillas mientras no haya un borrador propio.
  useEffect(() => {
    if (!cortes || b.recuperado) return;
    const [finDia, finHora] = partes(cortes.finClientes.valor);
    const [venceDia, venceHora] = partes(cortes.saldoVence.valor);
    b.cambiar('finDia', finDia);
    b.cambiar('finHora', finHora);
    b.cambiar('venceDia', venceDia);
    b.cambiar('venceHora', venceHora);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al llegar lo guardado
  }, [cortes]);

  async function guardar(clave: 'fin_clientes' | 'saldo_vence', valor: string) {
    setError('');
    setOk('');
    try {
      const d = await pedir<Omit<Cortes, 'dueno'>>('PUT', '/datos/admin/saldo-regalos/corte-bono', {
        clave,
        valor,
        motivo: v.motivo.trim(),
      });
      setCortes((c) => (c ? { ...c, ...d } : c));
      b.cambiar('motivo', '');
      const [dia, hora] = partes(valor);
      b.cambiar(clave === 'fin_clientes' ? 'finDia' : 'venceDia', dia);
      b.cambiar(clave === 'fin_clientes' ? 'finHora' : 'venceHora', hora);
      setOk(t.guardado);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  return (
    <div className="flex-tarjeta" data-testid="corte-bienvenida">
      <h3>{t.titulo}</h3>
      <p className="ficha-nota">{t.nota}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
      {!cortes ? (
        <p className="pista">{t.cargando}</p>
      ) : (
        <>
          <p className="pista" data-testid="corte-rige">
            {t.rige}: {cortes.finClientes.efectivo ?? t.sinCorte} · {t.saldoVence}:{' '}
            {cortes.saldoVence.valor || t.noVence}
          </p>
          {cortes.dueno ? (
            <form className="formulario" noValidate onSubmit={(e) => e.preventDefault()}>
              <AvisoBorrador
                visible={b.recuperado}
                idioma={idioma}
                empezar={() => void b.empezarDeNuevo()}
              />
              <label className="campo">
                {t.motivo}
                <input
                  value={v.motivo}
                  onChange={(e) => b.cambiar('motivo', e.target.value)}
                  data-testid="corte-motivo"
                />
              </label>
              <div className="fila-campos" data-testid="corte-fin-clientes">
                <CampoFecha
                  etiqueta={t.finClientes}
                  valor={v.finDia}
                  cambiar={(iso) => b.cambiar('finDia', iso)}
                  idioma={idioma}
                />
                <label className="campo">
                  {t.horaFin}
                  <input
                    type="time"
                    step={1}
                    value={v.finHora}
                    onChange={(e) => b.cambiar('finHora', e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="boton"
                  onClick={() => void guardar('fin_clientes', juntar(v.finDia, v.finHora))}
                  data-testid="corte-guardar-fin"
                >
                  {t.guardar}
                </button>
                <button
                  type="button"
                  className="boton secundario"
                  onClick={() => void guardar('fin_clientes', '')}
                  data-testid="corte-quitar-fin"
                >
                  {t.quitar}
                </button>
              </div>
              <div className="fila-campos" data-testid="corte-saldo-vence">
                <CampoFecha
                  etiqueta={t.saldoVence}
                  valor={v.venceDia}
                  cambiar={(iso) => b.cambiar('venceDia', iso)}
                  idioma={idioma}
                />
                <label className="campo">
                  {t.horaVence}
                  <input
                    type="time"
                    step={1}
                    value={v.venceHora}
                    onChange={(e) => b.cambiar('venceHora', e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="boton"
                  onClick={() => void guardar('saldo_vence', juntar(v.venceDia, v.venceHora))}
                  data-testid="corte-guardar-vence"
                >
                  {t.guardar}
                </button>
                <button
                  type="button"
                  className="boton secundario"
                  onClick={() => void guardar('saldo_vence', '')}
                  data-testid="corte-quitar-vence"
                >
                  {t.quitar}
                </button>
              </div>
            </form>
          ) : (
            <p className="pista" data-testid="corte-solo-dueno">
              {t.soloDueno}
            </p>
          )}
        </>
      )}
    </div>
  );
}

import { useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import {
  PARRAFO_AVISO_BS,
  PARRAFO_SIN_NEGATIVO,
  textosCajaSinNegativo,
} from './textosCajaSinNegativo';

/**
 * C-CAJA-SIN-NEGATIVO (9 dic 2026, orden de Richard) — Venezuela. En la ficha de la caja del Gerente:
 * lo que Divoox les debe a los conductores de su zona (billeteras y retiros esperando) frente al fondo
 * en bolívares que le queda, en rojo si no alcanza, y «Avisarme cuando el fondo baje de» en bolívares.
 */
export type DeudaZona = {
  conductores: number;
  enBilleteras: number;
  retirosPendientes: number;
  montoRetiros: number;
  total: number;
  totalBs: number | null;
  tasa: number | null;
  fondoQueQueda: number;
  alcanza: boolean | null;
  lista: {
    conductorId: string;
    nombre: string;
    enBilletera: number;
    retiroPendiente: number;
    total: number;
  }[];
};

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

export function DeudaZonaGerente({
  agenteId,
  deuda,
  umbral,
  umbralEnBs,
  idioma,
  alGuardar,
}: {
  agenteId: string;
  deuda: DeudaZona;
  umbral: number | null;
  umbralEnBs: boolean;
  idioma: Idioma;
  alGuardar: () => void;
}) {
  const t = textosCajaSinNegativo(idioma);
  const usd = (c: number) => formatearMonto(c, 'USD', idioma);
  const bs = (c: number) => formatearMonto(c, 'VES', idioma);
  // C-BORRADOR: lo escrito no se pierde si se cierra la ficha antes de guardar.
  const b = useBorrador({
    formulario: 'caja-aviso-bs',
    cuenta: agenteId,
    inicial: { aviso: umbralEnBs && umbral != null ? String(umbral / 100) : '' },
    almacen: almacenNavegador,
  });
  const aviso = b.valores.aviso;
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function guardarAviso(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setOk('');
    const limpio = aviso.trim().replace(/\./g, '').replace(',', '.');
    const n = limpio ? Math.round(Number(limpio) * 100) : null;
    if (n != null && (!Number.isFinite(n) || n < 0)) {
      setError(
        idioma === 'es'
          ? 'Escribe un monto válido en bolívares.'
          : 'Enter a valid amount in bolívares.',
      );
      return;
    }
    setEnviando(true);
    try {
      await pedir('PUT', `/datos/admin/agentes/${agenteId}/aviso-fondo-bs`, { bolivares: n });
      b.cargar({ aviso });
      setOk(t.guardado);
      alGuardar();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }
  const falta = deuda.totalBs == null ? 0 : deuda.totalBs - deuda.fondoQueQueda;
  return (
    <div className="flex-tarjeta" data-testid="caja-gerente-deuda">
      <h4>
        {t.deudaTitulo}{' '}
        <AyudaAqui guia="divoox-agents" parrafo={PARRAFO_SIN_NEGATIVO} idioma={idioma} />
      </h4>
      <div className="caja-dos">
        <div className="caja-dos-tarjeta" data-testid="caja-gerente-se-debe">
          <span>{t.seDebe}</span>
          <strong>{deuda.totalBs == null ? usd(deuda.total) : bs(deuda.totalBs)}</strong>
          <small>{usd(deuda.total)}</small>
          <small>{t.deudaConductores(deuda.conductores)}</small>
          <small>
            {t.deudaBilleteras}: {usd(deuda.enBilleteras)}
          </small>
          <small>
            {t.deudaRetiros(deuda.retirosPendientes)}: {usd(deuda.montoRetiros)}
          </small>
        </div>
        <div
          className={`caja-dos-tarjeta${deuda.alcanza === false ? ' bajo' : ''}`}
          data-testid="caja-gerente-fondo-queda"
        >
          <span>{t.fondoQueda}</span>
          <strong>{bs(deuda.fondoQueQueda)}</strong>
        </div>
      </div>
      {deuda.alcanza === false ? (
        <p className="error-general" role="alert" data-testid="caja-gerente-no-alcanza">
          {t.noAlcanza(bs(falta))}
        </p>
      ) : deuda.alcanza ? (
        <p className="texto-exito">{t.alcanza}</p>
      ) : (
        <p className="pista">{t.sinTasa}</p>
      )}
      {deuda.lista.length === 0 ? (
        <p className="pista">{t.sinDeuda}</p>
      ) : (
        <div className="tabla-ancha">
          <table
            className="tabla"
            aria-label={t.deudaTitulo}
            data-testid="caja-gerente-deuda-lista"
          >
            <thead>
              <tr>
                <th>{t.colConductor}</th>
                <th>{t.colBilletera}</th>
                <th>{t.colRetiro}</th>
                <th>{t.colTotal}</th>
              </tr>
            </thead>
            <tbody>
              {deuda.lista.map((c) => (
                <tr key={c.conductorId}>
                  <td>{c.nombre}</td>
                  <td>{usd(c.enBilletera)}</td>
                  <td>{c.retiroPendiente ? usd(c.retiroPendiente) : '—'}</td>
                  <td>
                    <strong>{usd(c.total)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <form className="formulario" noValidate onSubmit={guardarAviso}>
        <AvisoBorrador
          visible={b.recuperado}
          idioma={idioma}
          empezar={() => void b.empezarDeNuevo()}
        />
        <label className="campo">
          <span>
            {t.avisoBs}{' '}
            <AyudaAqui guia="divoox-agents" parrafo={PARRAFO_AVISO_BS} idioma={idioma} />
          </span>
          <input
            type="text"
            inputMode="decimal"
            value={aviso}
            data-testid="caja-gerente-aviso-bs"
            onChange={(e) => b.cambiar('aviso', e.target.value)}
          />
          <small className="pista">{t.avisoBsPista}</small>
        </label>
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
        <div className="fila-botones">
          <button type="submit" className="boton" disabled={enviando}>
            {t.guardar}
          </button>
        </div>
      </form>
    </div>
  );
}

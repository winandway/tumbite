import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { type Idioma, formatearMonto } from '@tumbite/compartido';
import { pedir } from './api';
import { Dialogo } from './SuperRezagados';

/**
 * C-PROMO-PASADA-A-SALDO (12 dic 2026, Gerencia) — todos los países. Lo que el equipo y el Gerente de
 * Zona ven del dinero de un conductor, con la misma explicación que ve él en Driver: cuánto se le debe
 * en efectivo y cuánto ganó en carreras pagadas con promoción que ya está en su saldo para comisiones
 * (eso no se le debe). Una sola pieza para la ficha del superadmin y la tarjeta del equipo del Gerente.
 */
export type DineroConductor = {
  moneda: string;
  debemosEfectivo: number;
  conPromocion: number;
  pasadoASaldo: number;
};

export const TEXTOS_DINERO_CONDUCTOR = {
  es: {
    titulo: 'Dinero del conductor',
    debemos: 'Le debemos en efectivo',
    conPromocion: 'Ganado en carreras pagadas con promoción',
    pasado: 'De eso, ya está en su saldo para comisiones',
    regla:
      'Lo que pasó a su saldo no se le debe en efectivo: salió de lo que podía retirar y lo usa para pagar las comisiones de sus carreras. En su app se llama «Pagado con promoción: pasado a tu saldo para comisiones». Si su app es vieja, lo ve como «Ajuste»: pídele que la actualice.',
    nada: 'No tiene dinero por cobrar ni carreras pagadas con promoción.',
  },
  en: {
    titulo: 'Driver’s money',
    debemos: 'We owe them in cash',
    conPromocion: 'Earned on trips paid with a promotion',
    pasado: 'Of that, already in their balance for commissions',
    regla:
      'What moved to their balance is not owed in cash: it left what they could withdraw and they use it to pay the commissions on their trips. In their app it reads “Paid with a promotion: moved to your balance for commissions.” If their app is old, it shows as “Adjustment”: ask them to update it.',
    nada: 'No money to collect and no trips paid with a promotion.',
  },
};

/** Los renglones, sin pedir nada (la tarjeta del equipo ya trae el dato). */
export function DineroConductorLinea({
  dinero,
  idioma,
  compacto = false,
}: {
  dinero: DineroConductor;
  idioma: Idioma;
  /** En la tarjeta del equipo: sin título y sin nada que mostrar si todo está en cero. */
  compacto?: boolean;
}) {
  const t = idioma === 'en' ? TEXTOS_DINERO_CONDUCTOR.en : TEXTOS_DINERO_CONDUCTOR.es;
  const monto = (c: number) => formatearMonto(c, dinero.moneda, idioma);
  const vacio = dinero.debemosEfectivo === 0 && dinero.conPromocion === 0;
  if (vacio && compacto) return null;
  return (
    <div className="dinero-conductor" data-testid="dinero-conductor">
      {compacto ? null : <h2>{t.titulo}</h2>}
      <p>
        {t.debemos}: <strong data-testid="debemos-efectivo">{monto(dinero.debemosEfectivo)}</strong>
      </p>
      {vacio ? <p className="pista">{t.nada}</p> : null}
      {dinero.conPromocion > 0 ? (
        <p>
          {t.conPromocion}: <strong>{monto(dinero.conPromocion)}</strong>
        </p>
      ) : null}
      {dinero.pasadoASaldo > 0 ? (
        <>
          <p>
            {t.pasado}: <strong>{monto(dinero.pasadoASaldo)}</strong>
          </p>
          <p className="pista">{t.regla}</p>
        </>
      ) : null}
    </div>
  );
}

export type TraspasoASaldo = {
  id: string;
  monto: number;
  moneda: string;
  fecha: string;
  devueltoEn: string | null;
};

const T_DEVOLVER = {
  es: {
    titulo: 'Lo que pasó a su saldo',
    ayuda:
      'Por excepción, el equipo puede devolver un traspaso de su saldo a sus ganancias para que lo retire. Se hace una sola vez por traspaso y solo si su saldo alcanza.',
    pasado: (monto: string, fecha: ReactNode) => (
      <>
        {monto} pasados a su saldo el {fecha}
      </>
    ),
    devuelto: (fecha: ReactNode) => <>Devuelto a sus ganancias el {fecha}</>,
    boton: (monto: string) => `Devolver ${monto} a sus ganancias`,
    confirmar: (monto: string, nombre: string) =>
      `Vas a sacar ${monto} del saldo para comisiones de ${nombre} y dejarlos en sus ganancias, listos para retirar. No se puede repetir ni deshacer desde aquí.`,
    motivo: 'Motivo (queda en el registro)',
    motivoCorto: 'Escribe el motivo, con al menos diez letras.',
    si: (monto: string, nombre: string) => `Sí, devolver ${monto} a ${nombre}`,
    cancelar: 'Cancelar',
    hecho: (monto: string) => `Listo: ${monto} volvieron a sus ganancias.`,
    error: 'No se pudo devolver. No se movió nada.',
    elConductor: 'este conductor',
  },
  en: {
    titulo: 'What moved to their balance',
    ayuda:
      'As an exception, the team can move a transfer back from their balance to their earnings so they can withdraw it. Once per transfer, and only if their balance covers it.',
    pasado: (monto: string, fecha: ReactNode) => (
      <>
        {monto} moved to their balance on {fecha}
      </>
    ),
    devuelto: (fecha: ReactNode) => <>Moved back to their earnings on {fecha}</>,
    boton: (monto: string) => `Move ${monto} back to their earnings`,
    confirmar: (monto: string, nombre: string) =>
      `You are about to take ${monto} out of ${nombre}’s balance for commissions and put it in their earnings, ready to withdraw. It cannot be repeated or undone from here.`,
    motivo: 'Reason (kept on record)',
    motivoCorto: 'Write the reason, at least ten letters.',
    si: (monto: string, nombre: string) => `Yes, move ${monto} back to ${nombre}`,
    cancelar: 'Cancel',
    hecho: (monto: string) => `Done: ${monto} is back in their earnings.`,
    error: 'It could not be moved back. Nothing changed.',
    elConductor: 'this driver',
  },
};

/** En la ficha del conductor del superadmin: lo pide, lo muestra y deja devolver un traspaso. */
export function DineroConductorFicha({
  id,
  idioma,
  nombre,
}: {
  id: string;
  idioma: Idioma;
  nombre?: string;
}) {
  const t = idioma === 'en' ? T_DEVOLVER.en : T_DEVOLVER.es;
  const [dinero, setDinero] = useState<DineroConductor | null>(null);
  const [traspasos, setTraspasos] = useState<TraspasoASaldo[]>([]);
  const [elegido, setElegido] = useState<TraspasoASaldo | null>(null);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error: boolean } | null>(null);
  const ruta = `/datos/admin/repartidores/${encodeURIComponent(id)}`;
  const cargar = useCallback(
    () =>
      pedir<{ dinero: DineroConductor; traspasos?: TraspasoASaldo[] }>('GET', `${ruta}/dinero`)
        .then((r) => {
          setDinero(r.dinero);
          setTraspasos(r.traspasos ?? []);
        })
        .catch(() => undefined),
    [ruta],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);
  const cerrar = useCallback(() => {
    setElegido(null);
    setMotivo('');
  }, []);
  if (!dinero) return null;
  const monto = (c: number, moneda: string) => formatearMonto(c, moneda, idioma);
  // La fecha va en su propio pedazo que no se parte en dos renglones (a 375 px salía «2026-12-» y «12»).
  const fecha = (f: string) => <span className="sin-cortar">{f.slice(0, 10)}</span>;
  const quien = nombre || t.elConductor;
  async function devolver(tr: TraspasoASaldo) {
    if (motivo.trim().length < 10) {
      setAviso({ texto: t.motivoCorto, error: true });
      return;
    }
    setOcupado(true);
    try {
      await pedir(
        'POST',
        `/datos/admin/conductores-ciudad/${encodeURIComponent(id)}/devolver-a-ganancias`,
        {
          cargaId: tr.id,
          motivo: motivo.trim(),
        },
      );
      setAviso({ texto: t.hecho(monto(tr.monto, tr.moneda)), error: false });
      cerrar();
      await cargar();
    } catch (e) {
      setAviso({ texto: e instanceof Error && e.message ? e.message : t.error, error: true });
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="tarjeta-form">
      <DineroConductorLinea dinero={dinero} idioma={idioma} />
      {traspasos.length > 0 ? (
        <div data-testid="traspasos-a-saldo">
          <h3>{t.titulo}</h3>
          <p className="pista">{t.ayuda}</p>
          <ul className="super-lista">
            {traspasos.map((tr) => (
              <li key={tr.id} data-testid={`traspaso-${tr.id}`}>
                <span className="traspaso-texto">
                  {t.pasado(monto(tr.monto, tr.moneda), fecha(tr.fecha))}
                </span>
                {tr.devueltoEn ? (
                  <span className="suave traspaso-texto">{t.devuelto(fecha(tr.devueltoEn))}</span>
                ) : (
                  <button
                    type="button"
                    className="boton secundario"
                    onClick={() => {
                      setAviso(null);
                      setElegido(tr);
                    }}
                  >
                    {t.boton(monto(tr.monto, tr.moneda))}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {aviso && !elegido ? (
        <p className={aviso.error ? 'error' : 'exito'} role="status">
          {aviso.texto}
        </p>
      ) : null}
      {elegido ? (
        <Dialogo
          titulo={t.boton(monto(elegido.monto, elegido.moneda))}
          alCerrar={cerrar}
          testId="devolver-a-ganancias"
        >
          <p>{t.confirmar(monto(elegido.monto, elegido.moneda), quien)}</p>
          <label>
            {t.motivo}
            <textarea
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              rows={3}
              maxLength={300}
            />
          </label>
          {aviso?.error ? (
            <p className="error" role="alert">
              {aviso.texto}
            </p>
          ) : null}
          <div className="acciones">
            <button type="button" className="boton secundario" onClick={cerrar} disabled={ocupado}>
              {t.cancelar}
            </button>
            <button
              type="button"
              className="boton"
              disabled={ocupado}
              onClick={() => void devolver(elegido)}
            >
              {t.si(monto(elegido.monto, elegido.moneda), quien)}
            </button>
          </div>
        </Dialogo>
      ) : null}
    </div>
  );
}

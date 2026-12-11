import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { pedir } from './api';

/**
 * C-CREDITO-CONDUCTOR (8 dic 2026, Richard): en «Saldo de conductores», el límite de crédito de la
 * ciudad (Divoox presta la COMISIÓN de las carreras hasta ese monto; de fábrica 10 USD; 0 lo apaga) y
 * quién debe y cuánto. La misma lista, sin el límite, la ve el Gerente de Zona de su zona.
 */
const T = {
  es: {
    titulo: 'Crédito para comisiones',
    ayuda:
      'Si a un conductor no le alcanza el saldo para la comisión de una carrera, Divoox se la presta hasta este límite. Primero se cobra de su saldo, después de sus ganancias y al final del crédito. Sus ganancias nuevas pagan primero la deuda. No aplica a quien tiene un retiro pendiente o alertas de fraude, y nunca se retira.',
    limite: 'Límite por conductor',
    deFabrica: 'Valor de fábrica',
    guardar: 'Guardar el límite',
    guardado: 'Límite guardado.',
    apagado: 'Con 0 el crédito queda apagado en esta ciudad.',
    deben: 'Quién debe',
    nadie: 'Nadie debe en esta ciudad.',
    nombre: 'Conductor',
    debe: 'Debe',
    ganancias: 'Ganancias en la app',
    alLimite: 'Al límite',
    total: (n: number, m: string) =>
      `${n} ${n === 1 ? 'conductor debe' : 'conductores deben'} ${m}`,
  },
  en: {
    titulo: 'Credit for fees',
    ayuda:
      'If a driver’s balance doesn’t cover a ride’s fee, Divoox lends it up to this limit. It comes from their balance first, then their earnings, and last from credit. New earnings pay the debt first. It doesn’t apply to drivers with a pending withdrawal or fraud alerts, and it’s never withdrawable.',
    limite: 'Limit per driver',
    deFabrica: 'Default value',
    guardar: 'Save the limit',
    guardado: 'Limit saved.',
    apagado: 'With 0, credit is off in this city.',
    deben: 'Who owes',
    nadie: 'No one owes in this city.',
    nombre: 'Driver',
    debe: 'Owes',
    ganancias: 'Earnings in the app',
    alLimite: 'At the limit',
    total: (n: number, m: string) => `${n} ${n === 1 ? 'driver owes' : 'drivers owe'} ${m}`,
  },
};

export type Deudor = {
  conductorId: string;
  nombre: string;
  telefono: string | null;
  zonaId: string;
  ciudad: string;
  moneda: string;
  debe: number;
  limite: number;
  ganancias: number;
};
type Ciudad = {
  zonaId: string;
  ciudad: string;
  moneda: string;
  limite: number;
  deFabrica: boolean;
};

/** La tabla de quién debe (superadmin y Gerente de Zona). */
export function TablaDeudores({ deudores, idioma }: { deudores: Deudor[]; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  if (!deudores.length) return <p className="pista">{t.nadie}</p>;
  const moneda = deudores[0]?.moneda ?? 'USD';
  const dinero = (c: number, m = moneda) => formatearMonto(c, m, idioma);
  const total = deudores.reduce((s, d) => s + d.debe, 0);
  return (
    <>
      <p data-testid="credito-total">{t.total(deudores.length, dinero(total))}</p>
      <div className="tabla-ancha">
        <table className="tabla" aria-label={t.deben} data-testid="credito-deudores">
          <thead>
            <tr>
              <th>{t.nombre}</th>
              <th>{t.debe}</th>
              <th>{t.ganancias}</th>
            </tr>
          </thead>
          <tbody>
            {deudores.map((d) => (
              <tr key={d.conductorId}>
                <td>
                  {d.nombre}
                  {d.limite > 0 && d.debe >= d.limite ? (
                    <small className="pista"> · {t.alLimite}</small>
                  ) : null}
                </td>
                <td>
                  <strong>{dinero(d.debe, d.moneda)}</strong>
                </td>
                <td>{dinero(d.ganancias, d.moneda)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function CreditoConductores({ zonaId, idioma }: { zonaId: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<{ ciudades: Ciudad[]; deudores: Deudor[] } | null>(null);
  // Lo escrito en la casilla no se pierde si se cierra la pestaña (useBorrador, como todo formulario).
  const b = useBorrador({
    formulario: `credito-conductores-${zonaId}`,
    cuenta: 'superadmin',
    inicial: { limite: '' },
    almacen: almacenNavegador,
  });
  const valor = b.valores.limite;
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    pedir<{ ciudades: Ciudad[]; deudores: Deudor[] }>('GET', '/datos/admin/credito-conductores')
      .then((d) => {
        if (!vivo) return;
        const limpio = { ciudades: d.ciudades ?? [], deudores: d.deudores ?? [] };
        setDatos(limpio);
        const c = limpio.ciudades.find((x) => x.zonaId === zonaId);
        if (c && !b.recuperado) b.cambiar('limite', String(c.limite / 100));
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar de ciudad o al guardar
  }, [zonaId, vuelta]);
  const ciudad = datos?.ciudades.find((x) => x.zonaId === zonaId) ?? null;
  const moneda = ciudad?.moneda ?? 'USD';
  const deudores = (datos?.deudores ?? []).filter((d) => d.zonaId === zonaId);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setOk('');
    try {
      const limite = Math.round(Number(valor.replace(',', '.') || 0) * 100);
      await pedir('PUT', `/datos/admin/credito-conductores/${zonaId}`, { limite });
      await b.limpiar();
      setOk(t.guardado);
      setVuelta((n) => n + 1);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  return (
    <div className="flex-tarjeta" data-testid="saldo-credito">
      <h3>{t.titulo}</h3>
      <p className="pista">{t.ayuda}</p>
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
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <form className="formulario" noValidate onSubmit={(e) => void guardar(e)}>
        <label className="campo">
          {t.limite} ({moneda})
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="1"
            value={valor}
            data-testid="credito-limite"
            onChange={(e) => b.cambiar('limite', e.target.value)}
          />
        </label>
        {ciudad?.deFabrica ? <p className="pista">{t.deFabrica}</p> : null}
        <p className="pista">{t.apagado}</p>
        <button type="submit" className="boton" data-testid="credito-guardar">
          {t.guardar}
        </button>
      </form>
      <h3>{t.deben}</h3>
      <TablaDeudores deudores={deudores} idioma={idioma} />
    </div>
  );
}

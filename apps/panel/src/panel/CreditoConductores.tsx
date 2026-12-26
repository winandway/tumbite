import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  type MotivoCreditoApagado,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  nombreSenal,
  textoMotivoCredito,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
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
      'Si a un conductor no le alcanza el saldo para la comisión de una carrera, Divoox se la presta hasta este límite. Primero se cobra de su saldo, después de sus ganancias y al final del crédito. Sus ganancias nuevas pagan primero la deuda. No aplica a quien tiene un retiro pendiente o una señal grave de fraude, y nunca se retira. Los avisos normales de un viaje no lo apagan.',
    apagados: 'Crédito apagado',
    apagadosAyuda:
      'Conductores de esta ciudad que hoy no tienen crédito, y por qué. Los avisos normales de un viaje («Llegué» lejos, el pasajero se bajó antes, un paso sin señal) quedan anotados y no apagan el crédito.',
    nadieApagado: 'Nadie tiene el crédito apagado en esta ciudad.',
    motivo: 'Por qué',
    vuelve: 'Vuelve',
    avisos: 'Avisos anotados',
    alResolver: 'Al resolverse',
    noAntes: (f: string) => `Al resolverse, y no antes del ${f}`,
    devolucion: (n: number, m: number, f: string) =>
      `El ${f} se le devolvió el crédito a ${n} ${n === 1 ? 'conductor que lo tenía' : 'conductores que lo tenían'} apagado solo por avisos normales. ${m} ${m === 1 ? 'siguió apagado' : 'siguieron apagados'} por otro motivo.`,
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
      'If a driver’s balance doesn’t cover a ride’s fee, Divoox lends it up to this limit. It comes from their balance first, then their earnings, and last from credit. New earnings pay the debt first. It doesn’t apply to drivers with a pending withdrawal or a serious fraud flag, and it’s never withdrawable. Routine ride notices don’t turn it off.',
    apagados: 'Credit turned off',
    apagadosAyuda:
      'Drivers in this city with no credit today, and why. Routine ride notices (“Arrived” far away, the rider got off early, a step saved offline) are logged and don’t turn credit off.',
    nadieApagado: 'No one has credit turned off in this city.',
    motivo: 'Why',
    vuelve: 'Comes back',
    avisos: 'Logged notices',
    alResolver: 'Once resolved',
    noAntes: (f: string) => `Once resolved, and not before ${f}`,
    devolucion: (n: number, m: number, f: string) =>
      `On ${f}, credit was restored to ${n} ${n === 1 ? 'driver who had' : 'drivers who had'} it off only because of routine notices. ${m} stayed off for another reason.`,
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
/** C-CREDITO-SOLO-GRAVES: un conductor con el crédito apagado y sus motivos. */
export type Apagado = {
  conductorId: string;
  nombre: string;
  zonaId?: string;
  motivos: MotivoCreditoApagado[];
  senales: string[];
  hasta: string | null;
  avisos: number;
};

/** `AAAA-MM-DD HH:MM:SS` (UTC) o ISO, como fecha corta en el idioma del panel. */
function fechaCorta(utc: string, idioma: Idioma) {
  const d = new Date(utc.includes('T') ? utc : `${utc.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime())
    ? utc
    : d.toLocaleDateString(idioma === 'en' ? 'en-US' : 'es', { day: 'numeric', month: 'short' });
}

/**
 * C-CREDITO-SOLO-GRAVES (26 dic 2026): quién tiene el crédito apagado y por qué (superadmin y Gerente
 * de Zona). Solo informa: aquí no se decide nada, cada freno se resuelve en su propia bandeja.
 */
export function TablaApagados({ apagados, idioma }: { apagados: Apagado[]; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  if (!apagados.length) return <p className="pista">{t.nadieApagado}</p>;
  return (
    <div className="tabla-ancha">
      <table className="tabla" aria-label={t.apagados} data-testid="credito-apagados">
        <thead>
          <tr>
            <th>{t.nombre}</th>
            <th>{t.motivo}</th>
            <th>{t.vuelve}</th>
            <th>{t.avisos}</th>
          </tr>
        </thead>
        <tbody>
          {apagados.map((a) => (
            <tr key={a.conductorId} data-testid={`credito-apagado-${a.conductorId}`}>
              <td>{a.nombre}</td>
              <td>
                {a.motivos.map((m) => (
                  <div key={m}>
                    {textoMotivoCredito(m, idioma)}
                    {m === 'senal_grave' && a.senales.length ? (
                      <small className="pista">
                        {' '}
                        {a.senales.map((s) => nombreSenal(s, idioma)).join(' · ')}
                      </small>
                    ) : null}
                  </div>
                ))}
              </td>
              <td>
                {a.motivos.includes('senal_grave') && a.hasta
                  ? a.motivos.length === 1
                    ? fechaCorta(a.hasta, idioma)
                    : t.noAntes(fechaCorta(a.hasta, idioma))
                  : t.alResolver}
              </td>
              <td>{a.avisos}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Datos = {
  ciudades: Ciudad[];
  deudores: Deudor[];
  apagados: Apagado[];
  devolucion: { fecha: string; devueltos: number; siguen: number } | null;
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
  const [datos, setDatos] = useState<Datos | null>(null);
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
    pedir<Partial<Datos>>('GET', '/datos/admin/credito-conductores')
      .then((d) => {
        if (!vivo) return;
        const limpio: Datos = {
          ciudades: d.ciudades ?? [],
          deudores: d.deudores ?? [],
          apagados: d.apagados ?? [],
          devolucion: d.devolucion ?? null,
        };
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
  const apagados = (datos?.apagados ?? []).filter((a) => a.zonaId === zonaId);
  const devolucion = datos?.devolucion ?? null;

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
      <h3>
        {t.apagados}
        <AyudaAqui guia="driver-credit-turned-off" idioma={idioma} />
      </h3>
      <p className="pista">{t.apagadosAyuda}</p>
      {devolucion && devolucion.devueltos + devolucion.siguen > 0 ? (
        <p className="pista" data-testid="credito-devolucion">
          {t.devolucion(
            devolucion.devueltos,
            devolucion.siguen,
            fechaCorta(devolucion.fecha, idioma),
          )}
        </p>
      ) : null}
      <TablaApagados apagados={apagados} idioma={idioma} />
    </div>
  );
}

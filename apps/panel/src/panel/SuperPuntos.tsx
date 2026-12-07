import { useCallback, useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';

/**
 * C-PUNTOS-POR-COMISION (6 dic 2026): «Puntos y premios» en Rewards. Un punto = 0,10 USD de
 * comisión pagada con el saldo; ocho hitos con nombre, premio y calidad mínima. El equipo ajusta el
 * premio de cada hito, el valor del punto por ciudad y el tope mensual, y enciende el pago a la
 * billetera solo cuando Gerencia confirma los montos.
 */
const T = {
  es: {
    titulo: 'Puntos y premios',
    ayuda:
      'Cada comisión que el conductor paga con su saldo suma puntos: un punto son 0,10 USD de comisión. Al llegar a cada hito cobra su premio una sola vez, si su puntaje de calidad llega al mínimo y si queda tope en su ciudad ese mes.',
    resumen: (n: number, p: string) => `${n} conductores con puntos · ${p} puntos en total`,
    hito: 'Hito',
    puntos: 'Puntos',
    premio: 'Premio (USD)',
    calidad: 'Calidad mínima',
    estados: 'Registrados',
    guardarPremios: 'Guardar premios',
    guardado: 'Guardado.',
    pagos: 'Pago de premios a la billetera',
    pagosApagados:
      'Apagado: los hitos se registran, pero no se paga nada. Se enciende cuando Gerencia confirme los montos.',
    pagosEncendidos:
      'Encendido: los premios ganados se pagan a la billetera pasados 14 días sin reclamo.',
    encender: 'Encender pagos',
    apagar: 'Apagar pagos',
    confirmarEncender:
      '¿Encender el pago de premios? Desde ahora los premios ganados se pagan a la billetera de cada conductor.',
    valor: 'Valor del punto por ciudad',
    valorAyuda:
      'Centavos de comisión por punto. Sin fila: 10 centavos de dólar. «*» vale para todas las ciudades.',
    zona: 'Ciudad',
    moneda: 'Moneda',
    centavos: 'Centavos por punto',
    guardarValor: 'Guardar valor',
    tope: 'Tope mensual de premios por ciudad',
    mes: 'Mes (AAAA-MM)',
    monto: 'Tope (USD)',
    guardarTope: 'Guardar tope',
    usado: 'usado',
    casiAgotado: 'Casi agotado',
    niveles: {
      inicial: 'Sin mínimo',
      plata: 'Plata 63+',
      oro: 'Oro 77+',
      diamante: 'Diamante 85+',
    },
    estado: {
      progreso: 'en progreso',
      sin_presupuesto: 'sin tope',
      condicionado: 'esperan calidad',
      ganado: 'ganados',
      pagado: 'pagados',
      cancelado: 'cancelados',
    },
  },
  en: {
    titulo: 'Points and rewards',
    ayuda:
      'Every commission a driver pays from their balance earns points: one point is USD 0.10 of commission. At each milestone they collect its reward once, if their quality score meets the minimum and their city still has budget that month.',
    resumen: (n: number, p: string) => `${n} drivers with points · ${p} points in total`,
    hito: 'Milestone',
    puntos: 'Points',
    premio: 'Reward (USD)',
    calidad: 'Minimum quality',
    estados: 'Recorded',
    guardarPremios: 'Save rewards',
    guardado: 'Saved.',
    pagos: 'Reward payouts to the wallet',
    pagosApagados:
      'Off: milestones are recorded, but nothing is paid. It is turned on once management confirms the amounts.',
    pagosEncendidos: 'On: earned rewards are paid to the wallet after 14 days with no claim.',
    encender: 'Turn payouts on',
    apagar: 'Turn payouts off',
    confirmarEncender:
      'Turn reward payouts on? From now on, earned rewards are paid to each driver’s wallet.',
    valor: 'Point value by city',
    valorAyuda:
      'Cents of commission per point. With no row: 10 US cents. «*» applies to every city.',
    zona: 'City',
    moneda: 'Currency',
    centavos: 'Cents per point',
    guardarValor: 'Save value',
    tope: 'Monthly reward cap by city',
    mes: 'Month (YYYY-MM)',
    monto: 'Cap (USD)',
    guardarTope: 'Save cap',
    usado: 'used',
    casiAgotado: 'Almost used up',
    niveles: {
      inicial: 'No minimum',
      plata: 'Silver 63+',
      oro: 'Gold 77+',
      diamante: 'Diamond 85+',
    },
    estado: {
      progreso: 'in progress',
      sin_presupuesto: 'no cap',
      condicionado: 'waiting on quality',
      ganado: 'earned',
      pagado: 'paid',
      cancelado: 'canceled',
    },
  },
};

type Nivel = 'inicial' | 'plata' | 'oro' | 'diamante';
type Hito = {
  clave: string;
  puntos: number;
  es: string;
  en: string;
  premioCentavos: number;
  nivelMinimo: Nivel;
};
type Datos = {
  hitos: Hito[];
  valores: { zona: string; moneda: string; centavos: number }[];
  topes: { zona: string; mes: string; tope: number; usado: number; casiAgotado: boolean }[];
  estados: { hito: number; estado: string; n: number; monto: number }[];
  pagosActivos: boolean;
  conductoresConPuntos: number;
  puntosTotales: number;
};

const usd = (c: number) => (c / 100).toLocaleString('en-US', { minimumFractionDigits: 0 });
const mesActual = () => new Date().toISOString().slice(0, 7);

export function SuperPuntos({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [d, setD] = useState<Datos | null>(null);
  const [premios, setPremios] = useState<Record<number, { monto: string; nivel: Nivel }>>({});
  // C-BORRADOR-TODOS: lo escrito en los dos formularios no se pierde al salir.
  const bValor = useBorrador({
    formulario: 'super-puntos-valor',
    inicial: { zona: '*', moneda: 'USD', centavos: '10' },
    almacen: almacenNavegador,
  });
  const bTope = useBorrador({
    formulario: 'super-puntos-tope',
    inicial: { zona: '', mes: mesActual(), monto: '' },
    almacen: almacenNavegador,
  });
  const valor = bValor.valores;
  const tope = bTope.valores;
  const setValor = bValor.setValores;
  const setTope = bTope.setValores;
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const cargar = useCallback(() => {
    pedir<Datos>('GET', '/datos/admin/puntos')
      .then((crudo) => {
        // Una respuesta que no trae los hitos (servidor viejo, error intermedio) no tumba la página de
        // Rewards: se completa con listas vacías y la sección dice lo que hay.
        const r: Datos = {
          hitos: Array.isArray(crudo?.hitos) ? crudo.hitos : [],
          valores: Array.isArray(crudo?.valores) ? crudo.valores : [],
          topes: Array.isArray(crudo?.topes) ? crudo.topes : [],
          estados: Array.isArray(crudo?.estados) ? crudo.estados : [],
          pagosActivos: crudo?.pagosActivos === true,
          conductoresConPuntos: Number(crudo?.conductoresConPuntos ?? 0) || 0,
          puntosTotales: Number(crudo?.puntosTotales ?? 0) || 0,
        };
        setD(r);
        setPremios(
          Object.fromEntries(
            r.hitos.map((h) => [
              h.puntos,
              { monto: String(h.premioCentavos / 100), nivel: h.nivelMinimo },
            ]),
          ),
        );
      })
      .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)));
  }, []);
  useEffect(cargar, [cargar]);

  async function enviar(ruta: string, cuerpo: unknown, alGuardar?: () => unknown) {
    setError('');
    setOk('');
    try {
      await pedir('PUT', ruta, cuerpo);
      setOk(t.guardado);
      void alGuardar?.();
      cargar();
    } catch (x) {
      // Lo escrito se queda en pantalla para corregirlo.
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  const premiosMap = new Map(Object.entries(premios).map(([k, v]) => [Number(k), v]));
  const estadosDe = (hito: number) =>
    (d?.estados ?? [])
      .filter((e) => e.hito === hito)
      .map((e) => `${e.n} ${new Map(Object.entries(t.estado)).get(e.estado) ?? e.estado}`)
      .join(' · ');

  return (
    <section className="tarjeta-form" data-testid="super-puntos">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      {d ? (
        <p className="pista">
          {t.resumen(d.conductoresConPuntos, d.puntosTotales.toLocaleString(idioma))}
        </p>
      ) : null}

      <h3>{t.pagos}</h3>
      <p className={d?.pagosActivos ? 'texto-exito' : 'pista'} data-testid="puntos-pagos">
        {d?.pagosActivos ? t.pagosEncendidos : t.pagosApagados}
      </p>
      {d ? (
        <button
          type="button"
          className={d.pagosActivos ? 'boton secundario' : 'boton'}
          onClick={() => {
            if (!d.pagosActivos && !window.confirm(t.confirmarEncender)) return;
            void enviar('/datos/admin/puntos/pagos', { activos: !d.pagosActivos });
          }}
        >
          {d.pagosActivos ? t.apagar : t.encender}
        </button>
      ) : null}

      <form
        className="formulario"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void enviar('/datos/admin/puntos/premios', {
            premios: (d?.hitos ?? []).map((h) => ({
              hito: h.puntos,
              premioCentavos: Math.round(Number(premiosMap.get(h.puntos)?.monto ?? 0) * 100),
              nivelMinimo: premiosMap.get(h.puntos)?.nivel ?? h.nivelMinimo,
            })),
          });
        }}
      >
        <div className="tabla-scroll">
          <table className="tabla" data-testid="puntos-hitos">
            <thead>
              <tr>
                <th>{t.hito}</th>
                <th>{t.puntos}</th>
                <th>{t.premio}</th>
                <th>{t.calidad}</th>
                <th>{t.estados}</th>
              </tr>
            </thead>
            <tbody>
              {(d?.hitos ?? []).map((h) => {
                const p = premiosMap.get(h.puntos);
                return (
                  <tr key={h.puntos}>
                    <td>
                      <strong>{enIdioma({ es: h.es, en: h.en }, idioma)}</strong>
                    </td>
                    <td>{h.puntos.toLocaleString(idioma)}</td>
                    <td>
                      <input
                        type="number"
                        inputMode="decimal"
                        aria-label={`${t.premio} ${h.es}`}
                        value={p?.monto ?? ''}
                        onChange={(e) =>
                          setPremios({
                            ...premios,
                            [h.puntos]: { nivel: p?.nivel ?? h.nivelMinimo, monto: e.target.value },
                          })
                        }
                      />
                    </td>
                    <td>
                      <select
                        aria-label={`${t.calidad} ${h.es}`}
                        value={p?.nivel ?? h.nivelMinimo}
                        onChange={(e) =>
                          setPremios({
                            ...premios,
                            [h.puntos]: { monto: p?.monto ?? '', nivel: e.target.value as Nivel },
                          })
                        }
                      >
                        {Object.entries(t.niveles).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="pista">{estadosDe(h.puntos)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <button type="submit" className="boton">
          {t.guardarPremios}
        </button>
      </form>

      <h3>{t.tope}</h3>
      <ul className="lista">
        {(d?.topes ?? []).map((x) => (
          <li key={`${x.zona}-${x.mes}`}>
            <div className="lista-texto">
              <strong>
                {x.zona} · {x.mes}
              </strong>
              <span>
                ${usd(x.usado)} {t.usado} / ${usd(x.tope)}
                {x.casiAgotado ? ` · ${t.casiAgotado}` : ''}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <form
        className="formulario"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void enviar(
            '/datos/admin/puntos/tope',
            {
              zona: tope.zona.trim(),
              mes: tope.mes.trim(),
              centavos: Math.round(Number(tope.monto) * 100),
            },
            bTope.limpiar,
          );
        }}
      >
        <label>
          {t.zona}
          <input value={tope.zona} onChange={(e) => setTope({ ...tope, zona: e.target.value })} />
        </label>
        <label>
          {t.mes}
          <input value={tope.mes} onChange={(e) => setTope({ ...tope, mes: e.target.value })} />
        </label>
        <label>
          {t.monto}
          <input
            type="number"
            inputMode="decimal"
            value={tope.monto}
            onChange={(e) => setTope({ ...tope, monto: e.target.value })}
          />
        </label>
        <button type="submit" className="boton">
          {t.guardarTope}
        </button>
      </form>

      <h3>{t.valor}</h3>
      <p className="pista">{t.valorAyuda}</p>
      <ul className="lista">
        {(d?.valores ?? []).map((v) => (
          <li key={`${v.zona}-${v.moneda}`}>
            <div className="lista-texto">
              <strong>
                {v.zona} · {v.moneda}
              </strong>
              <span>{v.centavos}</span>
            </div>
          </li>
        ))}
      </ul>
      <form
        className="formulario"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void enviar(
            '/datos/admin/puntos/valor',
            {
              zona: valor.zona.trim(),
              moneda: valor.moneda.trim().toUpperCase(),
              centavosPorPunto: Number(valor.centavos),
            },
            bValor.limpiar,
          );
        }}
      >
        <label>
          {t.zona}
          <input
            value={valor.zona}
            onChange={(e) => setValor({ ...valor, zona: e.target.value })}
          />
        </label>
        <label>
          {t.moneda}
          <input
            value={valor.moneda}
            onChange={(e) => setValor({ ...valor, moneda: e.target.value })}
          />
        </label>
        <label>
          {t.centavos}
          <input
            type="number"
            inputMode="numeric"
            value={valor.centavos}
            onChange={(e) => setValor({ ...valor, centavos: e.target.value })}
          />
        </label>
        <button type="submit" className="boton">
          {t.guardarValor}
        </button>
      </form>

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
    </section>
  );
}

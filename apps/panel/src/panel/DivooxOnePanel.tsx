import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma, nombrePais } from '@tumbite/compartido';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';
import { AyudaAqui } from './AyudaAqui';

/**
 * C-DIVOOX-ONE (13 dic 2026, roadmap aprobado por Richard) — Configuración del sistema. Divoox One
 * (pedir Moto o Carro hablando o escribiendo) se enciende ciudad por ciudad; al publicar está apagado
 * en todas. Aquí se ve también lo gastado hoy contra el tope fijo de 5 dólares y la medición del
 * piloto. Mirar no escribe; cada interruptor guarda al tocarlo y queda en la auditoría.
 */
type Zona = { id: string; nombre: string; pais: string; encendida: boolean };
type Medida = {
  frases: number;
  tarjetas: number;
  cambiadas: number;
  confirmadas: number;
  viajes: number;
  canceladosOne: number;
  manuales: number;
  canceladosManual: number;
};
type Estado = {
  zonas: Zona[];
  gasto: {
    centavos: number;
    microdolares: number;
    topeCentavos: number;
    llamadas: number;
    llegoAlTope: boolean;
    intentosSinToque: number;
  };
  medicion: { zonas: Record<string, Medida>; viajesSinToque: number };
};

const T = {
  es: {
    titulo: 'Divoox One',
    ayuda:
      'El cliente pide su Moto o su Carro hablando o escribiendo. Divoox One prepara la tarjeta con el precio de siempre y el viaje solo se pide cuando la persona toca «Confirmar viaje». Se enciende por ciudad; el pedido a mano sigue igual.',
    gasto: 'Gasto de hoy',
    gastado: (g: string, t: string, n: number) => `${g} de ${t} · ${n} mensajes al modelo`,
    tope: 'Llegó al tope de hoy: Divoox One está apagado hasta mañana y la app sigue a mano.',
    sinToque: (n: number) =>
      `El modelo intentó pedir ${n} ${n === 1 ? 'viaje' : 'viajes'} sin el toque de la persona hoy. El servidor los negó.`,
    ciudades: 'Ciudades',
    encendida: 'Encendido',
    medicion: 'Medición del piloto (30 días)',
    sinMedicion: 'Todavía no hay frases en ninguna ciudad.',
    col: {
      ciudad: 'Ciudad',
      frases: 'Frases',
      tarjetas: 'Con tarjeta',
      confirmadas: 'Confirmadas',
      cambiadas: 'Cambiadas',
      cancelOne: 'Cancelan (One)',
      cancelMano: 'Cancelan (a mano)',
    },
    viajesSinToque: (n: number) =>
      n === 0
        ? 'Viajes sin el toque de la persona: cero.'
        : `ALERTA: ${n} viajes nacieron sin el toque de la persona. Apaga Divoox One y avisa al equipo técnico.`,
    error: 'No se pudo cargar Divoox One.',
    sinPermiso: 'Tu cargo puede mirar, no cambiar.',
  },
  en: {
    titulo: 'Divoox One',
    ayuda:
      'Customers request their Motorcycle or Car by speaking or typing. Divoox One prepares the card with the usual price, and the ride is only requested when the person taps "Confirm ride". It is turned on by city; requesting by hand stays the same.',
    gasto: 'Spend today',
    gastado: (g: string, t: string, n: number) => `${g} of ${t} · ${n} model messages`,
    tope: 'It reached today’s cap: Divoox One is off until tomorrow and the app keeps working by hand.',
    sinToque: (n: number) =>
      `The model tried to request ${n} ${n === 1 ? 'ride' : 'rides'} without the person’s tap today. The server refused them.`,
    ciudades: 'Cities',
    encendida: 'On',
    medicion: 'Pilot measurement (30 days)',
    sinMedicion: 'No phrases in any city yet.',
    col: {
      ciudad: 'City',
      frases: 'Phrases',
      tarjetas: 'With a card',
      confirmadas: 'Confirmed',
      cambiadas: 'Changed',
      cancelOne: 'Canceled (One)',
      cancelMano: 'Canceled (by hand)',
    },
    viajesSinToque: (n: number) =>
      n === 0
        ? 'Rides without the person’s tap: zero.'
        : `ALERT: ${n} rides were created without the person’s tap. Turn Divoox One off and tell the tech team.`,
    error: 'Divoox One could not be loaded.',
    sinPermiso: 'Your role can look, not change.',
  },
};

/** Dólares desde millonésimas: lo de un día de piloto es de centavos, se ve con sus fracciones. */
const dolares = (micro: number, idioma: Idioma) =>
  new Intl.NumberFormat(idioma === 'en' ? 'en-US' : 'es-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: micro > 0 && micro < 10_000 ? 4 : 2,
  }).format(micro / 1_000_000);
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)} %` : '—');

export function DivooxOnePanel({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [e, setE] = useState<Estado | null>(null);
  const [error, setError] = useState('');
  const [ocupada, setOcupada] = useState('');

  const cargar = useCallback(
    () =>
      pedir<Estado>('GET', '/datos/admin/one')
        .then((d) => {
          setE(d);
          setError('');
        })
        .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : t.error)),
    [t.error],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const cambiar = async (zona: string, encendida: boolean) => {
    setOcupada(zona);
    try {
      await pedir('PUT', '/datos/admin/one', { zonas: { [zona]: encendida } });
      await cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : t.error);
    } finally {
      setOcupada('');
    }
  };

  if (!e)
    return (
      <section className="tarjeta-form" data-testid="divoox-one-panel">
        <h2>
          {t.titulo} <AyudaAqui guia="divoox-one" idioma={idioma} />
        </h2>
        {error ? (
          <p role="alert" className="error">
            {error}
          </p>
        ) : null}
      </section>
    );

  const topeMicro = e.gasto.topeCentavos * 10_000;
  const porcentaje = Math.min(100, Math.round((e.gasto.microdolares / topeMicro) * 100));
  const conMedicion = Object.entries(e.medicion.zonas).filter(([, m]) => m.frases > 0);
  const nombreZona = (id: string) => e.zonas.find((z) => z.id === id)?.nombre ?? (id || '—');
  return (
    <section
      className="tarjeta-form"
      aria-labelledby="divoox-one-titulo"
      data-testid="divoox-one-panel"
    >
      <h2 id="divoox-one-titulo">
        {t.titulo} <AyudaAqui guia="divoox-one" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>

      <h3>{t.gasto}</h3>
      <div
        className="barra-activacion-progreso"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={topeMicro}
        aria-valuenow={e.gasto.microdolares}
        aria-label={t.gasto}
      >
        <span style={{ width: `${porcentaje}%` }} />
      </div>
      <p className="pista" data-testid="divoox-one-gasto">
        {t.gastado(
          dolares(e.gasto.microdolares, idioma),
          dolares(topeMicro, idioma),
          e.gasto.llamadas,
        )}
      </p>
      {e.gasto.llegoAlTope ? <p className="error">{t.tope}</p> : null}
      {e.gasto.intentosSinToque > 0 ? (
        <p className="pista">{t.sinToque(e.gasto.intentosSinToque)}</p>
      ) : null}

      <h3>{t.ciudades}</h3>
      {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
      <div className="lista-simple">
        {e.zonas.map((z) => (
          <label key={z.id} className="fila-check" data-testid={`divoox-one-${z.id}`}>
            <input
              type="checkbox"
              checked={z.encendida}
              disabled={!puede || ocupada === z.id}
              onChange={(x) => void cambiar(z.id, x.target.checked)}
            />{' '}
            {z.nombre} · {nombrePais(z.pais, idioma)} {z.encendida ? `· ${t.encendida}` : ''}
          </label>
        ))}
      </div>

      <h3>{t.medicion}</h3>
      <p
        className={e.medicion.viajesSinToque > 0 ? 'error' : 'ok'}
        data-testid="divoox-one-sin-toque"
      >
        {t.viajesSinToque(e.medicion.viajesSinToque)}
      </p>
      {conMedicion.length === 0 ? (
        <p className="suave">{t.sinMedicion}</p>
      ) : (
        <div className="tabla-ancha">
          <table className="tabla" data-testid="divoox-one-medicion">
            <thead>
              <tr>
                <th>{t.col.ciudad}</th>
                <th>{t.col.frases}</th>
                <th>{t.col.tarjetas}</th>
                <th>{t.col.confirmadas}</th>
                <th>{t.col.cambiadas}</th>
                <th>{t.col.cancelOne}</th>
                <th>{t.col.cancelMano}</th>
              </tr>
            </thead>
            <tbody>
              {conMedicion.map(([id, m]) => (
                <tr key={id || 'sin-zona'}>
                  <td>{nombreZona(id)}</td>
                  <td>{m.frases}</td>
                  <td>{pct(m.tarjetas, m.frases)}</td>
                  <td>{pct(m.confirmadas, m.tarjetas)}</td>
                  <td>{m.cambiadas}</td>
                  <td>{pct(m.canceladosOne, m.viajes)}</td>
                  <td>{pct(m.canceladosManual, m.manuales)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}
    </section>
  );
}

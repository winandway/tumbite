import { useCallback, useEffect, useState } from 'react';
import { CircleCheck, KeyRound, Lock } from 'lucide-react';
import { ErrorApi, type Idioma } from '@tumbite/compartido';
import { pedir } from './zonaPanel';
import { TEXTOS_CAJA } from './textosCaja';
import { type Billetera, BilleteraVentas } from './BilleteraVentas';

/**
 * Paquete E (30 nov 2026): las piezas nuevas del panel del Agente Divoox.
 * - C-AGENTE-PIN: crear el PIN (la primera vez) y la casilla del PIN para confirmar.
 * - C-AGENTE-CAJA y C-AGENTE-CIERRE: «Mi caja» con el cierre del día en un toque.
 * - C-AGENTE-LIQUIDACION: las liquidaciones semanales con su referencia.
 * - C-AGENTE-COMISION-10: la comisión ganada en la semana y su porcentaje (10 % de fábrica).
 */
export type TC = (typeof TEXTOS_CAJA)['es'];
export const textosCaja = (idioma: Idioma): TC => TEXTOS_CAJA[idioma === 'en' ? 'en' : 'es'];

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

/** La casilla del PIN: 4 números, oculta, con el teclado numérico del celular. */
export function CampoPin({
  id,
  etiqueta,
  valor,
  cambiar,
  autoFocus,
}: {
  id: string;
  etiqueta: string;
  valor: string;
  cambiar: (v: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <div className="campo agente-pin">
      <label htmlFor={id}>{etiqueta}</label>
      <input
        id={id}
        data-testid={id}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        placeholder="••••"
        autoFocus={autoFocus}
        value={valor}
        onChange={(e) => cambiar(e.target.value.replace(/\D/g, '').slice(0, 4))}
      />
    </div>
  );
}

/** C-AGENTE-PIN: la primera vez que entra, el agente crea su PIN antes de poder mover dinero. */
export function CrearPin({ idioma, alListo }: { idioma: Idioma; alListo: () => void }) {
  const t = textosCaja(idioma);
  const [pin, setPin] = useState('');
  const [otra, setOtra] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  // El PIN nunca se guarda como borrador (C-AGENTE-PIN): por eso no es un formulario.
  async function guardar() {
    if (pin !== otra) {
      setError(t.pinNoCoincide);
      return;
    }
    setError('');
    setOcupado(true);
    try {
      await pedir('POST', '/datos/agent/pin', { pin });
      alListo();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <section className="agente-flujo" data-testid="agente-crear-pin">
      <h1>
        <KeyRound size={22} aria-hidden="true" /> {t.pinTitulo}
      </h1>
      <p className="pista">{t.pinAyuda}</p>
      <div className="agente-formulario-pin">
        <CampoPin id="agente-pin-nuevo" etiqueta={t.pin} valor={pin} cambiar={setPin} autoFocus />
        <CampoPin id="agente-pin-repite" etiqueta={t.pinRepite} valor={otra} cambiar={setOtra} />
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
        <div className="agente-botones">
          <button
            type="button"
            className="boton"
            data-testid="agente-pin-guardar"
            disabled={ocupado || pin.length !== 4 || otra.length !== 4}
            onClick={() => void guardar()}
          >
            {ocupado ? '…' : t.pinGuardar}
          </button>
        </div>
      </div>
    </section>
  );
}

type Sumas = {
  vendido: number;
  ventas: number;
  anulado: number;
  pagoMovil: number;
  efectivo: number;
  pagado: number;
  pagos: number;
};
type CajaDatos = {
  dia: string;
  cerradoHoy: boolean;
  fondo: number;
  deuda: number;
  hoy: Sumas;
  semana: Sumas;
  mes: Sumas;
  comision: { definida: boolean; bp: number | null; semana: number };
  porLiquidar: number;
};
type Liquidacion = {
  id: string;
  semana: string;
  vendido: number;
  comision: number;
  comisionDefinida: boolean;
  aLiquidar: number;
  estado: 'pendiente' | 'pagada';
  referencia: string | null;
};
type Cierre = {
  dia: string;
  vendido: number;
  ventas: number;
  efectivo: number;
  pagoMovil: number;
  pagado: number;
  creadoEn: string;
};

const hora = (sql: string, idioma: Idioma) => {
  const d = new Date(`${sql.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime())
    ? sql
    : d.toLocaleTimeString(idioma === 'es' ? 'es' : 'en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
};
const diaLargo = (dia: string, idioma: Idioma) =>
  new Date(`${dia}T12:00:00Z`).toLocaleDateString(idioma === 'es' ? 'es' : 'en-US', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/** C-AGENTE-CAJA: «Mi caja» con el cierre del día y las liquidaciones. */
export function Caja({
  idioma,
  dinero,
  pagoMovil,
  alBilletera,
}: {
  idioma: Idioma;
  dinero: (c: number) => string;
  /** Solo donde existe el pago móvil (Venezuela). */
  pagoMovil: boolean;
  /**
   * C-BILLETERA-GANANCIAS: el Gerente de Zona tiene una sola billetera («Mi billetera», con sus
   * ganancias y sus ventas); aquí solo el enlace. Un punto sin cargo la sigue viendo aquí.
   */
  alBilletera?: () => void;
}) {
  const t = textosCaja(idioma);
  const [datos, setDatos] = useState<{
    caja: CajaDatos;
    liquidaciones: Liquidacion[];
    cierres: Cierre[];
    billetera?: Billetera;
  } | null>(null);
  const [error, setError] = useState('');
  const [pin, setPin] = useState('');
  const [cerrando, setCerrando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const cargar = useCallback(
    () =>
      pedir<{
        caja: CajaDatos;
        liquidaciones: Liquidacion[];
        cierres: Cierre[];
        billetera?: Billetera;
      }>('GET', '/datos/agent/cash')
        .then(setDatos)
        .catch((x: unknown) => setError(mensaje(x))),
    [],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);
  async function cerrar() {
    setError('');
    setOcupado(true);
    try {
      await pedir('POST', '/datos/agent/close-day', { pin });
      setPin('');
      setCerrando(false);
      await cargar();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }
  if (!datos)
    return (
      <section data-testid="agente-caja">
        <h1>{t.cajaTitulo}</h1>
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : (
          <p className="pista">…</p>
        )}
      </section>
    );
  const { caja } = datos;
  const ultimoCierre = datos.cierres.find((c) => c.dia === caja.dia);
  const bloque = (titulo: string, s: Sumas, id: string) => (
    <div className="agente-tarjeta" data-testid={`agente-caja-${id}`}>
      <span>{titulo}</span>
      <strong>{dinero(s.vendido)}</strong>
      <small>{t.ventas(s.ventas)}</small>
      {pagoMovil ? (
        <small>
          {t.enEfectivo}: {dinero(s.efectivo)} · {t.enPagoMovil}: {dinero(s.pagoMovil)}
        </small>
      ) : null}
      <small>
        {t.pagado}: {dinero(s.pagado)} ({t.pagos(s.pagos)})
      </small>
      {s.anulado > 0 ? (
        <small>
          {t.anulado}: {dinero(s.anulado)}
        </small>
      ) : null}
    </div>
  );
  return (
    <section data-testid="agente-caja">
      <h1>{t.cajaTitulo}</h1>
      <p className="pista">
        {idioma === 'en'
          ? 'Sales show what you collected. Your weekly share is listed separately. Check pending withdrawals before sending money. They are not completed payments.'
          : 'Las ventas muestran lo cobrado. Tu comisión semanal aparece por separado. Revisa los retiros pendientes antes de transferir. Solo los pagos realizados cuentan como pagados.'}
      </p>
      <div className="agente-tarjetas">
        {bloque(t.hoy, caja.hoy, 'hoy')}
        {bloque(t.semana, caja.semana, 'semana')}
        {bloque(t.mes, caja.mes, 'mes')}
      </div>
      <div className="agente-tarjetas">
        <div className="agente-tarjeta fondo">
          <span>{t.fondo}</span>
          <strong>{dinero(caja.fondo)}</strong>
        </div>
        <div className="agente-tarjeta" data-testid="agente-caja-comision">
          <span>{t.comision}</span>
          <strong>{dinero(caja.comision.semana)}</strong>
          <small>
            {t.comisionPorcentaje(
              `${((caja.comision.bp ?? 1000) / 100).toLocaleString(idioma === 'es' ? 'es' : 'en-US')} %`,
            )}
          </small>
        </div>
        <div className="agente-tarjeta" data-testid="agente-caja-liquidar">
          <span>{t.porLiquidar}</span>
          <strong>{dinero(caja.porLiquidar)}</strong>
          <small>{t.porLiquidarAyuda}</small>
        </div>
      </div>

      {alBilletera ? (
        <button
          type="button"
          className="boton secundario"
          onClick={alBilletera}
          data-testid="caja-ir-billetera"
        >
          {t.irBilletera}
        </button>
      ) : (
        <BilleteraVentas datos={datos.billetera} idioma={idioma} dinero={dinero} />
      )}

      <div className="agente-cierre" data-testid="agente-cierre">
        {caja.cerradoHoy && ultimoCierre ? (
          <p className="agente-aviso exito" role="status">
            <CircleCheck size={18} aria-hidden="true" /> {t.diaCerrado}.{' '}
            {t.diaCerradoAyuda(hora(ultimoCierre.creadoEn, idioma))}
          </p>
        ) : cerrando ? (
          <div className="agente-confirmar">
            <p>{t.cerrarDiaAyuda}</p>
            <CampoPin
              id="agente-pin-cierre"
              etiqueta={t.pinConfirma}
              valor={pin}
              cambiar={setPin}
              autoFocus
            />
            {error ? (
              <p className="error-general" role="alert">
                {error}
              </p>
            ) : null}
            <div className="agente-botones">
              <button
                type="button"
                className="boton"
                data-testid="agente-cerrar-dia-confirmar"
                disabled={ocupado || pin.length !== 4}
                onClick={() => void cerrar()}
              >
                {ocupado ? t.cerrando : t.cerrarDia}
              </button>
              <button type="button" className="enlace" onClick={() => setCerrando(false)}>
                {t.volver}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="boton"
            data-testid="agente-cerrar-dia"
            onClick={() => setCerrando(true)}
          >
            <Lock size={16} aria-hidden="true" /> {t.cerrarDia}
          </button>
        )}
      </div>

      <h2>{t.liquidaciones}</h2>
      <p className="pista">{t.liquidacionesAyuda}</p>
      {datos.liquidaciones.length === 0 ? (
        <p className="pista">{t.sinLiquidaciones}</p>
      ) : (
        <ul className="agente-lista" data-testid="agente-liquidaciones">
          {datos.liquidaciones.map((l) => (
            <li key={l.id}>
              <span>{t.semanaDel(diaLargo(l.semana, idioma))}</span>
              <strong>{dinero(l.aLiquidar)}</strong>
              <em className={l.estado === 'pagada' ? 'ok' : 'pendiente'}>
                {l.estado === 'pagada' ? t.pagada : t.pendiente}
              </em>
              {l.referencia ? <small>{t.referencia(l.referencia)}</small> : null}
            </li>
          ))}
        </ul>
      )}

      <h2>{t.cierres}</h2>
      {datos.cierres.length === 0 ? (
        <p className="pista">{t.sinCierres}</p>
      ) : (
        <ul className="agente-lista" data-testid="agente-cierres">
          {datos.cierres.map((c) => (
            <li key={c.dia}>
              <span>{diaLargo(c.dia, idioma)}</span>
              <strong>{dinero(c.vendido)}</strong>
              <small>
                {t.ventas(c.ventas)}
                {pagoMovil
                  ? ` · ${t.enEfectivo}: ${dinero(c.efectivo)} · ${t.enPagoMovil}: ${dinero(c.pagoMovil)}`
                  : ''}
              </small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** C-AGENTE-DESHACER: anular una venta desde el historial (en sus primeros 10 minutos, con PIN). */
export function AnularVenta({
  idioma,
  ventaId,
  alListo,
}: {
  idioma: Idioma;
  ventaId: string;
  alListo: () => void;
}) {
  const t = textosCaja(idioma);
  const [abierto, setAbierto] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function anular() {
    setError('');
    setOcupado(true);
    try {
      await pedir('POST', `/datos/agent/sales/${encodeURIComponent(ventaId)}/undo`, { pin });
      setAbierto(false);
      alListo();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }
  if (!abierto)
    return (
      <button
        type="button"
        className="enlace"
        data-testid="agente-anular"
        onClick={() => setAbierto(true)}
      >
        {t.anular}
      </button>
    );
  return (
    <div className="agente-confirmar agente-anular" data-testid="agente-anular-confirmar">
      <strong>{t.anularTitulo}</strong>
      <p className="pista">{t.anularAyuda}</p>
      <CampoPin
        id={`agente-pin-anular-${ventaId}`}
        etiqueta={t.pinConfirma}
        valor={pin}
        cambiar={setPin}
        autoFocus
      />
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <div className="agente-botones">
        <button
          type="button"
          className="boton"
          disabled={ocupado || pin.length !== 4}
          onClick={() => void anular()}
        >
          {ocupado ? t.anulando : t.anularConfirma}
        </button>
        <button type="button" className="enlace" onClick={() => setAbierto(false)}>
          {t.volver}
        </button>
      </div>
    </div>
  );
}

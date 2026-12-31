import { CapturaRecarga } from '../CapturaRecarga';
import {
  MontoRecibido,
  type RecargaRecibida,
  textoAcreditado,
  textoPedidoYRecibido,
  useMontoRecibido,
} from '../MontoRecibido';
import { ListaCasos, TarjetaCaso } from '../panel/armazon/Piezas';
import { useCallback, useEffect, useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { ErrorApi, type Idioma } from '@tumbite/compartido';
import { pedir, verFotoAgente } from './zonaPanel';
import { CampoPin } from './Caja';
import { type OpcionSinComprobante, PagoSinComprobante } from './PagoSinComprobante';

/**
 * C-RECARGA-PAGO-MOVIL (13 dic 2026, Richard): la bandeja «Recargas por confirmar» del Gerente. Cada
 * conductor que le pagó por pago móvil aparece con su captura, el monto, la referencia y su banco. El
 * Gerente revisa su banco y toca «Sí llegó» (con su PIN: acredita el saldo una sola vez) o «No llegó»
 * con el motivo, que le llega al conductor para que lo corrija.
 */
export type Recarga = RecargaRecibida & {
  id: string;
  referencia: string;
  bancoOrigen: string;
  bancoOrigenNombre: string;
  estado: 'pendiente' | 'aprobada' | 'rechazada';
  motivo: string | null;
  creadoEn: string;
  atendidaEn: string | null;
  conductor: string;
  conductorId: string;
  telefonoFinal: string;
  /** C-TARJETA-POR-CASO: la ciudad de este agente. */
  ciudad?: string | null;
  /** C-RECARGA-SIN-COMPROBANTE: la escribió el Gerente, no el conductor. */
  delGerente?: boolean;
  /** Referencia de un pago igual que el Gerente ya registró a mano. */
  parecida?: string | null;
};

export const TEXTOS_RECARGAS = {
  es: {
    pestana: 'Recargas',
    titulo: 'Recargas por confirmar',
    intro:
      'Conductores que te pagaron por pago móvil. Revisa en tu banco que el pago llegó y confírmalo: el saldo le llega al conductor al instante.',
    vacio:
      'No hay recargas esperando. Cuando un conductor te pague, aparece aquí y te llega el aviso.',
    saldo: 'Saldo a acreditar',
    pago: 'Reportó que pagó',
    referencia: 'Referencia',
    banco: 'Desde el banco',
    telefono: (t: string) => `Teléfono terminado en ${t}`,
    hace: (m: number) =>
      m < 1 ? 'Recién' : m < 60 ? `Hace ${m} min` : `Hace ${Math.floor(m / 60)} h`,
    verCaptura: 'Ver la captura',
    siLlego: (c: string) => `Sí llegó el pago de ${c}`,
    noLlego: (c: string) => `No llegó el pago de ${c}`,
    pin: 'Escribe tu PIN para confirmar',
    acreditar: 'Acreditar el saldo',
    motivo: '¿Por qué no llegó?',
    motivos: [
      'No aparece en mi banco',
      'El monto es distinto',
      'La referencia no coincide',
      'La captura no se lee',
    ],
    otro: 'Otro motivo',
    enviarMotivo: 'Avisar al conductor',
    cancelar: 'Cancelar',
    aprobada: (m: string) => `${m}Listo: el saldo ya está en la cuenta del conductor.`,
    rechazada: 'Listo: el conductor ya sabe que no llegó y puede corregirlo.',
    atendidas: 'Últimas atendidas',
    estado: { aprobada: 'Aprobada', rechazada: 'No llegó', pendiente: 'Esperando' },
    tasa: (t: string) => `a tasa BCV ${t}`,
    trabajando: 'Un momento…',
    esperan: (n: number) => (n === 1 ? '1 recarga esperando' : `${n} recargas esperando`),
    delGerente: 'Lo registraste tú, sin el comprobante del conductor',
    parecida: (ref: string) =>
      `Ojo: ya registraste un pago igual de este conductor, con la referencia ${ref}. Confírmalo solo si en tu banco hay dos pagos.`,
  },
  en: {
    pestana: 'Top-ups',
    titulo: 'Top-ups to confirm',
    intro:
      'Drivers who paid you by mobile payment. Check in your bank that the payment arrived and confirm it: the balance reaches the driver right away.',
    vacio:
      'No top-ups waiting. When a driver pays you, it shows up here and you get a notification.',
    saldo: 'Balance to credit',
    pago: 'Reported paying',
    referencia: 'Reference',
    banco: 'From bank',
    telefono: (t: string) => `Phone ending in ${t}`,
    hace: (m: number) =>
      m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`,
    verCaptura: 'See the screenshot',
    siLlego: (c: string) => `${c}’s payment arrived`,
    noLlego: (c: string) => `${c}’s payment did not arrive`,
    pin: 'Enter your PIN to confirm',
    acreditar: 'Credit the balance',
    motivo: 'Why did it not arrive?',
    motivos: [
      'It is not in my bank',
      'The amount is different',
      'The reference does not match',
      'The screenshot cannot be read',
    ],
    otro: 'Other reason',
    enviarMotivo: 'Tell the driver',
    cancelar: 'Cancel',
    aprobada: (m: string) => `${m}Done: the balance is already in the driver’s account.`,
    rechazada: 'Done: the driver knows it did not arrive and can fix it.',
    atendidas: 'Recently handled',
    estado: { aprobada: 'Approved', rechazada: 'Did not arrive', pendiente: 'Waiting' },
    tasa: (t: string) => `at BCV rate ${t}`,
    trabajando: 'One moment…',
    esperan: (n: number) => (n === 1 ? '1 top-up waiting' : `${n} top-ups waiting`),
    delGerente: 'You registered it, without the driver’s receipt',
    parecida: (ref: string) =>
      `Careful: you already registered an equal payment from this driver, with reference ${ref}. Confirm it only if your bank shows two payments.`,
  },
};

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
const bsTexto = (c: number, idioma: Idioma) =>
  `Bs ${(c / 100).toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const minutosDesde = (f: string) =>
  Math.max(0, Math.floor((Date.now() - Date.parse(`${f.replace(' ', 'T')}Z`)) / 60_000));

/** Cuántas esperan (el número de la pestaña: baja al atenderlas). */
export function useRecargasPendientes(activo: boolean, vuelta = 0) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    const leer = () =>
      pedir<{ pendientes: Recarga[] }>('GET', '/datos/agent/recharges')
        .then((r) => vivo && setN(Array.isArray(r.pendientes) ? r.pendientes.length : 0))
        .catch(() => undefined);
    void leer();
    const t = setInterval(() => void leer(), 60_000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [activo, vuelta]);
  return n;
}

function Tarjeta({
  r,
  idioma,
  dinero,
  alTerminar,
}: {
  r: Recarga;
  idioma: Idioma;
  dinero: (c: number) => string;
  alTerminar: (texto: string) => void;
}) {
  const t = TEXTOS_RECARGAS[idioma === 'en' ? 'en' : 'es'];
  const [modo, setModo] = useState<'ver' | 'si' | 'no'>('ver');
  const [pin, setPin] = useState('');
  const llego = useMontoRecibido(r, idioma);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function aprobar() {
    if (ocupado || !llego.cuerpo) return;
    setOcupado(true);
    setError('');
    try {
      const hecho = await pedir<{ recarga?: Recarga }>(
        'POST',
        `/datos/agent/recharges/${encodeURIComponent(r.id)}/approve`,
        { pin, ...llego.cuerpo },
      );
      alTerminar(t.aprobada(textoAcreditado(hecho.recarga, idioma, dinero)));
    } catch (x) {
      setError(mensaje(x));
      setPin('');
    } finally {
      setOcupado(false);
    }
  }
  async function rechazar() {
    if (ocupado || !motivo.trim()) return;
    setOcupado(true);
    setError('');
    try {
      await pedir('POST', `/datos/agent/recharges/${encodeURIComponent(r.id)}/reject`, {
        motivo: motivo.trim(),
      });
      alTerminar(t.rechazada);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <TarjetaCaso
      testId={`recarga-${r.id}`}
      quien={r.conductor}
      ciudad={r.ciudad}
      monto={dinero(r.monto)}
      montoTono="exito"
      detalle={`${t.telefono(r.telefonoFinal)} · ${t.hace(minutosDesde(r.creadoEn))}`}
      acciones={
        modo === 'ver' ? (
          <>
            <button
              type="button"
              className="boton exito"
              data-testid="recarga-si"
              onClick={() => setModo('si')}
            >
              {t.siLlego(r.conductor)}
            </button>
            <button
              type="button"
              className="boton secundario"
              data-testid="recarga-no"
              onClick={() => setModo('no')}
            >
              {t.noLlego(r.conductor)}
            </button>
          </>
        ) : null
      }
    >
      <CapturaRecarga
        miniatura
        idioma={idioma}
        cargar={verFotoAgente}
        ruta={`/datos/agent/recharges/${encodeURIComponent(r.id)}/photo`}
        texto={t.verCaptura}
      />
      <dl>
        <dt>{t.pago}</dt>
        <dd>
          {r.pagadoEn === 'VES' && r.bs != null
            ? `${bsTexto(r.bs, idioma)}${r.tasa ? ` (${t.tasa(r.tasa.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE'))})` : ''}`
            : dinero(r.monto)}
        </dd>
        <dt>{t.referencia}</dt>
        <dd data-testid="recarga-referencia">{r.referencia}</dd>
        {r.bancoOrigenNombre ? (
          <>
            <dt>{t.banco}</dt>
            <dd>{r.bancoOrigenNombre}</dd>
          </>
        ) : null}
      </dl>
      {r.delGerente ? <p className="pista">{t.delGerente}</p> : null}
      {r.parecida ? (
        <p className="agente-aviso" role="status" data-testid="recarga-parecida">
          {t.parecida(r.parecida)}
        </p>
      ) : null}
      {modo === 'si' ? (
        <div className="agente-confirmar">
          {/* La que escribió el Gerente se confirma por lo escrito: el servidor no acepta otro monto. */}
          {r.delGerente ? null : (
            <MontoRecibido
              id={`recarga-recibido-${r.id}`}
              r={r}
              idioma={idioma}
              dinero={dinero}
              monto={llego}
            />
          )}
          {llego.cuerpo ? (
            <CampoPin id={`recarga-pin-${r.id}`} etiqueta={t.pin} valor={pin} cambiar={setPin} />
          ) : null}
          {error ? (
            <p className="error-general" role="alert">
              {error}
            </p>
          ) : null}
          <div className="agente-botones">
            <button
              type="button"
              className="boton exito"
              data-testid="recarga-acreditar"
              disabled={ocupado || pin.length !== 4 || !llego.cuerpo}
              onClick={() => void aprobar()}
            >
              {ocupado ? t.trabajando : t.acreditar}
            </button>
            <button type="button" className="enlace" onClick={() => setModo('ver')}>
              {t.cancelar}
            </button>
          </div>
        </div>
      ) : modo === 'no' ? (
        <div className="agente-confirmar">
          <fieldset className="agente-medio">
            <legend>{t.motivo}</legend>
            {t.motivos.map((m) => (
              <label key={m}>
                <input
                  type="radio"
                  name={`motivo-${r.id}`}
                  checked={motivo === m}
                  onChange={() => setMotivo(m)}
                />
                {m}
              </label>
            ))}
          </fieldset>
          <label className="campo">
            {t.otro}
            <input
              type="text"
              maxLength={200}
              value={t.motivos.includes(motivo) ? '' : motivo}
              data-testid="recarga-motivo"
              onChange={(e) => setMotivo(e.target.value)}
            />
          </label>
          {error ? (
            <p className="error-general" role="alert">
              {error}
            </p>
          ) : null}
          <div className="agente-botones">
            <button
              type="button"
              className="boton"
              data-testid="recarga-enviar-motivo"
              disabled={ocupado || !motivo.trim()}
              onClick={() => void rechazar()}
            >
              {ocupado ? t.trabajando : t.enviarMotivo}
            </button>
            <button type="button" className="enlace" onClick={() => setModo('ver')}>
              {t.cancelar}
            </button>
          </div>
        </div>
      ) : null}
    </TarjetaCaso>
  );
}

type Bandeja = {
  pendientes: Recarga[];
  atendidas: Recarga[];
  /** Sin valor o null = el botón no existe (apagado, o no es quien confirma las recargas). */
  sinComprobante?: OpcionSinComprobante | null;
};

export function Recargas({
  alVender,
  alPerfil,
  idioma,
  dinero,
  alCambiar,
}: {
  idioma: Idioma;
  dinero: (c: number) => string;
  alVender?: () => void;
  alPerfil?: () => void;
  /** Para bajar el número de la pestaña al atender una. */
  alCambiar?: () => void;
}) {
  const t = TEXTOS_RECARGAS[idioma === 'en' ? 'en' : 'es'];
  const [datos, setDatos] = useState<Bandeja | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [okSuelto, setOkSuelto] = useState('');
  const cargar = useCallback(
    () =>
      pedir<Bandeja>('GET', '/datos/agent/recharges')
        .then((r) => setDatos(r))
        .catch((x: unknown) => setError(mensaje(x))),
    [],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);
  const terminado = (texto: string) => {
    setOk(texto);
    setOkSuelto('');
    void cargar();
    alCambiar?.();
  };
  return (
    <section data-testid="agente-recargas">
      <h1>{t.titulo}</h1>
      {okSuelto ? (
        <p className="agente-aviso exito" role="status">
          <CircleCheck size={18} aria-hidden="true" /> {okSuelto}
        </p>
      ) : null}
      {datos?.sinComprobante && !alPerfil ? (
        <PagoSinComprobante
          opcion={datos.sinComprobante}
          idioma={idioma}
          dinero={dinero}
          alActualizar={() => void cargar()}
          alTerminar={(texto) => {
            terminado('');
            setOkSuelto(texto);
          }}
        />
      ) : null}
      <article className="agente-op-bloque">
        <h2>{idioma === 'en' ? 'Direct top-up' : 'Recarga directa'}</h2>
        <p>
          {idioma === 'en'
            ? 'If the driver already submitted a payment below, review it there to avoid crediting twice. Otherwise, look up the driver by phone or invitation code, verify their identity and amount, then confirm receipt of payment with your PIN.'
            : 'Si el conductor ya reportó el pago abajo, revísalo allí para evitar una doble recarga. Si no, búscalo por celular o código de invitación, verifica su identidad y el monto. Confirma con tu PIN solo después de recibir el dinero.'}
        </p>
        {alPerfil && (
          <p>
            {idioma === 'en'
              ? 'Complete your payment details in My profile before selling.'
              : 'Antes de vender, completa tus datos de cobro en Mi perfil.'}
            <button type="button" className="boton secundario" onClick={alPerfil}>
              {idioma === 'en' ? 'My profile' : 'Mi perfil'}
            </button>
          </p>
        )}
        {alVender && !alPerfil ? (
          <button className="boton" type="button" onClick={alVender}>
            {idioma === 'en' ? 'Sell balance' : 'Vender saldo'}
          </button>
        ) : alPerfil ? null : (
          <p className="pista">
            {idioma === 'en'
              ? 'Direct sales are unavailable. Contact Divoox.'
              : 'La venta directa no está activa. Contacta a Divoox.'}
          </p>
        )}
        <p className="pista">
          {idioma === 'en'
            ? 'The top-up code in the app comes from an authorized sales point. Direct sales need no code.'
            : 'El código de recarga de la app lo entrega un punto de venta autorizado. La venta directa no genera ni requiere ese código.'}
        </p>
      </article>
      <h2>{idioma === 'en' ? 'Reported payments' : 'Pagos reportados'}</h2>
      <p className="pista">{t.intro}</p>
      {ok ? (
        <p className="agente-aviso exito" role="status">
          <CircleCheck size={18} aria-hidden="true" /> {ok}
        </p>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {!datos ? (
        error ? null : (
          <p className="pista">…</p>
        )
      ) : datos.pendientes.length ? (
        <ListaCasos testId="agente-recargas-pendientes">
          {datos.pendientes.map((r) => (
            <Tarjeta key={r.id} r={r} idioma={idioma} dinero={dinero} alTerminar={terminado} />
          ))}
        </ListaCasos>
      ) : (
        <p className="pista" data-testid="recargas-vacio">
          {t.vacio}
        </p>
      )}
      {datos?.atendidas.length ? (
        <>
          <h2>{t.atendidas}</h2>
          <ul className="agente-recargas-hechas">
            {datos.atendidas.map((r) => (
              <li key={r.id}>
                {r.conductor} · {dinero(r.acreditado ?? r.monto)} · {r.referencia} ·{' '}
                <strong>{t.estado[r.estado]}</strong>
                {textoPedidoYRecibido(r, idioma, dinero, ' · ')}
                {r.delGerente ? ` · ${t.delGerente}` : ''}
                {r.motivo ? ` · ${r.motivo}` : ''}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

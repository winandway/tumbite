import { avisoLectura, montoDeRecarga, type Lectura } from '@tumbite/compartido/src/comprobante';
import { leerComprobanteWeb } from '@tumbite/compartido/src/lecturaWeb';
import { useCallback, useEffect, useId, useState } from 'react';
import { CircleCheck, Copy } from 'lucide-react';
import {
  BANCOS_VENEZUELA,
  ErrorApi,
  type Idioma,
  almacenNavegador,
  equivalenteLocal,
  useBorrador,
} from '@tumbite/compartido';
import { api, pedir } from './api';
import { reducirFoto } from './SubirFoto';
import { AvisoBorrador } from './AvisoBorrador';
import '../agente/agente.css';

/**
 * C-RECARGA-PAGO-MOVIL (13 dic 2026, Richard) — Venezuela. El conductor recarga su saldo pagándole al
 * pago móvil del responsable de su ciudad: paga, toca «Ya pagué», escribe el monto, si pagó en
 * bolívares o dólares (en bolívares ve el monto exacto a la tasa BCV del día), la referencia, el banco
 * desde donde pagó y adjunta la captura (Tomar foto o galería). Ve el estado de cada solicitud: enviada,
 * aprobada (ya tiene su saldo) o «No se encontró el pago» con el motivo, para corregirla y enviarla de
 * nuevo. La misma pantalla vive en la app Driver; esta es la de la web (divoox.com/panel/top-up).
 */
type Estado = {
  disponible: boolean;
  motivo:
    null | 'servicio_apagado' | 'sin_responsable' | 'sin_pago_movil' | 'sin_saldo' | 'sin_zona';
  receptor: {
    nombre: string;
    pagoMovil: {
      banco: string;
      bancoNombre: string;
      telefono: string | null;
      documento: string | null;
    };
  } | null;
  tasa: { tasa: number; fecha: string } | null;
  minimo: number;
  maximo: number;
  recargas: {
    id: string;
    monto: number;
    pagadoEn: 'USD' | 'VES';
    bs: number | null;
    referencia: string;
    bancoOrigenNombre: string;
    estado: 'pendiente' | 'aprobada' | 'rechazada';
    motivo: string | null;
    creadoEn: string;
  }[];
};

export const TEXTOS_RECARGAR = {
  es: {
    titulo: 'Recargar saldo por pago móvil',
    intro: (n: string) =>
      `Págale a ${n} por pago móvil, toca «Ya pagué» y adjunta la captura. Cuando confirme el pago, el saldo te llega al instante.`,
    pagoMovil: 'Pago móvil para pagar',
    banco: 'Banco',
    telefono: 'Teléfono',
    documento: 'Cédula o RIF',
    copiar: 'Copiar',
    copiado: 'Copiado',
    yaPague: 'Ya pagué',
    monto: 'Saldo que recargas (dólares)',
    limites: (min: string, max: string) => `Desde ${min} hasta ${max}.`,
    bajoMinimo: (m: string) => `La recarga mínima en tu ciudad es de ${m}.`,
    sobreMaximo: (m: string) => `Lo más que puedes recargar ahora es ${m}.`,
    moneda: '¿En qué moneda pagaste?',
    enBolivares: 'Bolívares',
    enDolares: 'Dólares',
    pagaBs: (bs: string, tasa: string) => `Paga exactamente ${bs} (tasa BCV de hoy: ${tasa}).`,
    sinTasa: 'Todavía no hay tasa BCV de hoy. Paga en dólares o espera unos minutos.',
    referencia: 'Referencia del pago',
    referenciaAyuda: 'El número que sale en tu banco al hacer el pago.',
    bancoOrigen: 'Banco desde donde pagaste',
    elegir: 'Elige tu banco',
    captura: 'Captura del pago',
    tomarFoto: 'Tomar foto',
    galeria: 'Elegir de la galería',
    capturaLista: 'Captura lista',
    faltaCaptura: 'Adjunta la captura del pago.',
    enviar: 'Enviar a mi Gerente',
    enviando: 'Enviando…',
    enviado: 'Enviado a tu Gerente. Te avisamos cuando lo confirme.',
    mis: 'Mis recargas',
    estado: {
      pendiente: 'Enviado a tu Gerente',
      aprobada: 'Aprobado, ya tienes tu saldo',
      rechazada: 'No se encontró el pago',
    },
    corregir: 'Corregir y enviar de nuevo',
    noDisponible: {
      servicio_apagado: 'La recarga con tu Gerente todavía no está encendida en tu ciudad.',
      sin_responsable: 'Tu ciudad todavía no tiene quién confirme recargas. Escribe a soporte.',
      sin_pago_movil: 'Tu Gerente todavía no cargó su pago móvil. Escríbele por WhatsApp.',
      sin_saldo:
        'Tu Gerente no tiene saldo para vender en este momento. No le pagues todavía: ya le avisamos.',
      sin_zona: 'Tu cuenta todavía no tiene ciudad. Escribe a soporte.',
    },
  },
  en: {
    titulo: 'Top up your balance by mobile payment',
    intro: (n: string) =>
      `Pay ${n} by mobile payment, tap “I paid” and attach the screenshot. When they confirm it, the balance reaches you right away.`,
    pagoMovil: 'Mobile payment details',
    banco: 'Bank',
    telefono: 'Phone',
    documento: 'ID or tax number',
    copiar: 'Copy',
    copiado: 'Copied',
    yaPague: 'I paid',
    monto: 'Balance to top up (dollars)',
    limites: (min: string, max: string) => `From ${min} up to ${max}.`,
    bajoMinimo: (m: string) => `The minimum top-up in your city is ${m}.`,
    sobreMaximo: (m: string) => `The most you can top up right now is ${m}.`,
    moneda: 'Which currency did you pay in?',
    enBolivares: 'Bolívares',
    enDolares: 'Dollars',
    pagaBs: (bs: string, tasa: string) => `Pay exactly ${bs} (today’s BCV rate: ${tasa}).`,
    sinTasa: 'Today’s BCV rate is not in yet. Pay in dollars or wait a few minutes.',
    referencia: 'Payment reference',
    referenciaAyuda: 'The number your bank shows when you make the payment.',
    bancoOrigen: 'Bank you paid from',
    elegir: 'Choose your bank',
    captura: 'Payment screenshot',
    tomarFoto: 'Take photo',
    galeria: 'Choose from gallery',
    capturaLista: 'Screenshot ready',
    faltaCaptura: 'Attach the payment screenshot.',
    enviar: 'Send to my Manager',
    enviando: 'Sending…',
    enviado: 'Sent to your Manager. We will let you know when they confirm it.',
    mis: 'My top-ups',
    estado: {
      pendiente: 'Sent to your Manager',
      aprobada: 'Approved, you have your balance',
      rechazada: 'Payment not found',
    },
    corregir: 'Fix it and send again',
    noDisponible: {
      servicio_apagado: 'Top-ups with your Manager are not on in your city yet.',
      sin_responsable: 'Your city has no one to confirm top-ups yet. Write to support.',
      sin_pago_movil:
        'Your Manager has not added their mobile payment yet. Message them on WhatsApp.',
      sin_saldo:
        'Your Manager has no balance to sell right now. Do not pay yet: we already let them know.',
      sin_zona: 'Your account has no city yet. Write to support.',
    },
  },
};

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
const usd = (c: number, idioma: Idioma) =>
  `$${(c / 100).toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const bsTexto = (c: number, idioma: Idioma) =>
  `Bs ${(c / 100).toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function RecargarPagoMovil({ idioma }: { idioma: Idioma }) {
  const t = TEXTOS_RECARGAR[idioma === 'en' ? 'en' : 'es'];
  const id = useId();
  const [estado, setEstado] = useState<Estado | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [sugerencia, sugerir] = useState<Lectura>({});
  const [captura, setCaptura] = useState<string>('');
  const [subiendo, setSubiendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [copiado, setCopiado] = useState('');
  const b = useBorrador({
    formulario: 'recarga-pago-movil',
    cuenta: 'repartidor',
    inicial: { monto: '', pagadoEn: 'VES', referencia: '', bancoOrigen: '' },
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const cargar = useCallback(
    () =>
      pedir<Estado>('GET', '/datos/repartidor/recargas-pago-movil')
        .then(setEstado)
        .catch((x: unknown) => setError(mensaje(x))),
    [],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const centavos = Math.round(Number(v.monto.replace(',', '.')) * 100);
  const enRango =
    estado &&
    Number.isSafeInteger(centavos) &&
    centavos >= estado.minimo &&
    centavos <= estado.maximo;
  const motivoMonto =
    !estado || !v.monto.trim() || enRango
      ? ''
      : !Number.isSafeInteger(centavos) || centavos < estado.minimo
        ? t.bajoMinimo(usd(estado.minimo, idioma))
        : t.sobreMaximo(usd(estado.maximo, idioma));
  const faltaTasa = v.pagadoEn === 'VES' && !estado?.tasa;
  const bs =
    enRango && v.pagadoEn === 'VES' && estado?.tasa
      ? equivalenteLocal(centavos, estado.tasa.tasa)
      : null;
  const listo =
    enRango &&
    !faltaTasa &&
    v.referencia.replace(/[^A-Za-z0-9]/g, '').length >= 4 &&
    Boolean(v.bancoOrigen) &&
    Boolean(captura);

  async function subir(archivo: File | undefined) {
    if (!archivo || subiendo || enviando) return;
    setError('');
    setSubiendo(true);
    setCaptura('');
    if (v.referencia === sugerencia.referencia) b.cambiar('referencia', '');
    if (v.bancoOrigen === sugerencia.banco) b.cambiar('bancoOrigen', '');

    try {
      const r = await api.subirFotoCon<{ captura: string }>(
        await reducirFoto(archivo),
        '/datos/repartidor/recargas-pago-movil/captura',
        {},
      );
      const d = await leerComprobanteWeb(archivo);
      if (d.referencia && (!v.referencia || v.referencia === sugerencia.referencia))
        b.cambiar('referencia', d.referencia);
      if (d.banco && (!v.bancoOrigen || v.bancoOrigen === sugerencia.banco))
        b.cambiar('bancoOrigen', d.banco);
      if (!v.monto) b.cambiar('monto', montoDeRecarga(d, v.pagadoEn, estado?.tasa?.tasa));
      sugerir(d);
      setCaptura(r.captura);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setSubiendo(false);
    }
  }
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!listo || enviando) return;
    setError('');
    setEnviando(true);
    try {
      await pedir('POST', '/datos/repartidor/recargas-pago-movil', {
        monto: centavos,
        pagadoEn: v.pagadoEn,
        tasaVista: v.pagadoEn === 'VES' ? (estado?.tasa?.tasa ?? null) : null,
        referencia: v.referencia,
        bancoOrigen: v.bancoOrigen,
        captura,
      });
      await b.limpiar();
      sugerir({});
      setCaptura('');
      setAbierto(false);
      setOk(t.enviado);
      await cargar();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }
  async function copiar(texto: string) {
    await navigator.clipboard?.writeText(texto).catch(() => undefined);
    setCopiado(texto);
  }

  if (!estado)
    return (
      <section className="super" data-testid="recargar-pago-movil">
        <h1>{t.titulo}</h1>
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : (
          <p className="pista">…</p>
        )}
      </section>
    );
  const pm = estado.receptor?.pagoMovil;
  return (
    <section className="super" data-testid="recargar-pago-movil">
      <h1>{t.titulo}</h1>
      {ok ? (
        <p className="agente-aviso exito" role="status">
          <CircleCheck size={18} aria-hidden="true" /> {ok}
        </p>
      ) : null}
      {!estado.disponible ? (
        <p className="agente-aviso" role="status" data-testid="recargar-no-disponible">
          {estado.motivo ? t.noDisponible[estado.motivo] : ''}
        </p>
      ) : (
        <>
          <p className="pista">{t.intro(estado.receptor?.nombre ?? '')}</p>
          {pm ? (
            <div className="flex-tarjeta" data-testid="recargar-pago-movil-datos">
              <h2>{t.pagoMovil}</h2>
              {(
                [
                  [t.banco, `${pm.banco} · ${pm.bancoNombre}`, pm.banco],
                  [t.telefono, pm.telefono ?? '', pm.telefono ?? ''],
                  [t.documento, pm.documento ?? '', pm.documento ?? ''],
                ] as const
              )
                .filter(([, valor]) => valor)
                .map(([etiqueta, valor, copia]) => (
                  <p key={etiqueta} className="recargar-dato">
                    <span>{etiqueta}</span> <strong>{valor}</strong>{' '}
                    <button type="button" className="enlace" onClick={() => void copiar(copia)}>
                      <Copy size={14} aria-hidden="true" />{' '}
                      {copiado === copia ? t.copiado : t.copiar}
                    </button>
                  </p>
                ))}
            </div>
          ) : null}
          {!abierto ? (
            <button
              type="button"
              className="boton exito"
              data-testid="recargar-ya-pague"
              onClick={() => {
                setOk('');
                setAbierto(true);
              }}
            >
              {t.yaPague}
            </button>
          ) : (
            <form className="formulario" noValidate onSubmit={enviar} data-testid="recargar-form">
              <AvisoBorrador
                visible={b.recuperado}
                idioma={idioma}
                empezar={() => void b.empezarDeNuevo()}
              />
              <fieldset
                disabled={subiendo || enviando}
                style={{ padding: 0, border: 0, minWidth: 0, display: 'grid', gap: 12 }}
              >
                <div className="campo">
                  <span>{t.captura}</span>
                  <div className="agente-botones">
                    <label className="boton secundario">
                      {t.tomarFoto}
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        hidden
                        onChange={(e) => void subir(e.target.files?.[0])}
                      />
                    </label>
                    <label className="boton secundario">
                      {t.galeria}
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        data-testid="recargar-captura"
                        onChange={(e) => void subir(e.target.files?.[0])}
                      />
                    </label>
                  </div>
                  <small className={captura ? 'pista exito' : 'pista'}>
                    {subiendo
                      ? idioma === 'en'
                        ? 'Reading receipt…'
                        : 'Leyendo comprobante…'
                      : captura
                        ? t.capturaLista
                        : t.faltaCaptura}
                  </small>
                </div>
                {captura ? (
                  <p role="status">
                    {avisoLectura(
                      sugerencia,
                      idioma === 'en',
                      v.pagadoEn,
                      v.pagadoEn === 'VES' ? bs : centavos,
                    )}
                  </p>
                ) : null}
                <label className="campo">
                  {t.monto}
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    value={v.monto}
                    data-testid="recargar-monto"
                    onChange={(e) => b.cambiar('monto', e.target.value.replace(/[^\d.,]/g, ''))}
                  />
                  <small className="pista" data-testid="recargar-limites">
                    {t.limites(usd(estado.minimo, idioma), usd(estado.maximo, idioma))}
                  </small>
                  {motivoMonto ? (
                    <small className="error-campo" data-testid="recargar-motivo">
                      {motivoMonto}
                    </small>
                  ) : null}
                </label>
                <fieldset className="agente-medio">
                  <legend>{t.moneda}</legend>
                  {(
                    [
                      ['VES', t.enBolivares],
                      ['USD', t.enDolares],
                    ] as const
                  ).map(([valor, nombre]) => (
                    <label key={valor}>
                      <input
                        type="radio"
                        name={`${id}-moneda`}
                        value={valor}
                        data-testid={`recargar-moneda-${valor}`}
                        checked={v.pagadoEn === valor}
                        onChange={() => b.cambiar('pagadoEn', valor)}
                      />
                      {nombre}
                    </label>
                  ))}
                  {v.pagadoEn === 'VES' ? (
                    <small className="pista" data-testid="recargar-bs">
                      {faltaTasa
                        ? t.sinTasa
                        : bs !== null && estado.tasa
                          ? t.pagaBs(
                              bsTexto(bs, idioma),
                              estado.tasa.tasa.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE'),
                            )
                          : ''}
                    </small>
                  ) : null}
                </fieldset>
                <label className="campo">
                  {t.referencia}
                  <input
                    type="text"
                    autoComplete="off"
                    maxLength={60}
                    value={v.referencia}
                    data-testid="recargar-referencia"
                    onChange={(e) => b.cambiar('referencia', e.target.value)}
                  />
                  <small className="pista">{t.referenciaAyuda}</small>
                </label>
                <label className="campo">
                  {t.bancoOrigen}
                  <select
                    value={v.bancoOrigen}
                    data-testid="recargar-banco"
                    onChange={(e) => b.cambiar('bancoOrigen', e.target.value)}
                  >
                    <option value="">{t.elegir}</option>
                    {BANCOS_VENEZUELA.map((x) => (
                      <option key={x.codigo} value={x.codigo}>
                        {x.codigo} · {x.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              </fieldset>{' '}
              {error ? (
                <p className="error-general" role="alert">
                  {error}
                </p>
              ) : null}
              <button
                type="submit"
                className="boton exito"
                data-testid="recargar-enviar"
                disabled={!listo || enviando || subiendo}
              >
                {enviando ? t.enviando : t.enviar}
              </button>
            </form>
          )}
        </>
      )}
      {error && !abierto ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {estado.recargas.length ? (
        <div className="flex-tarjeta" data-testid="recargar-mis">
          <h2>{t.mis}</h2>
          <ul className="recargar-lista">
            {estado.recargas.map((r) => (
              <li key={r.id} data-testid={`recargar-estado-${r.estado}`}>
                <strong>{usd(r.monto, idioma)}</strong>
                {r.pagadoEn === 'VES' && r.bs != null ? ` · ${bsTexto(r.bs, idioma)}` : ''} ·{' '}
                {r.referencia} · {t.estado[r.estado]}
                {r.estado === 'rechazada' && r.motivo ? `: ${r.motivo}` : ''}
                {r.estado === 'rechazada' && estado.disponible ? (
                  <>
                    {' '}
                    <button
                      type="button"
                      className="enlace"
                      onClick={() => {
                        b.cambiar('monto', String(r.monto / 100));
                        b.cambiar('pagadoEn', r.pagadoEn);
                        setOk('');
                        setAbierto(true);
                      }}
                    >
                      {t.corregir}
                    </button>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Gift } from 'lucide-react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { Campo } from '../panel/CampoClave';
import { pedir, subirFotoAgente } from './zonaPanel';
import { CampoPin, textosCaja } from './Caja';
import { TEXTOS_AGENTE } from './textos';
import { TEXTOS_PROMO } from './textosPromo';

/**
 * C-PROMO-GERENTE (6 dic 2026, orden de Richard vía Gerencia) — todos los países. En el panel del
 * Gerente: la tarjeta «Saldo promocional disponible», aparte de su saldo de venta, y el paso «Dar
 * saldo promocional» (buscar por celular o código, monto, motivo con ejemplos que se tocan, prueba
 * opcional, PIN) con su historial. El servidor decide todo lo de dinero.
 */
export type MovimientoPromo = {
  id: string;
  concepto: 'carga' | 'retiro' | 'entrega' | 'devolucion';
  personaId: string | null;
  tipo: 'conductor' | 'cliente' | null;
  nombre: string;
  monto: number;
  moneda: string;
  motivo: string;
  conPrueba: boolean;
  creadoEn: string;
};
export type EstadoPromo = {
  disponible: number;
  moneda: string;
  soloConductores: boolean;
  movimientos: MovimientoPromo[];
};
type Persona = {
  id: string;
  tipo: 'conductor' | 'cliente';
  nombre: string;
  telefonoFinal: string;
  propio: boolean;
};

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
const fechaCorta = (sql: string, idioma: Idioma) => {
  const d = new Date(`${sql.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return sql;
  return d.toLocaleString(idioma === 'es' ? 'es' : 'en-US', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
};

export function usePromo() {
  const [promo, setPromo] = useState<EstadoPromo | null>(null);
  useEffect(() => {
    let vivo = true;
    pedir<EstadoPromo>('GET', '/datos/agent/promo')
      .then((r) => vivo && setPromo(r))
      .catch((x: unknown) => console.warn('agente: no se pudo leer el saldo promocional', x));
    return () => {
      vivo = false;
    };
  }, []);
  return { promo, setPromo };
}

/** La tarjeta de la portada: lo disponible y el botón para darlo. */
export function TarjetaPromo({
  idioma,
  promo,
  alDar,
  sinEntrega = false,
}: {
  idioma: Idioma;
  promo: EstadoPromo | null;
  alDar: () => void;
  /** C-GERENTE-OPERACIONES: el Gerente de Operaciones no ve nada de la entrega del Gerente. */
  sinEntrega?: boolean;
}) {
  const t = enIdioma(TEXTOS_PROMO, idioma);
  if (!promo) return null;
  return (
    <div className="agente-promo" data-testid="agente-promo">
      <div>
        <span>
          <Gift size={18} aria-hidden="true" />
          {t.tarjeta}
        </span>
        <strong data-testid="agente-promo-disponible">
          {formatearMonto(promo.disponible, promo.moneda, idioma)}
        </strong>
        <small>{sinEntrega ? t.tarjetaAyudaOperaciones : t.tarjetaAyuda}</small>
      </div>
      <button
        type="button"
        className="boton"
        data-testid="agente-ir-promo"
        disabled={promo.disponible <= 0}
        onClick={alDar}
      >
        {t.dar}
      </button>
    </div>
  );
}

export function DarPromo({
  idioma,
  cuenta,
  promo,
  alCambiar,
  alVolver,
}: {
  idioma: Idioma;
  cuenta: string;
  promo: EstadoPromo | null;
  alCambiar: (p: EstadoPromo) => void;
  alVolver: () => void;
}) {
  const t = enIdioma(TEXTOS_PROMO, idioma);
  const tc = textosCaja(idioma);
  const ta = enIdioma(TEXTOS_AGENTE, idioma);
  const b = useBorrador({
    formulario: 'agente-promo',
    cuenta,
    inicial: { telefono: '', codigo: '', monto: '', motivo: '', prueba: '' },
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const [tipo, setTipo] = useState<'conductor' | 'cliente'>('conductor');
  const [persona, setPersona] = useState<Persona | null>(null);
  const [foto, setFoto] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [revisando, setRevisando] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [hecho, setHecho] = useState<MovimientoPromo | null>(null);
  const idem = useRef(crypto.randomUUID());
  const moneda = promo?.moneda ?? 'USD';
  const dinero = (c: number) => formatearMonto(c, moneda, idioma);
  const centavos = Math.round(Number(v.monto.replace(',', '.')) * 100);
  const disponible = promo?.disponible ?? 0;
  const montoOk = Number.isSafeInteger(centavos) && centavos > 0 && centavos <= disponible;
  const motivoOk = v.motivo.trim().length >= 10;
  const pruebaOk = !v.prueba.trim() || /^https:\/\/\S+$/.test(v.prueba.trim());
  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setOcupado(true);
    try {
      const r = await pedir<{ persona: Persona }>('POST', '/datos/agent/promo/find', {
        tipo,
        ...(v.codigo.trim() ? { codigo: v.codigo.trim() } : { telefono: v.telefono.trim() }),
      });
      setPersona(r.persona);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }
  async function subir(archivo: File | undefined) {
    if (!archivo) return;
    setError('');
    setSubiendo(true);
    try {
      const r = await subirFotoAgente<{ prueba: string }>(archivo, '/datos/agent/promo/proof');
      setFoto(r.prueba);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setSubiendo(false);
    }
  }
  async function dar() {
    if (!persona || !montoOk || !motivoOk || ocupado) return;
    setError('');
    setOcupado(true);
    try {
      const r = await pedir<{ recibo: MovimientoPromo; promo: EstadoPromo }>(
        'POST',
        '/datos/agent/promo/grants',
        {
          personaId: persona.id,
          tipo: persona.tipo,
          monto: centavos,
          motivo: v.motivo.trim(),
          prueba: foto || v.prueba.trim(),
          idem: idem.current,
          pin,
        },
      );
      await b.limpiar();
      alCambiar(r.promo);
      setHecho(r.recibo);
    } catch (x) {
      setError(mensaje(x));
      setPin('');
      setRevisando(false);
    } finally {
      setOcupado(false);
    }
  }
  const otra = () => {
    idem.current = crypto.randomUUID();
    setHecho(null);
    setPersona(null);
    setRevisando(false);
    setPin('');
    setFoto('');
    setError('');
  };
  const errorVisible = error ? (
    <p className="error-general" role="alert">
      {error}
    </p>
  ) : null;
  return (
    <section className="agente-flujo" data-testid="agente-promo-dar">
      <h1>{t.titulo}</h1>
      {hecho ? (
        <div className="agente-recibo" data-testid="agente-promo-listo">
          <p className="exito">{t.listo(dinero(hecho.monto), hecho.nombre)}</p>
          <p className="pista">{t.avisoPersona}</p>
          <p className="pista">{`${t.motivo}: ${hecho.motivo}`}</p>
          <div className="agente-botones">
            <button type="button" className="boton" onClick={otra}>
              {t.otra}
            </button>
            <button type="button" className="enlace" onClick={alVolver}>
              {ta.volver}
            </button>
          </div>
        </div>
      ) : !persona ? (
        <form onSubmit={buscar} noValidate>
          <p className="pista">{t.disponible(dinero(disponible))}</p>
          {promo && disponible <= 0 ? <p className="agente-aviso">{t.sinSaldo}</p> : null}
          <fieldset className="agente-medio" data-testid="agente-promo-tipo">
            <legend>{t.paso}</legend>
            {(['conductor', 'cliente'] as const).map((x) => (
              <label key={x}>
                <input
                  type="radio"
                  name="agente-promo-tipo"
                  value={x}
                  checked={tipo === x}
                  disabled={x === 'cliente' && Boolean(promo?.soloConductores)}
                  onChange={() => setTipo(x)}
                />
                {x === 'conductor' ? t.conductor : t.cliente}
              </label>
            ))}
          </fieldset>
          {promo?.soloConductores ? <p className="pista">{t.soloConductores}</p> : null}
          <Campo
            casilla="celular"
            etiqueta={ta.telefono}
            tipo="tel"
            valor={v.telefono}
            cambiar={(x) => b.cambiar('telefono', x)}
            autoComplete="off"
            placeholder={ta.telefono}
          />
          <Campo
            etiqueta={ta.oCodigo}
            valor={v.codigo}
            cambiar={(x) => b.cambiar('codigo', x.toUpperCase())}
            autoComplete="off"
            placeholder={ta.oCodigo}
          />
          {errorVisible}
          <div className="agente-botones">
            <button
              type="submit"
              className="boton"
              data-testid="agente-promo-buscar"
              disabled={ocupado || (!v.telefono.trim() && !v.codigo.trim())}
            >
              {ocupado ? ta.enviando : ta.buscar}
            </button>
            <button type="button" className="enlace" onClick={alVolver}>
              {ta.volver}
            </button>
          </div>
        </form>
      ) : (
        <div className="agente-ficha" data-testid="agente-promo-ficha">
          <div className="agente-persona">
            <div>
              <small>{persona.tipo === 'conductor' ? t.conductor : t.cliente}</small>
              <strong>{persona.nombre}</strong>
              {persona.telefonoFinal ? (
                <span>{ta.telefonoFinal(persona.telefonoFinal)}</span>
              ) : null}
            </div>
          </div>
          {persona.propio ? (
            <>
              <p className="agente-aviso peligro" role="alert" data-testid="agente-promo-propio">
                {t.propio}
              </p>
              <div className="agente-botones">
                <button type="button" className="enlace" onClick={otra}>
                  {t.otra}
                </button>
              </div>
            </>
          ) : revisando ? (
            <div className="agente-confirmar" data-testid="agente-promo-confirmar">
              <p>{t.confirma(dinero(centavos), persona.nombre)}</p>
              <p className="pista">{`${t.motivo}: ${v.motivo.trim()}`}</p>
              <CampoPin
                id="agente-pin-promo"
                etiqueta={tc.pinConfirma}
                valor={pin}
                cambiar={setPin}
                autoFocus
              />
              {errorVisible}
              <div className="agente-botones">
                <button
                  type="button"
                  className="boton"
                  data-testid="agente-promo-dar-boton"
                  disabled={ocupado || pin.length !== 4}
                  onClick={() => void dar()}
                >
                  {ocupado ? t.dando : t.darBoton}
                </button>
                <button type="button" className="enlace" onClick={() => setRevisando(false)}>
                  {ta.volver}
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (montoOk && motivoOk && pruebaOk) setRevisando(true);
              }}
              noValidate
            >
              <Campo
                casilla="monto"
                etiqueta={t.monto}
                valor={v.monto}
                cambiar={(x) => b.cambiar('monto', x.replace(/[^\d.,]/g, ''))}
                autoComplete="off"
                placeholder="0.00"
              />
              <p className="pista">{t.disponible(dinero(disponible))}</p>
              <div className="campo">
                <label htmlFor="agente-promo-motivo">{t.motivo}</label>
                <div className="agente-ejemplos" data-testid="agente-promo-ejemplos">
                  {t.ejemplos.map((x) => (
                    <button
                      key={x}
                      type="button"
                      className={`boton secundario${v.motivo === x ? ' activo' : ''}`}
                      aria-pressed={v.motivo === x}
                      onClick={() => b.cambiar('motivo', x)}
                    >
                      {x}
                    </button>
                  ))}
                </div>
                <textarea
                  id="agente-promo-motivo"
                  data-testid="agente-promo-motivo"
                  rows={2}
                  maxLength={200}
                  value={v.motivo}
                  onChange={(e) => b.cambiar('motivo', e.target.value)}
                />
                <small className="pista">{t.motivoAyuda}</small>
              </div>
              <Campo
                etiqueta={t.prueba}
                tipo="url"
                valor={v.prueba}
                cambiar={(x) => b.cambiar('prueba', x.trim())}
                autoComplete="off"
                placeholder="https://"
              />
              <div className="campo agente-promo-foto">
                {foto ? (
                  <p className="exito">
                    {t.pruebaFotoLista}{' '}
                    <button type="button" className="enlace" onClick={() => setFoto('')}>
                      {t.quitarFoto}
                    </button>
                  </p>
                ) : (
                  <label>
                    {subiendo ? t.subiendo : t.pruebaFoto}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      disabled={subiendo}
                      onChange={(e) => void subir(e.target.files?.[0])}
                    />
                  </label>
                )}
              </div>
              {errorVisible}
              <div className="agente-botones">
                <button
                  type="submit"
                  className="boton"
                  data-testid="agente-promo-revisar"
                  disabled={!montoOk || !motivoOk || !pruebaOk || subiendo}
                >
                  {t.revisar}
                </button>
                <button type="button" className="enlace" onClick={otra}>
                  {t.otra}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
      <HistorialPromo idioma={idioma} promo={promo} />
    </section>
  );
}

function HistorialPromo({ idioma, promo }: { idioma: Idioma; promo: EstadoPromo | null }) {
  const t = enIdioma(TEXTOS_PROMO, idioma);
  if (!promo) return null;
  const nombreConcepto = (m: MovimientoPromo) =>
    m.concepto === 'entrega'
      ? m.nombre
      : m.concepto === 'carga'
        ? t.carga
        : m.concepto === 'retiro'
          ? t.retiro
          : t.devolucion;
  return (
    <div className="agente-promo-historial" data-testid="agente-promo-historial">
      <h2>{t.historial}</h2>
      {promo.movimientos.length ? (
        <ul>
          {promo.movimientos.map((m) => (
            <li key={m.id} data-concepto={m.concepto}>
              <div>
                <strong>{nombreConcepto(m)}</strong>
                <small>
                  {fechaCorta(m.creadoEn, idioma)}
                  {m.concepto === 'entrega' ? ` · ${m.motivo}` : ''}
                  {m.conPrueba ? ` · ${t.conPrueba}` : ''}
                </small>
              </div>
              <span
                className={m.concepto === 'entrega' || m.concepto === 'retiro' ? 'sale' : 'entra'}
              >
                {`${m.concepto === 'entrega' || m.concepto === 'retiro' ? '−' : '+'}${formatearMonto(m.monto, m.moneda, idioma)}`}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pista">{t.sinHistorial}</p>
      )}
    </div>
  );
}

import { useRef, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  dolaresDeLocal,
  montoDeBanco,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from '../panel/AvisoBorrador';
import { Campo } from '../panel/CampoClave';
import { reducirFoto } from '../panel/SubirFoto';
import { CampoPin } from './Caja';
import type { Recarga } from './Recargas';
import { pedir, subirFotoAgente } from './zonaPanel';

/**
 * C-RECARGA-SIN-COMPROBANTE (30 dic 2026, Richard: «Sí, con candados») — países con pago móvil.
 * «Un conductor me pagó y no aparece aquí»: el Gerente busca al conductor, escribe lo que ve en su
 * banco con su captura y confirma con su PIN. El botón solo existe si el servidor manda la opción.
 */
export type OpcionSinComprobante = {
  minimo: number;
  maximo: number;
  tasa: { tasa: number; fecha: string } | null;
};

const TEXTOS = {
  es: {
    abrir: 'Un conductor me pagó y no aparece aquí',
    ayuda:
      'Úsalo solo si el pago ya está en tu banco y el conductor no pudo enviar su comprobante. El saldo sale de tu cuenta, como en cualquier venta.',
    paso: (n: number) => `Paso ${n} de 3`,
    buscar: 'Busca al conductor',
    celular: 'Celular del conductor',
    seguir: 'Seguir',
    conductor: 'Conductor',
    termina: (x: string) => `Teléfono terminado en ${x}`,
    otro: 'No es este conductor',
    pago: 'El pago que ves en tu banco',
    bs: 'Bolívares que llegaron',
    referencia: 'Número de referencia completo',
    captura: 'Captura del pago en tu banco',
    tomar: 'Tomar foto',
    galeria: 'Elegir de la galería',
    lista: 'Captura lista',
    falta: 'Adjunta la captura del pago.',
    subiendo: 'Subiendo la captura…',
    recibe: 'El conductor recibe',
    invalido: 'Escribe el monto como sale en tu banco. Por ejemplo: 2.000,00',
    bajo: (m: string) => `La recarga mínima es de ${m}.`,
    alto: (m: string) => `Aquí puedes acreditar hasta ${m} de una vez.`,
    refCorta: 'Escribe la referencia completa: al menos seis cifras.',
    sinTasa: 'Todavía no hay tasa del día. Intenta de nuevo en unos minutos.',
    sinSaldo: 'No tienes saldo para vender en este momento. Pídele a Divoox que te lo recargue.',
    confirma: 'Revisa y confirma',
    pin: 'Escribe tu PIN para confirmar',
    acreditar: (m: string, c: string) => `Acreditar ${m} a ${c}`,
    esOtro: (m: string, c: string) => `Es otro pago: acreditar ${m} a ${c}`,
    corregir: 'Corregir',
    cancelar: 'Cancelar',
    momento: 'Un momento…',
    hecho: (m: string, c: string) => `Listo: ${m} ya están en la cuenta de ${c}.`,
  },
  en: {
    abrir: 'A driver paid me and it is not here',
    ayuda:
      'Use it only if the payment is already in your bank and the driver could not send the receipt. The balance comes out of your account, like any sale.',
    paso: (n: number) => `Step ${n} of 3`,
    buscar: 'Find the driver',
    celular: 'Driver’s phone',
    seguir: 'Continue',
    conductor: 'Driver',
    termina: (x: string) => `Phone ending in ${x}`,
    otro: 'This is not the driver',
    pago: 'The payment you see in your bank',
    bs: 'Bolívares that arrived',
    referencia: 'Full reference number',
    captura: 'Screenshot of the payment in your bank',
    tomar: 'Take a photo',
    galeria: 'Choose from gallery',
    lista: 'Screenshot ready',
    falta: 'Attach the payment screenshot.',
    subiendo: 'Uploading the screenshot…',
    recibe: 'The driver receives',
    invalido: 'Enter the amount as your bank shows it. For example: 2,000.00',
    bajo: (m: string) => `The minimum top-up is ${m}.`,
    alto: (m: string) => `Here you can credit up to ${m} at a time.`,
    refCorta: 'Enter the full reference: at least six digits.',
    sinTasa: 'There is no exchange rate for today yet. Try again in a few minutes.',
    sinSaldo: 'You have no balance to sell right now. Ask Divoox to top it up.',
    confirma: 'Review and confirm',
    pin: 'Enter your PIN to confirm',
    acreditar: (m: string, c: string) => `Credit ${m} to ${c}`,
    esOtro: (m: string, c: string) => `It is another payment: credit ${m} to ${c}`,
    corregir: 'Fix it',
    cancelar: 'Cancel',
    momento: 'One moment…',
    hecho: (m: string, c: string) => `Done: ${m} are now in ${c}’s account.`,
  },
};

type Conductor = { id: string; nombre: string; telefonoFinal: string };
const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
const bsTexto = (c: number, idioma: Idioma) =>
  `Bs ${(c / 100).toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function PagoSinComprobante({
  opcion,
  idioma,
  dinero,
  alTerminar,
  alActualizar,
}: {
  opcion: OpcionSinComprobante;
  idioma: Idioma;
  dinero: (c: number) => string;
  alTerminar: (texto: string) => void;
  /** Vuelve a leer la tasa, los topes y las últimas atendidas. */
  alActualizar: () => void;
}) {
  const t = TEXTOS[idioma === 'en' ? 'en' : 'es'];
  const b = useBorrador({
    formulario: 'pago-sin-comprobante',
    cuenta: 'gerente',
    inicial: { telefono: '', bs: '', referencia: '' },
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const [abierto, setAbierto] = useState(false);
  const [conductor, setConductor] = useState<Conductor | null>(null);
  const [captura, setCaptura] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [revisando, setRevisando] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [esOtroPago, setEsOtroPago] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  // Una llave por intento: con la red caída el mismo toque termina el mismo pago, no hace otro.
  const idem = useRef(crypto.randomUUID());

  const bs = montoDeBanco(v.bs);
  const saldo = bs && opcion.tasa ? dolaresDeLocal(bs, opcion.tasa.tasa) : null;
  const falloMonto = !v.bs.trim()
    ? ''
    : saldo === null
      ? t.invalido
      : saldo < opcion.minimo
        ? t.bajo(dinero(opcion.minimo))
        : saldo > opcion.maximo
          ? t.alto(dinero(opcion.maximo))
          : '';
  const refOk = v.referencia.replace(/[^A-Za-z0-9]/g, '').replace(/^0+/, '').length >= 6;
  const listo = Boolean(bs && saldo && !falloMonto && refOk && captura);
  const bloqueo = !opcion.tasa ? t.sinTasa : opcion.maximo < opcion.minimo ? t.sinSaldo : '';

  function cerrar() {
    setAbierto(false);
    setConductor(null);
    setCaptura('');
    setRevisando(false);
    setPin('');
    setError('');
    setEsOtroPago(false);
    idem.current = crypto.randomUUID();
  }
  /** Cancelar borra lo escrito (era de ese conductor) y mira si el último toque sí alcanzó a guardar. */
  function cancela() {
    void b.limpiar();
    cerrar();
    alActualizar();
  }
  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    if (ocupado || !v.telefono.trim()) return;
    setError('');
    setOcupado(true);
    try {
      const r = await pedir<{ conductor: Conductor }>('POST', '/datos/agent/drivers/find', {
        telefono: v.telefono.trim(),
      });
      setConductor(r.conductor);
      setCaptura('');
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }
  async function subir(archivo: File | undefined) {
    if (!archivo || !conductor || subiendo) return;
    setError('');
    setSubiendo(true);
    setCaptura('');
    try {
      const r = await subirFotoAgente<{ captura: string }>(
        await reducirFoto(archivo),
        `/datos/agent/recharges/missing/photo?conductor=${encodeURIComponent(conductor.id)}`,
      );
      setCaptura(r.captura);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setSubiendo(false);
    }
  }
  function elegida(e: React.ChangeEvent<HTMLInputElement>) {
    void subir(e.target.files?.[0]);
    // Vacía la casilla: si falló, elegir la MISMA foto vuelve a intentarlo.
    e.target.value = '';
  }
  async function acreditar() {
    if (ocupado || !listo || !conductor || !opcion.tasa) return;
    setError('');
    setOcupado(true);
    try {
      const r = await pedir<{ recarga: Recarga }>('POST', '/datos/agent/recharges/missing', {
        idem: idem.current,
        conductorId: conductor.id,
        bs,
        tasaVista: opcion.tasa.tasa,
        referencia: v.referencia.trim(),
        captura,
        ...(esOtroPago ? { esOtroPago } : {}),
        pin,
      });
      const texto = t.hecho(dinero(r.recarga.acreditado ?? r.recarga.monto), conductor.nombre);
      await b.limpiar();
      cerrar();
      alTerminar(texto);
    } catch (x) {
      setError(mensaje(x));
      setPin('');
      // Con respuesta clara del servidor no quedó nada hecho: lo próximo es otro intento.
      if (x instanceof ErrorApi && x.estado >= 400 && x.estado < 500)
        idem.current = crypto.randomUUID();
      if (x instanceof ErrorApi && x.campo === 'efectivo') setEsOtroPago(true);
      // La tasa, el tope o el saldo cambiaron: se leen otra vez y la pantalla muestra lo de ahora.
      if (x instanceof ErrorApi && ['tasa', 'bs', 'saldo'].includes(x.campo ?? '')) alActualizar();
    } finally {
      setOcupado(false);
    }
  }

  if (!abierto)
    return (
      <button
        type="button"
        className="boton secundario pago-suelto-abrir"
        data-testid="sin-comprobante-abrir"
        onClick={() => setAbierto(true)}
      >
        {t.abrir}
      </button>
    );
  const paso = !conductor ? 1 : revisando ? 3 : 2;
  const cancelar = (
    <button type="button" className="enlace" disabled={ocupado || subiendo} onClick={cancela}>
      {t.cancelar}
    </button>
  );
  const fallo = error ? (
    <p className="error-general" role="alert">
      {error}
    </p>
  ) : null;
  return (
    <article className="agente-op-bloque pago-suelto" data-testid="sin-comprobante">
      <h2>{t.abrir}</h2>
      <p className="pista">{t.ayuda}</p>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      {bloqueo ? (
        <>
          <p className="agente-aviso" role="status">
            {bloqueo}
          </p>
          {cancelar}
        </>
      ) : (
        <>
          <small className="pago-suelto-paso">{t.paso(paso)}</small>
          <h3>{paso === 1 ? t.buscar : paso === 2 ? t.pago : t.confirma}</h3>
          {conductor ? (
            <p className="pago-suelto-persona" data-testid="sin-comprobante-conductor">
              <small>{t.conductor}</small>
              <strong>{conductor.nombre}</strong>
              <span>{t.termina(conductor.telefonoFinal)}</span>
            </p>
          ) : null}
          {paso === 1 ? (
            <form onSubmit={buscar} noValidate>
              <Campo
                casilla="celular"
                etiqueta={t.celular}
                tipo="tel"
                valor={v.telefono}
                cambiar={(x) => b.cambiar('telefono', x)}
                autoComplete="off"
              />
              {fallo}
              <div className="agente-botones">
                <button type="submit" className="boton" disabled={ocupado || !v.telefono.trim()}>
                  {ocupado ? t.momento : t.seguir}
                </button>
                {cancelar}
              </div>
            </form>
          ) : paso === 2 ? (
            <>
              <label className="campo">
                {t.bs}
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  maxLength={20}
                  value={v.bs}
                  data-testid="sin-comprobante-bs"
                  aria-invalid={Boolean(falloMonto)}
                  onChange={(e) => b.cambiar('bs', e.target.value.replace(/[^\d.,]/g, ''))}
                />
                {falloMonto ? <small className="error-campo">{falloMonto}</small> : null}
              </label>
              {saldo && !falloMonto ? (
                <p className="recarga-recibido-saldo" data-testid="sin-comprobante-saldo">
                  {t.recibe} <strong className="texto-exito">{dinero(saldo)}</strong>
                </p>
              ) : null}
              <label className="campo">
                {t.referencia}
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={40}
                  value={v.referencia}
                  data-testid="sin-comprobante-referencia"
                  onChange={(e) => b.cambiar('referencia', e.target.value)}
                />
                {v.referencia && !refOk ? (
                  <small className="error-campo">{t.refCorta}</small>
                ) : null}
              </label>
              <div className="campo">
                <span>{t.captura}</span>
                <div className="agente-botones">
                  <label className="boton secundario">
                    {t.tomar}
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      hidden
                      onChange={elegida}
                    />
                  </label>
                  <label className="boton secundario">
                    {t.galeria}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      data-testid="sin-comprobante-captura"
                      onChange={elegida}
                    />
                  </label>
                </div>
                <small className={captura ? 'pista exito' : 'pista'} role="status">
                  {subiendo ? t.subiendo : captura ? t.lista : t.falta}
                </small>
              </div>
              {fallo}
              <div className="agente-botones">
                <button
                  type="button"
                  className="boton"
                  data-testid="sin-comprobante-revisar"
                  disabled={!listo || subiendo}
                  onClick={() => {
                    setError('');
                    setRevisando(true);
                  }}
                >
                  {t.seguir}
                </button>
                <button
                  type="button"
                  className="enlace"
                  disabled={subiendo}
                  onClick={() => {
                    setError('');
                    setConductor(null);
                  }}
                >
                  {t.otro}
                </button>
                {cancelar}
              </div>
            </>
          ) : (
            <>
              <p className="recarga-recibido-saldo">
                {t.recibe} <strong className="texto-exito">{dinero(saldo ?? 0)}</strong>
                <br />
                {bsTexto(bs ?? 0, idioma)} · {v.referencia.trim()}
              </p>
              <CampoPin
                id="sin-comprobante-pin"
                etiqueta={t.pin}
                valor={pin}
                cambiar={setPin}
                autoFocus
              />
              {falloMonto ? <p className="error-campo">{falloMonto}</p> : null}
              {fallo}
              <div className="agente-botones">
                <button
                  type="button"
                  className="boton exito"
                  data-testid="sin-comprobante-acreditar"
                  disabled={ocupado || !listo || pin.length !== 4}
                  onClick={() => void acreditar()}
                >
                  {ocupado
                    ? t.momento
                    : (esOtroPago ? t.esOtro : t.acreditar)(
                        dinero(saldo ?? 0),
                        conductor?.nombre ?? '',
                      )}
                </button>
                <button
                  type="button"
                  className="enlace"
                  disabled={ocupado}
                  onClick={() => {
                    setError('');
                    setPin('');
                    setEsOtroPago(false);
                    setRevisando(false);
                  }}
                >
                  {t.corregir}
                </button>
                {cancelar}
              </div>
            </>
          )}
        </>
      )}
    </article>
  );
}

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
 * C-CUPON-COMIDA (25 dic 2026): el generador de cupones de comida. Divoox le compra la comida a un
 * restaurante y regala vales de UN solo uso: el cliente escribe el código al pagar, la comida no se
 * le cobra y solo le paga la carrera al repartidor. Aquí se crea el lote, se ve cada código con su
 * estado y se manda el ticket por WhatsApp o por correo.
 */
const T = {
  es: {
    titulo: 'Cupones de comida',
    ayuda:
      'Vales de un solo uso que pagan la comida de un restaurante (Divoox ya se la compró). El cliente escribe el código al pagar: la comida no se le cobra y solo le paga la carrera al conductor. Si pide de más, la diferencia se la paga al restaurante.',
    restaurante: 'Restaurante',
    elige: 'Elige un restaurante',
    sinRestaurantes:
      'Todavía no hay restaurantes aprobados con carta donde la comida se pague directo al restaurante.',
    valor: 'Cuánto cubre cada cupón',
    valorPista: (tope: string) => `El precio de la comida que regalas. Como mucho ${tope}.`,
    cantidad: 'Cuántos cupones',
    cantidadPista: (n: number) => `Entre 1 y ${n}. Cada uno sirve una sola vez.`,
    nota: 'Nota para el equipo (no la ve el cliente)',
    vence: 'Último día que sirve (vacío = no vence)',
    crear: 'Crear los cupones',
    creando: 'Creando…',
    creados: (n: number, r: string) => `Listo: ${n} cupones para ${r}.`,
    lista: 'Cupones creados',
    sinCupones: 'Todavía no hay cupones de comida.',
    codigo: 'Código',
    cubre: 'Cubre',
    estado: 'Estado',
    ticket: 'Ticket',
    estados: {
      libre: 'Sin usar',
      apartado: 'Pedido en curso',
      usado: 'Usado',
      vencido: 'Vencido',
      anulado: 'Anulado',
    } as Record<string, string>,
    whatsapp: 'WhatsApp',
    correo: 'Correo',
    copiar: 'Copiar',
    copiado: 'Copiado',
    anular: 'Anular',
    anulado: 'Cupón anulado.',
    asunto: 'Tu cupón de comida de Divoox',
    mensaje: (codigo: string, monto: string, r: string, vence: string | null) =>
      [
        `Tienes un cupón de comida de Divoox por ${monto} en ${r}.`,
        '',
        `Tu código: ${codigo}`,
        '',
        'Cómo usarlo:',
        `1. Abre la app Divoox y pide en ${r}.`,
        '2. En tu carrito, escribe el código en «Cupón».',
        '3. La comida va por cuenta de Divoox. Solo le pagas la carrera al conductor.',
        '',
        vence ? `Sirve una sola vez, hasta el ${vence}.` : 'Sirve una sola vez.',
      ].join('\n'),
  },
  en: {
    titulo: 'Food coupons',
    ayuda:
      'Single-use vouchers that pay for the food at one restaurant (Divoox already bought it). The customer enters the code at checkout: the food is not charged and they only pay the delivery to the driver. If they order more, they pay the difference to the restaurant.',
    restaurante: 'Restaurant',
    elige: 'Choose a restaurant',
    sinRestaurantes:
      'There are no approved restaurants with a menu yet where food is paid directly to the restaurant.',
    valor: 'How much each coupon covers',
    valorPista: (tope: string) => `The price of the food you are gifting. At most ${tope}.`,
    cantidad: 'How many coupons',
    cantidadPista: (n: number) => `Between 1 and ${n}. Each one works once.`,
    nota: 'Note for the team (the customer does not see it)',
    vence: 'Last day it works (empty = no expiry)',
    crear: 'Create the coupons',
    creando: 'Creating…',
    creados: (n: number, r: string) => `Done: ${n} coupons for ${r}.`,
    lista: 'Coupons created',
    sinCupones: 'There are no food coupons yet.',
    codigo: 'Code',
    cubre: 'Covers',
    estado: 'Status',
    ticket: 'Ticket',
    estados: {
      libre: 'Unused',
      apartado: 'Order in progress',
      usado: 'Used',
      vencido: 'Expired',
      anulado: 'Voided',
    } as Record<string, string>,
    whatsapp: 'WhatsApp',
    correo: 'Email',
    copiar: 'Copy',
    copiado: 'Copied',
    anular: 'Void',
    anulado: 'Coupon voided.',
    asunto: 'Your Divoox food coupon',
    mensaje: (codigo: string, monto: string, r: string, vence: string | null) =>
      [
        `You have a Divoox food coupon for ${monto} at ${r}.`,
        '',
        `Your code: ${codigo}`,
        '',
        'How to use it:',
        `1. Open the Divoox app and order from ${r}.`,
        '2. In your cart, enter the code under "Coupon".',
        '3. The food is on Divoox. You only pay the delivery to the driver.',
        '',
        vence ? `It works once, until ${vence}.` : 'It works once.',
      ].join('\n'),
  },
};

type Cupon = {
  codigo: string;
  lote: string;
  restaurante: string;
  valor: number;
  moneda: string;
  nota: string;
  venceEn: string | null;
  estado: string;
};
type Datos = {
  topes: { valorMaximo: number; porLote: number };
  restaurantes: { id: string; nombre: string; ciudad: string; moneda: string }[];
  cupones: Cupon[];
};

const INICIAL = { restauranteId: '', valor: '', cantidad: '10', nota: '', vence: '' };

export function CuponesComida({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [creando, setCreando] = useState(false);
  const [copiado, setCopiado] = useState('');
  const [vuelta, setVuelta] = useState(0);
  const b = useBorrador({
    formulario: 'cupones-comida',
    cuenta: 'superadmin',
    inicial: INICIAL,
    almacen: almacenNavegador,
  });
  useEffect(() => {
    let vivo = true;
    pedir<Datos>('GET', '/datos/admin/cupones-comida')
      .then((d) => {
        // Un servidor que todavía no trae la lista (publicación a medias) no rompe la pantalla.
        if (vivo)
          setDatos({
            topes: d.topes ?? { valorMaximo: 2000, porLote: 100 },
            restaurantes: d.restaurantes ?? [],
            cupones: d.cupones ?? [],
          });
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, [vuelta]);
  if (!datos)
    return error ? (
      <p className="error-general" role="alert">
        {error}
      </p>
    ) : null;

  const dinero = (c: number, moneda: string) => formatearMonto(c, moneda, idioma);
  const centavos = Math.round(Number(b.valores.valor.replace(',', '.')) * 100);
  const cantidad = Number(b.valores.cantidad);
  const listo =
    Boolean(b.valores.restauranteId) &&
    Number.isInteger(centavos) &&
    centavos > 0 &&
    centavos <= datos.topes.valorMaximo &&
    Number.isInteger(cantidad) &&
    cantidad >= 1 &&
    cantidad <= datos.topes.porLote;

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    if (!listo || creando) return;
    setError('');
    setOk('');
    setCreando(true);
    try {
      const r = await pedir<{ restaurante: string; codigos: string[] }>(
        'POST',
        '/datos/admin/cupones-comida',
        {
          restauranteId: b.valores.restauranteId,
          valor: centavos,
          cantidad,
          nota: b.valores.nota,
          vence: b.valores.vence || null,
        },
      );
      setOk(t.creados(r.codigos.length, r.restaurante));
      await b.empezarDeNuevo();
      setVuelta((n) => n + 1);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setCreando(false);
    }
  }

  async function anular(codigo: string) {
    setError('');
    setOk('');
    try {
      await pedir('POST', '/datos/admin/cupones-comida/anular', { codigo });
      setOk(t.anulado);
      setVuelta((n) => n + 1);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  const texto = (c: Cupon) =>
    t.mensaje(
      c.codigo,
      dinero(c.valor, c.moneda),
      c.restaurante,
      c.venceEn ? c.venceEn.slice(0, 10) : null,
    );

  return (
    <section data-testid="cupones-comida">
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
      {datos.restaurantes.length === 0 ? (
        <p className="pista">{t.sinRestaurantes}</p>
      ) : (
        <>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <form
            className="formulario tarjeta-form"
            onSubmit={(e) => void crear(e)}
            noValidate
            data-testid="cupones-comida-crear"
          >
            <label className="campo">
              {t.restaurante}
              <select
                value={b.valores.restauranteId}
                onChange={(e) => b.cambiar('restauranteId', e.target.value)}
              >
                <option value="">{t.elige}</option>
                {datos.restaurantes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nombre} · {r.ciudad}
                  </option>
                ))}
              </select>
            </label>
            <label className="campo">
              {t.valor}
              <input
                inputMode="decimal"
                value={b.valores.valor}
                onChange={(e) => b.cambiar('valor', e.target.value)}
              />
              <span className="pista">{t.valorPista(dinero(datos.topes.valorMaximo, 'USD'))}</span>
            </label>
            <label className="campo">
              {t.cantidad}
              <input
                inputMode="numeric"
                value={b.valores.cantidad}
                onChange={(e) => b.cambiar('cantidad', e.target.value.replace(/\D/g, ''))}
              />
              <span className="pista">{t.cantidadPista(datos.topes.porLote)}</span>
            </label>
            <label className="campo">
              {t.vence}
              <input
                type="date"
                value={b.valores.vence}
                onChange={(e) => b.cambiar('vence', e.target.value)}
              />
            </label>
            <label className="campo">
              {t.nota}
              <input
                value={b.valores.nota}
                maxLength={120}
                onChange={(e) => b.cambiar('nota', e.target.value)}
              />
            </label>
            <button type="submit" className="boton" disabled={!listo || creando}>
              {creando ? t.creando : t.crear}
            </button>
          </form>
        </>
      )}

      <h4>{t.lista}</h4>
      {datos.cupones.length === 0 ? (
        <p className="pista">{t.sinCupones}</p>
      ) : (
        <div className="tabla-ancha">
          <table className="tabla" aria-label={t.lista}>
            <thead>
              <tr>
                <th>{t.codigo}</th>
                <th>{t.restaurante}</th>
                <th>{t.cubre}</th>
                <th>{t.estado}</th>
                <th>{t.ticket}</th>
              </tr>
            </thead>
            <tbody>
              {datos.cupones.map((c) => (
                <tr key={c.codigo} data-testid="cupon-comida-fila">
                  <td>
                    <strong>{c.codigo}</strong>
                  </td>
                  <td>{c.restaurante}</td>
                  <td>{dinero(c.valor, c.moneda)}</td>
                  <td>{t.estados[c.estado] ?? c.estado}</td>
                  <td>
                    {c.estado === 'libre' ? (
                      <span>
                        <a
                          className="enlace-boton"
                          href={`https://wa.me/?text=${encodeURIComponent(texto(c))}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {t.whatsapp}
                        </a>{' '}
                        <a
                          className="enlace-boton"
                          href={`mailto:?subject=${encodeURIComponent(t.asunto)}&body=${encodeURIComponent(texto(c))}`}
                        >
                          {t.correo}
                        </a>{' '}
                        <button
                          type="button"
                          className="enlace-boton"
                          onClick={() => {
                            void navigator.clipboard.writeText(texto(c)).then(() => {
                              setCopiado(c.codigo);
                            });
                          }}
                        >
                          {copiado === c.codigo ? t.copiado : t.copiar}
                        </button>{' '}
                        <button
                          type="button"
                          className="enlace-boton"
                          onClick={() => void anular(c.codigo)}
                        >
                          {t.anular}
                        </button>
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

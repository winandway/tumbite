import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  lineasTiqueCuponComida,
  montoACentavos,
  textoTiqueCuponComida,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from '../panel/AvisoBorrador';
import { BotonCamara } from '../panel/camara';
import { pedir, subirFotoAgente } from './zonaPanel';

/**
 * C-CUPON-COMIDA-GERENTE (26 dic 2026, Richard: «dejarlo abierto para que el mismo gerente agregue los
 * datos y genere el cupón con el precio correcto… poner exactamente qué combo lleva el cupón») — todos
 * los países con pago directo al comercio. En la pestaña Comercios de SU panel, el Gerente de Zona
 * anota los combos que le compró a un comercio de su ciudad y saca los cupones: cada uno es un tique
 * para WhatsApp o para imprimir. El servidor decide sus ciudades, sus topes y si puede: aquí solo se
 * muestra.
 */
type Cupon = {
  codigo: string;
  lote: string;
  restaurante: string;
  valor: number;
  moneda: string;
  /** «apartado»: ya está en un pedido que todavía no se entregó. */
  estado: 'libre' | 'apartado' | 'usado' | 'anulado';
  venceEn: string | null;
  combo: string;
};
type Datos = {
  topes: {
    porLote: number;
    porDia: number;
    sinUsar: number;
    diasMaximo: number;
    valorMaximo: number;
  };
  uso: { hoy: number; sinUsar: number };
  fechas?: { hoy: string; maximo: string };
  comercios: { id: string; nombre: string; ciudad: string; moneda: string }[];
  cupones: Cupon[];
};

const T = {
  es: {
    titulo: 'Cupones de comida',
    ayuda:
      'Cuando le compras combos a un comercio de tu ciudad, anótalos aquí y saca un cupón por cada combo. Tú le pagas al comercio; Divoox solo lo deja anotado. Quien use el cupón recibe la comida gratis y le paga la carrera al conductor.',
    sinComercios:
      'Todavía no hay un comercio aprobado y con su carta en tu ciudad. Ayuda a uno a subir sus productos y vuelve.',
    comercio: 'Comercio',
    elige: 'Elige el comercio',
    combo: 'Qué combo lleva el cupón',
    comboPista: 'Como lo va a leer la persona. Por ejemplo: «Perro caliente con refresco».',
    valor: 'Precio de cada combo (en dólares)',
    valorPista: (max: string) => `El precio que acordaste con el comercio. Máximo ${max}.`,
    cantidad: 'Cuántos combos compraste',
    cantidadPista: (lote: number, quedan: number) =>
      `Hasta ${lote} por vez. Hoy puedes generar ${quedan} más.`,
    vence: 'Sirven hasta',
    vencePista: (dias: number) => `Como mucho ${dias} días.`,
    captura: 'Captura del pago al comercio',
    capturaPista: 'La foto o captura del pago que le hiciste al comercio por estos combos.',
    subir: 'Subir captura',
    cambiar: 'Cambiar captura',
    subiendo: 'Subiendo…',
    capturaLista: 'Captura cargada',
    total: (monto: string) => `Total que le pagaste al comercio: ${monto}`,
    generar: 'Generar cupones',
    generando: 'Generando…',
    creados: (n: number, r: string) =>
      n === 1 ? `Listo: 1 cupón para ${r}.` : `Listo: ${n} cupones para ${r}.`,
    falta: {
      comercio: 'Elige el comercio.',
      combo: 'Escribe qué combo lleva el cupón.',
      valor: 'Escribe el precio de cada combo.',
      cantidad: 'Escribe cuántos combos compraste.',
      vence: 'Elige hasta qué día sirven.',
      captura: 'Sube la captura del pago al comercio.',
    },
    lotes: 'Tus cupones',
    sinLotes: 'Todavía no generaste cupones.',
    uso: (libres: number, usados: number) => `${libres} sin usar · ${usados} usados`,
    verTiques: 'Ver los tiques',
    ocultar: 'Ocultar',
    imprimir: 'Imprimir los tiques',
    anular: 'Anular los que no se usaron',
    anulados: (n: number) => (n === 1 ? 'Se anuló 1 cupón.' : `Se anularon ${n} cupones.`),
    whatsapp: 'Enviar por WhatsApp',
    copiar: 'Copiar',
    copiado: 'Copiado',
    usado: 'Usado',
    apartado: 'En un pedido',
    anulado: 'Anulado',
    codigo: 'Código',
  },
  en: {
    titulo: 'Food coupons',
    ayuda:
      'When you buy combos from a business in your city, record them here and get one coupon per combo. You pay the business; Divoox only records it. Whoever uses the coupon gets the food free and pays the driver for the delivery.',
    sinComercios:
      'There is no approved business with a menu in your city yet. Help one add its items and come back.',
    comercio: 'Business',
    elige: 'Choose the business',
    combo: 'Which combo the coupon is for',
    comboPista: 'As the person will read it. For example: “Hot dog with a soda”.',
    valor: 'Price of each combo (in dollars)',
    valorPista: (max: string) => `The price you agreed with the business. Maximum ${max}.`,
    cantidad: 'How many combos you bought',
    cantidadPista: (lote: number, quedan: number) =>
      `Up to ${lote} at a time. Today you can generate ${quedan} more.`,
    vence: 'Valid until',
    vencePista: (dias: number) => `At most ${dias} days.`,
    captura: 'Proof of payment to the business',
    capturaPista:
      'The photo or screenshot of the payment you made to the business for these combos.',
    subir: 'Upload proof',
    cambiar: 'Change proof',
    subiendo: 'Uploading…',
    capturaLista: 'Proof uploaded',
    total: (monto: string) => `Total you paid the business: ${monto}`,
    generar: 'Generate coupons',
    generando: 'Generating…',
    creados: (n: number, r: string) =>
      n === 1 ? `Done: 1 coupon for ${r}.` : `Done: ${n} coupons for ${r}.`,
    falta: {
      comercio: 'Choose the business.',
      combo: 'Write which combo the coupon is for.',
      valor: 'Write the price of each combo.',
      cantidad: 'Write how many combos you bought.',
      vence: 'Choose until which day they are valid.',
      captura: 'Upload the proof of payment to the business.',
    },
    lotes: 'Your coupons',
    sinLotes: 'You have not generated coupons yet.',
    uso: (libres: number, usados: number) => `${libres} unused · ${usados} used`,
    verTiques: 'See the tickets',
    ocultar: 'Hide',
    imprimir: 'Print the tickets',
    anular: 'Void the unused ones',
    anulados: (n: number) => (n === 1 ? '1 coupon was voided.' : `${n} coupons were voided.`),
    whatsapp: 'Send on WhatsApp',
    copiar: 'Copy',
    copiado: 'Copied',
    usado: 'Used',
    apartado: 'In an order',
    anulado: 'Voided',
    codigo: 'Code',
  },
};
export const TEXTOS_CUPONES_GERENTE = T;

const INICIAL = { restauranteId: '', combo: '', valor: '', cantidad: '', vence: '', captura: '' };

/** Los cupones agrupados por lote, en el orden en que llegan (lo más nuevo arriba). */
export function lotesDe(cupones: Cupon[]) {
  const lotes = new Map<string, Cupon[]>();
  for (const c of cupones) lotes.set(c.lote, [...(lotes.get(c.lote) ?? []), c]);
  return [...lotes.entries()].map(([lote, suyos]) => ({ lote, cupones: suyos }));
}

function Tique({ c, idioma }: { c: Cupon; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [copiado, setCopiado] = useState(false);
  const datos = {
    codigo: c.codigo,
    valor: c.valor,
    moneda: c.moneda,
    restaurante: c.restaurante,
    combo: c.combo,
    vence: c.venceEn ? c.venceEn.slice(0, 10) : null,
  };
  const l = lineasTiqueCuponComida(datos, idioma);
  const texto = textoTiqueCuponComida(datos, idioma);
  return (
    <li className={`tique-cupon tique-cupon-${c.estado}`} data-testid="tique-cupon">
      <strong className="tique-cupon-titulo">{l.titulo}</strong>
      <span className="tique-cupon-combo">{l.queLleva}</span>
      <span>{l.donde}</span>
      <span className="tique-cupon-codigo">
        <small>{t.codigo}</small>
        {l.codigo}
      </span>
      <span className="tique-cupon-gratis">{l.gratis}</span>
      <span className="tique-cupon-carrera">{l.carrera}</span>
      <small>{l.vigencia}</small>
      {c.estado === 'libre' ? (
        <span className="agente-botones tique-cupon-acciones">
          <a
            className="boton secundario"
            href={`https://wa.me/?text=${encodeURIComponent(texto)}`}
            target="_blank"
            rel="noreferrer"
          >
            {t.whatsapp}
          </a>
          <button
            type="button"
            className="boton secundario"
            onClick={() => {
              void navigator.clipboard?.writeText(texto).then(() => setCopiado(true));
            }}
          >
            {copiado ? t.copiado : t.copiar}
          </button>
        </span>
      ) : (
        <small className="tique-cupon-estado">
          {c.estado === 'usado' ? t.usado : c.estado === 'apartado' ? t.apartado : t.anulado}
        </small>
      )}
    </li>
  );
}

export function CuponesComidaGerente({ idioma, cuenta }: { idioma: Idioma; cuenta: string }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [abierto, setAbierto] = useState('');
  const [intento, setIntento] = useState(false);
  const b = useBorrador({
    formulario: 'agente-cupones-comida',
    cuenta,
    inicial: INICIAL,
    almacen: almacenNavegador,
  });
  useEffect(() => {
    let vivo = true;
    pedir<Datos>('GET', '/datos/agent/food-coupons')
      .then((d) => {
        if (vivo) setDatos({ ...d, comercios: d.comercios ?? [], cupones: d.cupones ?? [] });
      })
      .catch((x: unknown) => vivo && setError(x instanceof ErrorApi ? x.message : String(x)));
    return () => {
      vivo = false;
    };
  }, [vuelta]);
  if (!datos)
    return error ? (
      <section className="agente-flujo" data-testid="agente-cupones-comida">
        <h2>{t.titulo}</h2>
        <p className="agente-aviso" role="alert">
          {error}
        </p>
      </section>
    ) : null;

  const v = b.valores;
  const comercio = datos.comercios.find((c) => c.id === v.restauranteId);
  const moneda = comercio?.moneda ?? 'USD';
  const centavos = montoACentavos(v.valor) ?? 0;
  const cantidad = Number(v.cantidad) || 0;
  const quedanHoy = Math.max(0, datos.topes.porDia - datos.uso.hoy);
  // Lo que falta, en palabras: el botón nunca queda apagado sin decir por qué.
  const falta = !comercio
    ? t.falta.comercio
    : v.combo.trim().length < 3
      ? t.falta.combo
      : centavos <= 0
        ? t.falta.valor
        : cantidad <= 0
          ? t.falta.cantidad
          : !v.vence
            ? t.falta.vence
            : !v.captura
              ? t.falta.captura
              : '';

  async function subir(foto?: File) {
    if (!foto) return;
    setError('');
    setSubiendo(true);
    try {
      const r = await subirFotoAgente<{ captura: string }>(foto, '/datos/agent/food-coupons/proof');
      b.cambiar('captura', r.captura);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setSubiendo(false);
    }
  }

  async function generar(e: React.FormEvent) {
    e.preventDefault();
    setIntento(true);
    setOk('');
    if (falta || generando) return;
    setError('');
    setGenerando(true);
    try {
      const r = await pedir<{ lote: string; restaurante: string; codigos: string[] }>(
        'POST',
        '/datos/agent/food-coupons',
        {
          restauranteId: v.restauranteId,
          combo: v.combo.trim(),
          valor: centavos,
          cantidad,
          vence: v.vence,
          captura: v.captura,
        },
      );
      setOk(t.creados(r.codigos.length, r.restaurante));
      setAbierto(r.lote);
      setIntento(false);
      await b.empezarDeNuevo();
      setVuelta((n) => n + 1);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setGenerando(false);
    }
  }

  async function anular(lote: string) {
    setError('');
    setOk('');
    try {
      const r = await pedir<{ anulados: number }>(
        'POST',
        `/datos/agent/food-coupons/${encodeURIComponent(lote)}/void`,
      );
      setOk(t.anulados(r.anulados));
      setVuelta((n) => n + 1);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  const lotes = lotesDe(datos.cupones);
  return (
    <section className="agente-flujo" data-testid="agente-cupones-comida">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p className="agente-aviso" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
      {datos.comercios.length === 0 ? (
        <p className="pista">{t.sinComercios}</p>
      ) : (
        <>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <form
            className="formulario tarjeta-form"
            onSubmit={(e) => void generar(e)}
            noValidate
            data-testid="cupones-gerente-crear"
          >
            <label className="campo">
              {t.comercio}
              <select
                value={v.restauranteId}
                onChange={(e) => b.cambiar('restauranteId', e.target.value)}
              >
                <option value="">{t.elige}</option>
                {datos.comercios.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nombre} · {r.ciudad}
                  </option>
                ))}
              </select>
            </label>
            <label className="campo">
              {t.combo}
              <input
                value={v.combo}
                maxLength={80}
                onChange={(e) => b.cambiar('combo', e.target.value)}
              />
              <span className="pista">{t.comboPista}</span>
            </label>
            <label className="campo">
              {t.valor}
              <input
                inputMode="decimal"
                value={v.valor}
                onChange={(e) => b.cambiar('valor', e.target.value)}
              />
              <span className="pista">
                {t.valorPista(formatearMonto(datos.topes.valorMaximo, moneda, idioma))}
              </span>
            </label>
            <label className="campo">
              {t.cantidad}
              <input
                inputMode="numeric"
                value={v.cantidad}
                onChange={(e) => b.cambiar('cantidad', e.target.value.replace(/\D/g, ''))}
              />
              <span className="pista">{t.cantidadPista(datos.topes.porLote, quedanHoy)}</span>
            </label>
            <label className="campo">
              {t.vence}
              <input
                type="date"
                min={datos.fechas?.hoy}
                max={datos.fechas?.maximo}
                value={v.vence}
                onChange={(e) => b.cambiar('vence', e.target.value)}
              />
              <span className="pista">{t.vencePista(datos.topes.diasMaximo)}</span>
            </label>
            <div className="campo">
              <span>{t.captura}</span>
              <span className="pista">{t.capturaPista}</span>
              <div className="agente-botones">
                <BotonCamara
                  idioma={idioma}
                  deshabilitado={subiendo}
                  alTomar={(f) => void subir(f)}
                  alFallar={setError}
                />
                <label className="boton secundario agente-escanear">
                  {subiendo ? t.subiendo : v.captura ? t.cambiar : t.subir}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={subiendo}
                    data-testid="cupones-gerente-captura"
                    onChange={(e) => {
                      void subir(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              {v.captura ? (
                <small className="texto-exito" role="status">
                  {t.capturaLista}
                </small>
              ) : null}
            </div>
            {centavos > 0 && cantidad > 0 ? (
              <p className="cupones-total" data-testid="cupones-gerente-total">
                {t.total(formatearMonto(centavos * cantidad, moneda, idioma))}
              </p>
            ) : null}
            {intento && falta ? (
              <p className="agente-aviso" role="alert">
                {falta}
              </p>
            ) : null}
            <button type="submit" className="boton" disabled={generando || subiendo}>
              {generando ? t.generando : t.generar}
            </button>
          </form>
        </>
      )}

      <h3>{t.lotes}</h3>
      {lotes.length === 0 ? (
        <p className="pista">{t.sinLotes}</p>
      ) : (
        <ul className="registros-lista cupones-lotes" data-testid="cupones-gerente-lotes">
          {lotes.map(({ lote, cupones }) => {
            const uno = cupones[0];
            if (!uno) return null;
            const libres = cupones.filter((c) => c.estado === 'libre').length;
            const usados = cupones.filter(
              (c) => c.estado === 'usado' || c.estado === 'apartado',
            ).length;
            const visible = abierto === lote;
            return (
              <li key={lote} className={visible ? 'cupones-lote-abierto' : undefined}>
                <div className="cupones-lote-cabeza">
                  <div>
                    <strong>{uno.combo || formatearMonto(uno.valor, uno.moneda, idioma)}</strong>
                    <small>
                      {uno.restaurante} · {formatearMonto(uno.valor, uno.moneda, idioma)} ·{' '}
                      {t.uso(libres, usados)}
                    </small>
                  </div>
                  <span className="agente-botones cupones-no-imprimir">
                    <button
                      type="button"
                      className="boton secundario"
                      aria-expanded={visible}
                      onClick={() => setAbierto(visible ? '' : lote)}
                    >
                      {visible ? t.ocultar : t.verTiques}
                    </button>
                  </span>
                </div>
                {visible ? (
                  <>
                    <span className="agente-botones cupones-no-imprimir">
                      <button type="button" className="boton" onClick={() => window.print()}>
                        {t.imprimir}
                      </button>
                      {libres > 0 ? (
                        <button
                          type="button"
                          className="boton secundario"
                          onClick={() => void anular(lote)}
                        >
                          {t.anular}
                        </button>
                      ) : null}
                    </span>
                    <ul className="tiques-cupon" data-testid="tiques-cupon">
                      {cupones.map((c) => (
                        <Tique key={c.codigo} c={c} idioma={idioma} />
                      ))}
                    </ul>
                  </>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

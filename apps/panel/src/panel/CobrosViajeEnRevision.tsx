import { useEffect, useRef, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { ListaCasos, TarjetaCaso, useFiltroCiudad } from './armazon/Piezas';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026) — todos los países. Los cobros de viajes que no salieron
 * solos: el pasajero avisó que no iba, o el viaje empezó lejos y casi no hubo recorrido. Es UNA decisión
 * por viaje: mueve juntos la tarjeta, el Saldo Divoox, el regalo y la comisión. La tarjeta dice con qué se
 * pagó y qué pasa con ese dinero en cada caso.
 */
export type CobroViaje = {
  id: string;
  metodo: string;
  monto: number;
  moneda: string;
  motivos: string[];
  detalle: string;
  estado: 'pendiente' | 'aprobado' | 'rechazado';
  nota: string;
  creadoEn: string;
  /** Con qué se pagó el viaje, en centavos. */
  partes: { tarjeta: number; saldo: number; regalo: number; enMano: number };
  /** Una cancelación anterior del pasajero que se sumó a este viaje, en centavos. */
  deudaAnterior: number;
  /** Se empezó a rechazar y no terminó: ya no se puede aprobar. */
  rechazoSinTerminar: boolean;
  /** El conductor ya recibió ese dinero (el aviso llegó después de terminar). */
  yaCobrado: boolean;
  /** Días que le quedan a la autorización de la tarjeta sin cobrar; null si no aplica. */
  diasAutorizacion: number | null;
  pasajeroConfirmo: boolean;
  cliente: string;
  conductor: string;
  resolvio: string | null;
  ciudad: string | null;
};

const T = {
  es: {
    titulo: 'Cobros de viajes en revisión',
    pendientes: (n: number) => `${n} por revisar`,
    ayuda:
      'Viajes en los que el pasajero avisó que no iba, o que empezaron lejos de la recogida y casi no tuvieron recorrido. Tu decisión mueve todo el dinero del viaje a la vez; cada tarjeta dice qué pasa si apruebas y si rechazas. Los que más esperan salen primero.',
    vacio: 'No hay cobros de viajes por revisar.',
    metodos: {
      efectivo: 'Efectivo',
      pago_movil: 'Pago móvil al conductor',
      yape: 'Yape al conductor',
      plin: 'Plin al conductor',
    } as Record<string, string>,
    enMano: 'Pagado directo al conductor',
    tarjeta: 'Tarjeta',
    saldo: 'Saldo Divoox',
    regalo: 'Regalo de Divoox',
    pago: 'Cómo se pagó',
    siApruebas: 'Si apruebas',
    siRechazas: 'Si rechazas',
    aprueba: {
      tarjeta: (m: string) => `se cobran ${m} a la tarjeta y se le acreditan al conductor`,
      saldo: (m: string) => `el conductor recibe ${m} del Saldo Divoox en sus ganancias`,
      regalo: (m: string) => `el conductor recibe ${m} del regalo en sus ganancias`,
      yaRecibido: (m: string) => `el conductor se queda con ${m} que ya recibió`,
      comision: 'se cobra la comisión de Divoox',
    },
    rechaza: {
      tarjeta: () => 'la tarjeta no se cobra',
      saldo: (m: string) => `vuelven ${m} al Saldo Divoox del pasajero`,
      regalo: (m: string) => `vuelven ${m} al presupuesto del cupón`,
      yaTarjeta: (m: string) =>
        `se le devuelven ${m} a la tarjeta del pasajero y salen del conductor`,
      yaSaldo: (m: string) =>
        `vuelven ${m} al Saldo Divoox del pasajero y salen de las ganancias del conductor`,
      yaRegalo: (m: string) =>
        `vuelven ${m} al presupuesto del cupón y salen de las ganancias del conductor`,
      enMano: (m: string) =>
        `los ${m} que el pasajero le pagó directo al conductor no los mueve Divoox`,
      deuda: (m: string) =>
        `la cancelación anterior de ${m} vuelve a quedar pendiente para el pasajero y no se le descuenta al conductor`,
      comision: 'la comisión vuelve al saldo del conductor',
    },
    sinTerminar:
      'Este viaje ya se empezó a rechazar y no terminó. El pago pudo volver al pasajero, así que ya no se puede aprobar: toca «Rechazar» otra vez para terminar.',
    dias: (n: number) =>
      n < 0
        ? 'La autorización de la tarjeta ya pudo vencer. Si al aprobar no se puede cobrar, recházalo para cerrar el viaje.'
        : n === 0
          ? 'La autorización de la tarjeta vence hoy.'
          : n === 1
            ? 'Queda 1 día para cobrar la tarjeta.'
            : `Quedan ${n} días para cobrar la tarjeta.`,
    confirmo: 'El pasajero contestó «Sí, voy en el viaje» después de terminar.',
    nota: 'Nota de la revisión',
    notaPista: 'Qué comprobaste (obligatoria para rechazar)',
    aprobar: (c: string) => `Aprobar el cobro de ${c || 'este viaje'}`,
    rechazar: (c: string) => `Rechazar el cobro de ${c || 'este viaje'}`,
    estados: { pendiente: 'Por revisar', aprobado: 'Aprobado', rechazado: 'Rechazado' },
    resueltos: 'Revisados en los últimos 30 días',
    porQuien: (q: string) => `Revisado por ${q}`,
  },
  en: {
    titulo: 'Trip payments under review',
    pendientes: (n: number) => `${n} to review`,
    ayuda:
      'Trips where the rider reported they weren’t on board, or that started away from the pickup and had almost no route. Your decision moves all of the trip’s money at once; each card says what happens if you approve and if you reject. The ones waiting longest come first.',
    vacio: 'No trip payments to review.',
    metodos: {
      efectivo: 'Cash',
      pago_movil: 'Mobile payment to the driver',
      yape: 'Yape to the driver',
      plin: 'Plin to the driver',
    } as Record<string, string>,
    enMano: 'Paid directly to the driver',
    tarjeta: 'Card',
    saldo: 'Divoox Balance',
    regalo: 'Divoox gift',
    pago: 'How it was paid',
    siApruebas: 'If you approve',
    siRechazas: 'If you reject',
    aprueba: {
      tarjeta: (m: string) => `${m} is charged to the card and credited to the driver`,
      saldo: (m: string) => `the driver gets ${m} of Divoox Balance in their earnings`,
      regalo: (m: string) => `the driver gets ${m} of the gift in their earnings`,
      yaRecibido: (m: string) => `the driver keeps the ${m} they already received`,
      comision: 'the Divoox commission is charged',
    },
    rechaza: {
      tarjeta: () => 'the card isn’t charged',
      saldo: (m: string) => `${m} goes back to the rider’s Divoox Balance`,
      regalo: (m: string) => `${m} goes back to the code’s budget`,
      yaTarjeta: (m: string) =>
        `${m} is refunded to the rider’s card and taken back from the driver`,
      yaSaldo: (m: string) =>
        `${m} goes back to the rider’s Divoox Balance and comes out of the driver’s earnings`,
      yaRegalo: (m: string) =>
        `${m} goes back to the code’s budget and comes out of the driver’s earnings`,
      enMano: (m: string) => `Divoox doesn’t move the ${m} the rider paid the driver directly`,
      deuda: (m: string) =>
        `the rider’s earlier ${m} cancellation fee becomes pending again and isn’t deducted from the driver`,
      comision: 'the commission goes back to the driver’s balance',
    },
    sinTerminar:
      'Rejecting this trip already started and didn’t finish. The payment may have gone back to the rider, so it can’t be approved anymore: tap “Reject” again to finish.',
    dias: (n: number) =>
      n < 0
        ? 'The card hold may have expired. If approving can’t charge it, reject it to close the trip.'
        : n === 0
          ? 'The card hold expires today.'
          : n === 1
            ? '1 day left to charge the card.'
            : `${n} days left to charge the card.`,
    confirmo: 'The rider answered “Yes, I’m on the ride” after it ended.',
    nota: 'Review note',
    notaPista: 'What you checked (required to reject)',
    aprobar: (c: string) => `Approve ${c ? `${c}’s` : 'this trip’s'} payment`,
    rechazar: (c: string) => `Reject ${c ? `${c}’s` : 'this trip’s'} payment`,
    estados: { pendiente: 'To review', aprobado: 'Approved', rechazado: 'Rejected' },
    resueltos: 'Reviewed in the last 30 days',
    porQuien: (q: string) => `Reviewed by ${q}`,
  },
};

type Props = {
  idioma: Idioma;
  cobros: CobroViaje[];
  /** El texto de cada motivo (los mismos de las alertas). */
  motivo: (m: string) => string;
  alResolver: () => void;
};

export function CobrosViajeEnRevision({ idioma, cobros, motivo, alResolver }: Props) {
  const t = enIdioma(T, idioma);
  const pendientes = cobros.filter((c) => c.estado === 'pendiente');
  const resueltos = cobros.filter((c) => c.estado !== 'pendiente');
  const { visibles, selector } = useFiltroCiudad(pendientes, idioma);
  // La campana trae hasta aquí.
  const lugar = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.location.hash === '#cobros-viaje')
      lugar.current?.scrollIntoView?.({ block: 'start' });
  }, []);
  return (
    <section id="cobros-viaje" ref={lugar} data-testid="cobros-viaje">
      <h3>
        {t.titulo}
        {pendientes.length ? (
          <span className="pista" data-testid="cobros-viaje-cuenta">
            {` · ${t.pendientes(pendientes.length)}`}
          </span>
        ) : null}
      </h3>
      <p className="pista">{t.ayuda}</p>
      {pendientes.length === 0 ? (
        <p className="pista">{t.vacio}</p>
      ) : (
        <>
          {selector}
          <ListaCasos testId="cobros-viaje-lista">
            {visibles.map((c) => (
              <TarjetaCobro
                key={c.id}
                c={c}
                idioma={idioma}
                motivo={motivo}
                alResolver={alResolver}
              />
            ))}
          </ListaCasos>
        </>
      )}
      {resueltos.length ? (
        <details>
          <summary>{t.resueltos}</summary>
          <ul className="flex-lista-tarjetas" data-testid="cobros-viaje-resueltos">
            {resueltos.map((c) => (
              <li key={c.id} className="flex-tarjeta">
                <strong className={c.estado === 'aprobado' ? 'texto-exito' : undefined}>
                  {t.estados[c.estado]}
                </strong>
                {` · ${formatearMonto(c.monto, c.moneda, idioma)}`}
                <p>{c.detalle}</p>
                {c.nota ? <p>{c.nota}</p> : null}
                <p className="pista">
                  {[c.cliente, c.conductor].filter(Boolean).join(' → ')}
                  {c.resolvio ? ` · ${t.porQuien(c.resolvio)}` : ''}
                </p>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

/** Con qué se pagó y qué pasa con ese dinero en cada decisión, según la forma de pago de ESTE viaje. */
function quePasa(c: CobroViaje, idioma: Idioma) {
  const t = enIdioma(T, idioma);
  const m = (n: number) => formatearMonto(n, c.moneda, idioma);
  const { tarjeta, saldo, regalo, enMano } = c.partes;
  const deApp = tarjeta + saldo + regalo;
  const si = (n: number, texto: string) => (n > 0 ? [texto] : []);
  const ya = c.yaCobrado;
  return {
    pago: [
      ...si(tarjeta, `${t.tarjeta} ${m(tarjeta)}`),
      ...si(saldo, `${t.saldo} ${m(saldo)}`),
      ...si(regalo, `${t.regalo} ${m(regalo)}`),
      ...si(enMano, `${new Map(Object.entries(t.metodos)).get(c.metodo) ?? t.enMano} ${m(enMano)}`),
    ].join(' + '),
    aprueba: [
      ...(ya
        ? si(deApp, t.aprueba.yaRecibido(m(deApp)))
        : [
            ...si(tarjeta, t.aprueba.tarjeta(m(tarjeta))),
            ...si(saldo, t.aprueba.saldo(m(saldo))),
            ...si(regalo, t.aprueba.regalo(m(regalo))),
          ]),
      t.aprueba.comision,
    ].join('; '),
    rechaza: [
      ...si(tarjeta, ya ? t.rechaza.yaTarjeta(m(tarjeta)) : t.rechaza.tarjeta()),
      ...si(saldo, ya ? t.rechaza.yaSaldo(m(saldo)) : t.rechaza.saldo(m(saldo))),
      ...si(regalo, ya ? t.rechaza.yaRegalo(m(regalo)) : t.rechaza.regalo(m(regalo))),
      ...si(enMano, t.rechaza.enMano(m(enMano))),
      ...si(c.deudaAnterior, t.rechaza.deuda(m(c.deudaAnterior))),
      t.rechaza.comision,
    ].join('; '),
  };
}

function TarjetaCobro({
  c,
  idioma,
  motivo,
  alResolver,
}: Omit<Props, 'cobros'> & { c: CobroViaje }) {
  const t = enIdioma(T, idioma);
  const pasa = quePasa(c, idioma);
  // Lo escrito no se pierde si se cierra la ventana (regla de los formularios).
  const f = useBorrador({
    formulario: `cobro-viaje-${c.id}`,
    cuenta: 'superadmin',
    inicial: { nota: '' },
    almacen: almacenNavegador,
  });
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState('');
  async function resolver(aprobar: boolean) {
    setFallo('');
    setEnviando(true);
    try {
      await pedir('POST', `/datos/admin/regalos-divoox/cobros-viaje/${c.id}`, {
        aprobar,
        nota: f.valores.nota,
      });
      await f.limpiar();
      alResolver();
    } catch (er) {
      // Lo escrito se queda en pantalla para reintentar.
      setFallo(er instanceof ErrorApi ? er.message : String(er));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <TarjetaCaso
      testId="cobro-viaje"
      quien={c.conductor}
      ciudad={c.ciudad}
      monto={formatearMonto(c.monto, c.moneda, idioma)}
      detalle={c.motivos.map(motivo).join(' · ')}
      acciones={
        <>
          <button
            type="button"
            className="boton exito"
            disabled={enviando || c.rechazoSinTerminar}
            onClick={() => void resolver(true)}
          >
            {t.aprobar(c.conductor)}
          </button>
          <button
            type="button"
            className="boton secundario"
            disabled={enviando}
            onClick={() => void resolver(false)}
          >
            {t.rechazar(c.conductor)}
          </button>
        </>
      }
    >
      <p>{[c.cliente, c.creadoEn].filter(Boolean).join(' · ')}</p>
      <p>{c.detalle}</p>
      <p data-testid="cobro-viaje-pago">{`${t.pago}: ${pasa.pago}.`}</p>
      {c.diasAutorizacion != null ? (
        <p data-testid="cobro-viaje-dias">
          <strong className={c.diasAutorizacion <= 2 ? 'error-campo' : undefined}>
            {t.dias(c.diasAutorizacion)}
          </strong>
        </p>
      ) : null}
      {c.rechazoSinTerminar ? (
        <p className="error-campo" data-testid="cobro-viaje-sin-terminar">
          {t.sinTerminar}
        </p>
      ) : (
        <p data-testid="cobro-viaje-si-aprueba">
          <strong>{t.siApruebas}:</strong> {pasa.aprueba}.
        </p>
      )}
      <p data-testid="cobro-viaje-si-rechaza">
        <strong>{t.siRechazas}:</strong> {pasa.rechaza}.
      </p>
      {c.pasajeroConfirmo ? <p>{t.confirmo}</p> : null}
      <label className="campo">
        {t.nota}
        <input
          value={f.valores.nota}
          maxLength={200}
          onChange={(e) => f.cambiar('nota', e.target.value)}
          placeholder={t.notaPista}
        />
      </label>
      {fallo ? (
        <p className="error-general" role="alert">
          {fallo}
        </p>
      ) : null}
    </TarjetaCaso>
  );
}

import { useState } from 'react';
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
 * solos: empezó lejos y el pasajero no confirmó, o avisó que no iba. Aprobar cobra la tarjeta, acredita
 * al conductor y cobra la comisión; rechazar suelta o devuelve la tarjeta y le regresa la comisión.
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
  yaCobrado: boolean;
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
      'Viajes que empezaron lejos de la recogida sin que el pasajero lo confirmara, o en los que avisó que no iba. Con tarjeta, el cobro espera tu decisión; la autorización del banco dura unos siete días. En efectivo o pago móvil el conductor ya pudo recibir el dinero: aquí decides la comisión de Divoox.',
    vacio: 'No hay cobros de viajes por revisar.',
    tarjeta: 'Tarjeta',
    enMano: 'Pagado en mano al conductor',
    yaCobrado: 'La tarjeta ya se cobró: si rechazas, se le devuelve el dinero al pasajero.',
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
      'Trips that started away from the pickup without the rider confirming it, or where the rider reported they weren’t on board. For cards, the charge waits for your decision; the bank hold lasts about seven days. For cash or mobile payment the driver may already have the money: here you decide the Divoox commission.',
    vacio: 'No trip payments to review.',
    tarjeta: 'Card',
    enMano: 'Paid directly to the driver',
    yaCobrado: 'The card was already charged: if you reject, the rider gets a refund.',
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
  return (
    <section data-testid="cobros-viaje">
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

function TarjetaCobro({
  c,
  idioma,
  motivo,
  alResolver,
}: Omit<Props, 'cobros'> & { c: CobroViaje }) {
  const t = enIdioma(T, idioma);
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
            disabled={enviando}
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
      <p>
        {c.metodo === 'tarjeta' ? t.tarjeta : t.enMano}
        {c.cliente ? ` · ${c.cliente}` : ''} · {c.creadoEn}
      </p>
      <p>{c.detalle}</p>
      {c.yaCobrado ? <p>{t.yaCobrado}</p> : null}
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

/**
 * C-TICKET-CUENTA y C-TICKET-ESPERA (2 dic 2026) — todos los países. Las piezas que hacen que un
 * ticket se entienda solo:
 * - la franja de la cuenta de quien escribió (o «Todavía no tiene cuenta»), con su enlace a la ficha;
 * - la etiqueta de la lista de espera, que dice qué quiere la persona y que ya recibió su correo;
 * - el título de cada ticket en la bandeja, que en la lista de espera dice qué quiere y dónde.
 */
import { type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { CircleCheck, CircleDashed, Hourglass, UserRound, UserRoundX } from 'lucide-react';
import { Enlace } from '../Enlace';
import { MandarEnlaceVerificar } from './VerificarCelularPanel';

export type TipoCuenta = 'cliente' | 'conductor' | 'comercio' | 'gerente' | 'equipo';

export type CuentaDelTicket = {
  id: string;
  nombre: string;
  tipos: TipoCuenta[];
  coincide: 'cuenta' | 'correo' | 'celular';
  correoConfirmado: boolean;
  telefonoVerificado: boolean;
  creado: string;
  ciudad: string | null;
  saldo: { monto: number; moneda: string } | null;
  ficha: string;
  creadaDespues: boolean;
};

export const T_TICKET_CUENTA = {
  es: {
    tipos: {
      cliente: 'Cliente',
      conductor: 'Conductor',
      comercio: 'Comercio',
      gerente: 'Gerente de Zona',
      equipo: 'Equipo de Divoox',
    } as Record<TipoCuenta, string>,
    tieneCuenta: 'Tiene cuenta',
    sinCuenta: 'Todavía no tiene cuenta',
    sinCuentaAyuda: 'No hay ninguna cuenta con este correo ni con este celular.',
    porCorreo: 'coincide por el correo',
    porCelular: 'coincide por el celular',
    verificada: 'Verificada',
    sinVerificar: 'Sin verificar',
    alta: (f: string) => `Se registró el ${f}`,
    yaCreo: (f: string) => `Ya creó su cuenta el ${f}, después de escribir.`,
    ciudad: 'Ciudad',
    saldo: 'Saldo',
    verFicha: 'Ver su ficha',
    espera: {
      comensal: 'pedir comida',
      restaurante: 'traer su negocio',
      repartidor: 'empezar a repartir',
    } as Record<string, string>,
    etiquetaEspera: (que: string, ciudad: string) =>
      `Lista de espera: quiere ${que} en ${ciudad}, ciudad aún sin servicio; ya recibió el correo de que le avisamos al abrir.`,
    tituloEspera: (que: string, ciudad: string) => `Quiere ${que} en ${ciudad} (aún sin servicio)`,
    consulta: 'Consulta',
  },
  en: {
    tipos: {
      cliente: 'Customer',
      conductor: 'Driver',
      comercio: 'Merchant',
      gerente: 'Zone Manager',
      equipo: 'Divoox team',
    } as Record<TipoCuenta, string>,
    tieneCuenta: 'Has an account',
    sinCuenta: 'No account yet',
    sinCuentaAyuda: 'There’s no account with this email or this phone number.',
    porCorreo: 'matched by email',
    porCelular: 'matched by phone',
    verificada: 'Verified',
    sinVerificar: 'Not verified',
    alta: (f: string) => `Signed up on ${f}`,
    yaCreo: (f: string) => `Created their account on ${f}, after writing in.`,
    ciudad: 'City',
    saldo: 'Balance',
    verFicha: 'View their profile',
    espera: {
      comensal: 'order food',
      restaurante: 'bring their business on board',
      repartidor: 'start delivering',
    } as Record<string, string>,
    etiquetaEspera: (que: string, ciudad: string) =>
      `Waitlist: wants to ${que} in ${ciudad}, a city with no service yet; already got the email saying we’ll let them know when we open.`,
    tituloEspera: (que: string, ciudad: string) => `Wants to ${que} in ${ciudad} (no service yet)`,
    consulta: 'Question',
  },
};

/** «2 dic 2026» / «Dec 2, 2026», de una fecha de la base («2026-12-02 18:35:13», en UTC). */
export function fechaCorta(fecha: string, idioma: Idioma) {
  const d = new Date(`${fecha.replace(' ', 'T')}${/Z|[+-]\d\d:?\d\d$/.test(fecha) ? '' : 'Z'}`);
  if (Number.isNaN(d.getTime())) return fecha.slice(0, 10);
  return d.toLocaleDateString(idioma === 'en' ? 'en-US' : 'es-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Lo que quiere quien se anotó en la lista de espera («pedir comida»), o null si no es de espera. */
export function queQuiereEspera(tipo: string, idioma: Idioma): string | null {
  if (!tipo.startsWith('espera_')) return null;
  const t = enIdioma(T_TICKET_CUENTA, idioma);
  return new Map(Object.entries(t.espera)).get(tipo.slice('espera_'.length)) ?? null;
}

/** El título del ticket en la bandeja: en la lista de espera dice qué quiere y dónde. */
export function tituloTicket(x: { tipo: string; asunto: string; ciudad: string }, idioma: Idioma) {
  const que = queQuiereEspera(x.tipo, idioma);
  if (!que || !x.ciudad) return x.asunto;
  return enIdioma(T_TICKET_CUENTA, idioma).tituloEspera(que, x.ciudad);
}

/**
 * Una «queja» que no habla de ningún pedido ni viaje es en realidad una consulta (por ejemplo,
 * «¿cómo trabajo con ustedes?» escrita desde «Reportar un problema»).
 */
export const esConsulta = (x: {
  tipo: string;
  pedidoId?: string | null;
  operacionId?: string | null;
}) => x.tipo === 'queja' && !x.pedidoId && !x.operacionId;

export function EtiquetaEspera({
  tipo,
  ciudad,
  idioma,
}: {
  tipo: string;
  ciudad: string;
  idioma: Idioma;
}) {
  const que = queQuiereEspera(tipo, idioma);
  if (!que) return null;
  return (
    <p className="ticket-espera" data-testid="ticket-espera">
      <Hourglass size={16} aria-hidden="true" />
      <span>{enIdioma(T_TICKET_CUENTA, idioma).etiquetaEspera(que, ciudad || '—')}</span>
    </p>
  );
}

/** La franja de arriba del ticket con la cuenta que coincide (o «Todavía no tiene cuenta»). */
export function FranjaCuenta({
  cuenta,
  base,
  idioma,
}: {
  cuenta: CuentaDelTicket | null | undefined;
  base: string;
  idioma: Idioma;
}) {
  const t = enIdioma(T_TICKET_CUENTA, idioma);
  if (!cuenta)
    return (
      <div className="ticket-cuenta ticket-cuenta-sin" data-testid="ticket-cuenta" data-cuenta="no">
        <UserRoundX size={20} aria-hidden="true" />
        <div>
          <strong>{t.sinCuenta}</strong>
          <small>{t.sinCuentaAyuda}</small>
        </div>
      </div>
    );
  const verificada = cuenta.correoConfirmado || cuenta.telefonoVerificado;
  const tipos = cuenta.tipos.map((x) => new Map(Object.entries(t.tipos)).get(x) ?? x).join(' · ');
  return (
    <div className="ticket-cuenta" data-testid="ticket-cuenta" data-cuenta="si">
      <UserRound size={20} aria-hidden="true" />
      <div>
        <p className="ticket-cuenta-linea">
          <strong>{t.tieneCuenta}:</strong> <span className="insignia">{tipos}</span>{' '}
          <span className={verificada ? 'ticket-cuenta-ok' : 'ticket-cuenta-gris'}>
            {verificada ? (
              <CircleCheck size={14} aria-hidden="true" />
            ) : (
              <CircleDashed size={14} aria-hidden="true" />
            )}{' '}
            {verificada ? t.verificada : t.sinVerificar}
          </span>
          {cuenta.coincide === 'correo' ? <small> · {t.porCorreo}</small> : null}
          {cuenta.coincide === 'celular' ? <small> · {t.porCelular}</small> : null}
        </p>
        <p className="ticket-cuenta-datos">
          <span>{t.alta(fechaCorta(cuenta.creado, idioma))}</span>
          {cuenta.ciudad ? (
            <span>
              {t.ciudad}: {cuenta.ciudad}
            </span>
          ) : null}
          {cuenta.saldo ? (
            <span>
              {t.saldo}:{' '}
              <strong>
                {formatearMonto(
                  cuenta.saldo.monto,
                  cuenta.saldo.moneda,
                  idioma === 'en' ? 'en' : 'es',
                )}
              </strong>
            </span>
          ) : null}
          <Enlace a={`${base}${cuenta.ficha}`}>{t.verFicha} →</Enlace>
        </p>
        {/* C-CODIGO-LLEGA: si no confirmó su celular, el enlace para hacerlo por WhatsApp. */}
        {!cuenta.telefonoVerificado &&
        (cuenta.tipos.includes('cliente') || cuenta.tipos.includes('conductor')) ? (
          <MandarEnlaceVerificar id={cuenta.id} idioma={idioma} />
        ) : null}
        {cuenta.creadaDespues ? (
          <p className="ticket-cuenta-nota" data-testid="ticket-cuenta-despues">
            {t.yaCreo(fechaCorta(cuenta.creado, idioma))}
          </p>
        ) : null}
      </div>
    </div>
  );
}

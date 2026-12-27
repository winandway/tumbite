import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ErrorApi, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import './miFlotaSocio.css';
import { EncabezadoPagina, Metricas, TarjetaMetrica } from './armazon/Piezas';
import { qrParaImprimir } from './SuperSociosFlota';
import { pedir } from './api';
import { MisCasos } from '../agente/MisCasos';

/**
 * C-SOCIO-FLOTA (16 dic 2026, orden escrita de Richard por Gerencia): «Mi flota» del Socio de Flota.
 * Cada conductor que entró con su código, su vehículo y su estado (registrado, en verificación,
 * aprobado, conectado ahora). Solo mira: no aprueba verificaciones, no saca a nadie y no ve a nadie
 * que no venga de su código (eso lo decide el servidor).
 */
const T = {
  es: {
    titulo: 'Fleet Partner',
    detalle: (c: string | null) =>
      `Los conductores que entraron con tu código${c ? ` en ${c}` : ''}. También son parte del equipo del Gerente de Zona de su ciudad.`,
    total: 'Conductores',
    conectados: 'Conectados ahora',
    aprobados: 'Aprobados',
    revisando: 'En verificación',
    tuCodigo: 'Tu código',
    tuEnlace: 'Tu enlace',
    descargar: 'Descargar mi QR para imprimir',
    comoSumar:
      'Quien se registre en Divoox Driver con tu código, o abra tu enlace, entra a tu flota con cualquier vehículo: moto, moto de carga, carro o camión.',
    persona: 'Conductor',
    vehiculo: 'Vehículo',
    estado: 'Estado',
    desde: 'Desde',
    vacio: 'Todavía nadie entró con tu código. Comparte tu QR o tu enlace.',
    cargando: 'Cargando…',
    sinVehiculo: 'Sin registrar',
    vehiculos: {
      auto: 'Carro',
      moto: 'Moto',
      motocarga: 'Moto de carga',
      motocarro: 'Motocarro',
      camioneta: 'Camioneta',
      camion: 'Camión',
      otro: 'Otro',
    } as Record<string, string>,
    estados: {
      registrado: 'Registrado',
      en_verificacion: 'En verificación',
      aprobado: 'Aprobado',
    } as Record<string, string>,
    conectado: 'Conectado ahora',
    generado: 'Generado esta semana',
    deuda: 'Deben esta semana',
    bloqueados: 'En pausa o en el tope',
    semana: 'Esta semana',
    debe: 'Debe',
    viajes: (n: number) => (n === 1 ? '1 viaje' : `${n} viajes`),
    fletes: (n: number) => (n === 1 ? '1 flete' : `${n} fletes`),
    deTope: (d: string, t: string) => `${d} de ${t}`,
    cuentas: {
      al_dia: 'Al día',
      cerca_del_tope: 'Cerca del tope',
      tope: 'Llegó al tope',
      pausado: 'En pausa hasta pagar',
    } as Record<string, string>,
    diaPago: (f: string) => `Día de pago: ${f}, hasta las 11:59 p. m.`,
    comoPagan:
      'Cada conductor de tu flota trabaja sin recargar y paga cada semana lo que trabajó. Quien llega al tope deja de recibir ofertas hasta que pague. Los pagos los confirma el Gerente de Zona de tu ciudad; aquí solo los ves.',
    tuParte: 'Tu 3 % de esta semana',
    tu: 'Tú',
    sinLoTuyo: 'No cuenta lo que tú mismo manejas: es por los conductores de tu flota.',
    tuParteDetalle: (g: string, p: string) => `${g} de ganancia y ${p} para publicidad.`,
    dias: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
    meses: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  },
  en: {
    titulo: 'Fleet Partner',
    detalle: (c: string | null) =>
      `The drivers who joined with your code${c ? ` in ${c}` : ''}. They’re also part of their city’s Zone Manager team.`,
    total: 'Drivers',
    conectados: 'Online now',
    aprobados: 'Approved',
    revisando: 'Being verified',
    tuCodigo: 'Your code',
    tuEnlace: 'Your link',
    descargar: 'Download my QR to print',
    comoSumar:
      'Anyone who signs up in Divoox Driver with your code, or opens your link, joins your fleet with any vehicle: motorcycle, cargo motorcycle, car or truck.',
    persona: 'Driver',
    vehiculo: 'Vehicle',
    estado: 'Status',
    desde: 'Since',
    vacio: 'No one has joined with your code yet. Share your QR or your link.',
    cargando: 'Loading…',
    sinVehiculo: 'Not added yet',
    vehiculos: {
      auto: 'Car',
      moto: 'Motorcycle',
      motocarga: 'Cargo motorcycle',
      motocarro: 'Motorcycle with cart',
      camioneta: 'Pickup',
      camion: 'Truck',
      otro: 'Other',
    } as Record<string, string>,
    estados: {
      registrado: 'Signed up',
      en_verificacion: 'Being verified',
      aprobado: 'Approved',
    } as Record<string, string>,
    conectado: 'Online now',
    generado: 'Earned this week',
    deuda: 'Owed this week',
    bloqueados: 'Paused or at the limit',
    semana: 'This week',
    debe: 'Owes',
    viajes: (n: number) => (n === 1 ? '1 trip' : `${n} trips`),
    fletes: (n: number) => (n === 1 ? '1 haul' : `${n} hauls`),
    deTope: (d: string, t: string) => `${d} of ${t}`,
    cuentas: {
      al_dia: 'Up to date',
      cerca_del_tope: 'Near the limit',
      tope: 'Reached the limit',
      pausado: 'Paused until paid',
    } as Record<string, string>,
    diaPago: (f: string) => `Payment day: ${f}, by 11:59 p.m.`,
    comoPagan:
      'Each driver in your fleet works without topping up and pays each week for what they worked. Anyone who reaches the limit stops getting offers until they pay. Your city’s Zone Manager confirms the payments; here you only see them.',
    tuParte: 'Your 3 % this week',
    tu: 'You',
    sinLoTuyo: 'It doesn’t count what you drive yourself: it’s for the drivers in your fleet.',
    tuParteDetalle: (g: string, p: string) => `${g} in earnings and ${p} for advertising.`,
    dias: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    meses: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  },
};

type Cuenta = {
  moneda: string;
  deuda: number;
  tope: number;
  viajes: number;
  /** Fletes de Camiones de la semana; su precio no entra en lo generado. */
  fletes?: number;
  generado: number;
  estado: 'al_dia' | 'cerca_del_tope' | 'tope' | 'pausado';
};
type Vista = {
  socio: { nombre: string; codigo: string; ciudad: string | null; enlace: string };
  resumen: {
    total: number;
    conectados: number;
    aprobados: number;
    enVerificacion: number;
    generado?: number;
    viajes?: number;
    deuda?: number;
    bloqueados?: number;
    moneda?: string;
  };
  semana?: { semana: string; diaPago: string; vence: string };
  cobroSemanal?: boolean;
  participacion?: { ganancia: number; publicidad: number } | null;
  conductores: {
    id: string;
    nombre: string;
    desde: string;
    vehiculo: string | null;
    estado: 'registrado' | 'en_verificacion' | 'aprobado';
    conectado: boolean;
    /** C-FLOTA-DUENO-MANEJA: es el propio dueño, que maneja en su flota. */
    tu?: boolean;
    cuenta?: Cuenta | null;
  }[];
};

/** «2026-12-17» → «jueves 17 dic» / «Thursday, Dec 17» (fecha fija, sin depender de la zona horaria). */
function fechaPago(dia: string, t: { dias: string[]; meses: string[] }, idioma: Idioma) {
  const d = new Date(`${dia}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return dia;
  const nombre = t.dias[d.getUTCDay()] ?? '';
  const mes = t.meses[d.getUTCMonth()] ?? '';
  return idioma === 'en'
    ? `${nombre}, ${mes} ${d.getUTCDate()}`
    : `${nombre} ${d.getUTCDate()} ${mes}`;
}

const CLASE_CUENTA = {
  al_dia: 'insignia insignia-aprobado',
  cerca_del_tope: 'insignia insignia-pendiente',
  tope: 'insignia insignia-rechazado',
  pausado: 'insignia insignia-rechazado',
} as const;

const de = (textos: Record<string, string>, clave: string) =>
  new Map(Object.entries(textos)).get(clave) ?? clave;

const CLASE_ESTADO = {
  registrado: 'insignia',
  en_verificacion: 'insignia insignia-pendiente',
  aprobado: 'insignia insignia-aprobado',
} as const;

export function MiFlotaSocio({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [vista, setVista] = useState<Vista | null>(null);
  const [qr, setQr] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    void pedir<Vista>('GET', '/datos/socio-flota/mi-flota')
      .then(async (v) => {
        if (!vivo) return;
        setVista(v);
        const imagen = await QRCode.toDataURL(v.socio.enlace, { margin: 1, width: 200 });
        if (vivo) setQr(imagen);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, []);
  async function descargar() {
    if (!vista) return;
    const a = document.createElement('a');
    a.href = await qrParaImprimir(vista.socio.enlace, vista.socio.codigo);
    a.download = `divoox-qr-${vista.socio.codigo}.png`;
    a.click();
  }
  if (error)
    return (
      <section className="super">
        <p className="error-general" role="alert">
          {error}
        </p>
      </section>
    );
  if (!vista)
    return (
      <section className="super">
        <p className="pista">{t.cargando}</p>
      </section>
    );
  const i = idioma === 'en' ? 'en' : 'es';
  const moneda = vista.resumen.moneda ?? null;
  const conCuenta = vista.conductores.some((c) => c.cuenta);
  return (
    <section className="super" data-testid="mi-flota">
      <EncabezadoPagina titulo={t.titulo} detalle={t.detalle(vista.socio.ciudad)} />
      <Metricas>
        <TarjetaMetrica icono="myfleet" etiqueta={t.total} valor={String(vista.resumen.total)} />
        <TarjetaMetrica
          icono="rides"
          tono="exito"
          etiqueta={t.conectados}
          valor={String(vista.resumen.conectados)}
        />
        <TarjetaMetrica
          icono="verifications"
          etiqueta={t.aprobados}
          valor={String(vista.resumen.aprobados)}
        />
        <TarjetaMetrica
          icono="verifications"
          tono="espera"
          etiqueta={t.revisando}
          valor={String(vista.resumen.enVerificacion)}
        />
        {moneda ? (
          <>
            <TarjetaMetrica
              icono="earnings"
              tono="exito"
              dinero="ganancia"
              etiqueta={t.generado}
              valor={formatearMonto(vista.resumen.generado ?? 0, moneda, i)}
            />
            <TarjetaMetrica
              icono="money"
              tono="problema"
              dinero="gasto"
              etiqueta={t.deuda}
              valor={formatearMonto(vista.resumen.deuda ?? 0, moneda, i)}
            />
            <TarjetaMetrica
              icono="incidents"
              tono="espera"
              etiqueta={t.bloqueados}
              valor={String(vista.resumen.bloqueados ?? 0)}
            />
          </>
        ) : null}
      </Metricas>
      {vista.semana ? (
        <div className="flex-tarjeta" data-testid="mi-flota-semana">
          <p>
            <strong>{t.diaPago(fechaPago(vista.semana.diaPago, t, idioma))}</strong>
          </p>
          <p className="pista">{t.comoPagan}</p>
        </div>
      ) : null}
      {vista.participacion && moneda ? (
        <div className="mi-flota-parte" data-testid="mi-flota-parte">
          <span>{t.tuParte}</span>
          <strong>
            {formatearMonto(
              vista.participacion.ganancia + vista.participacion.publicidad,
              moneda,
              i,
            )}
          </strong>
          <small>
            {t.tuParteDetalle(
              formatearMonto(vista.participacion.ganancia, moneda, i),
              formatearMonto(vista.participacion.publicidad, moneda, i),
            )}
            {vista.conductores.some((c) => c.tu) ? ` ${t.sinLoTuyo}` : ''}
          </small>
        </div>
      ) : null}
      <div className="flex-tarjeta" data-testid="mi-flota-codigo">
        <div className="flex-inline" style={{ gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          {qr ? (
            <img
              loading="lazy"
              decoding="async"
              src={qr}
              alt={`QR ${vista.socio.enlace}`}
              width={160}
              height={160}
            />
          ) : null}
          <div>
            <p>
              {t.tuCodigo}:{' '}
              <strong style={{ fontSize: 22, letterSpacing: 1 }}>{vista.socio.codigo}</strong>
            </p>
            <p>
              {t.tuEnlace}: <a href={vista.socio.enlace}>{vista.socio.enlace}</a>
            </p>
            <p className="pista">{t.comoSumar}</p>
            <button type="button" className="boton" onClick={() => void descargar()}>
              {t.descargar}
            </button>
          </div>
        </div>
      </div>
      {vista.conductores.length === 0 ? (
        <p className="pista">{t.vacio}</p>
      ) : (
        <div className="tabla-ancha">
          <table className="tabla" aria-label={t.titulo} data-testid="mi-flota-tabla">
            <thead>
              <tr>
                <th>{t.persona}</th>
                <th>{t.vehiculo}</th>
                <th>{t.estado}</th>
                {conCuenta ? (
                  <>
                    <th>{t.semana}</th>
                    <th>{t.debe}</th>
                  </>
                ) : null}
                <th>{t.desde}</th>
              </tr>
            </thead>
            <tbody>
              {vista.conductores.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.nombre}</strong>
                    {c.tu ? (
                      <>
                        {' '}
                        <span className="insignia" data-testid="mi-flota-tu">
                          {t.tu}
                        </span>
                      </>
                    ) : null}
                  </td>
                  <td>{c.vehiculo ? de(t.vehiculos, c.vehiculo) : t.sinVehiculo}</td>
                  <td>
                    <span className={CLASE_ESTADO[c.estado]}>{de(t.estados, c.estado)}</span>{' '}
                    {c.conectado ? (
                      <span className="insignia insignia-aprobado">{t.conectado}</span>
                    ) : null}
                  </td>
                  {conCuenta ? (
                    c.cuenta ? (
                      <>
                        <td>
                          {t.viajes(c.cuenta.viajes)}
                          {c.cuenta.fletes ? ` · ${t.fletes(c.cuenta.fletes)}` : ''} ·{' '}
                          <span className="mi-flota-verde">
                            {formatearMonto(c.cuenta.generado, c.cuenta.moneda, i)}
                          </span>
                        </td>
                        <td>
                          <span className={c.cuenta.deuda > 0 ? 'mi-flota-rojo' : undefined}>
                            {/* Sin tope en esa moneda, solo lo que debe (nunca «0,00 de 0,00»). */}
                            {c.cuenta.tope > 0
                              ? t.deTope(
                                  formatearMonto(c.cuenta.deuda, c.cuenta.moneda, i),
                                  formatearMonto(c.cuenta.tope, c.cuenta.moneda, i),
                                )
                              : formatearMonto(c.cuenta.deuda, c.cuenta.moneda, i)}
                          </span>{' '}
                          <span className={CLASE_CUENTA[c.cuenta.estado]}>
                            {de(t.cuentas, c.cuenta.estado)}
                          </span>
                        </td>
                      </>
                    ) : (
                      <>
                        <td>—</td>
                        <td>—</td>
                      </>
                    )
                  ) : null}
                  <td>{c.desde.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {/* C-CASOS-SOPORTE: su código de soporte y sus casos, con la misma pieza del Gerente. */}
      <MisCasos idioma={idioma} ruta="/datos/socio-flota/casos" />
    </section>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { type Idioma, ErrorApi, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { usePermisos } from './permisosPanel';
import { Metricas, Pastilla, Tabla, Tarjeta, TarjetaMetrica, type Tono } from './armazon/Piezas';

/**
 * C-PRUEBA-TIMBRE (17 dic 2026, Richard por Gerencia; nace en El Vigía) — todos los países.
 * «Probar timbre de la zona», dentro de Operación de ciudad: una oferta de PRUEBA a cada conductor
 * de la ciudad con el servicio activo (conectado o no). Llega como una oferta normal y NO es un viaje:
 * el conductor toca Aceptar y queda «Me llegó». Debajo, el resultado de cada uno (si le llegó, cuándo,
 * cuántos segundos tardó, si el aviso salió, la versión de su app) y «Repetir solo a los que faltan».
 * Mirar solo lee; mandar la prueba pide una confirmación en pantalla (nunca window.confirm).
 */
export const REFRESCO_PRUEBA_MS = 30_000;
/** Con pruebas abiertas se mira más seguido: la gente está tocando Aceptar ahora. */
export const REFRESCO_PRUEBA_ABIERTA_MS = 6_000;
/** C-PRUEBA-TIMBRE-TANDAS: si hay gente en cola y nadie está mandando, se pide seguir (no más seguido que esto). */
export const ESPERA_SEGUIR_MS = 8_000;

type Servicio = 'moto' | 'carro';
type EstadoPrueba =
  | 'sin_probar'
  | 'verificado'
  | 'abierta'
  | 'vista'
  | 'aviso_llego'
  | 'sin_respuesta'
  | 'aviso_fallo'
  | 'sin_aviso'
  | 'en_cola'
  | 'ocupado';

export type FilaPrueba = {
  conductorId: string;
  nombre: string;
  vehiculo: string | null;
  conectado: boolean;
  haceMin: number | null;
  versionApp: string | null;
  canalOfertas: boolean | null;
  estado: EstadoPrueba;
  enviadaEn: string | null;
  vistaEn: string | null;
  confirmadaEn: string | null;
  respuesta: 'aceptada' | 'rechazada' | null;
  segundos: number | null;
  recibo: string | null;
  reciboError: string;
  repeticion: number;
  abierta: boolean;
  verificadoHoy: boolean;
};

export type DatosPrueba = {
  servicio: Servicio;
  ultimoEnvio: string | null;
  /** ¿Hay una tanda saliendo ahora mismo? */
  trabajando: boolean;
  resumen: {
    total: number;
    verificados: number;
    abiertas: number;
    sinRespuesta: number;
    sinAviso: number;
    avisoFallo: number;
    ocupados: number;
    sinProbar: number;
    enCola: number;
    faltan: number;
  };
  conductores: FilaPrueba[];
};

const T = {
  es: {
    titulo: 'Probar timbre de la zona',
    explicacion:
      'Manda una oferta de PRUEBA a cada conductor de esta ciudad con el servicio activo, conectado o no. Le llega como una oferta normal, con su aviso y su sonido. No es un viaje: no cobra nada ni cambia nada de su cuenta. Cuando toca «Aceptar», queda como «Me llegó» y no vuelve a recibir la prueba ese día.',
    servicio: 'Servicio',
    servicios: { moto: 'Moto', carro: 'Carro' } as Record<Servicio, string>,
    probar: 'Probar timbre de la zona',
    repetir: 'Repetir solo a los que faltan',
    mandando: 'Mandando…',
    confirmaTodos: (n: number, s: string) =>
      `Se va a mandar una oferta de prueba de ${s} a los conductores de esta ciudad que no la recibieron hoy (hasta ${n}). Les va a sonar el celular.`,
    confirmaFaltan: (n: number) =>
      `Se le va a repetir la prueba a ${n} ${n === 1 ? 'conductor' : 'conductores'} que todavía no confirmaron. A quien ya confirmó no se le manda.`,
    mandar: 'Sí, mandar',
    cancelar: 'Cancelar',
    sinPermiso: 'Tu acceso no incluye mandar la prueba.',
    enviado: (n: number) =>
      n === 0
        ? 'No se mandó ninguna: todos ya la recibieron hoy, confirmaron o están en un viaje.'
        : `Prueba mandada a ${n} ${n === 1 ? 'conductor' : 'conductores'}. Esta pantalla se actualiza sola.`,
    error: 'No pudimos mandar la prueba. Intenta de nuevo.',
    errorLeer: 'No pudimos leer la prueba de esta ciudad. Lo volvemos a intentar.',
    verificados: 'Me llegó',
    verificadosDetalle: (t: number, s: string) => `De ${t} conductores con ${s}`,
    faltan: 'Faltan',
    faltanDetalle: 'No han confirmado',
    sinAviso: 'Sin aviso registrado',
    sinAvisoDetalle: 'No tienen el aviso encendido',
    ocupados: 'En un viaje',
    ocupadosDetalle: 'No se les prueba ahora',
    ultimo: (h: string) => `Última prueba: ${h}.`,
    enCola: (n: number) =>
      `Mandando de a poco, unos 30 conductores por minuto para no saturar el servicio: faltan ${n} por recibir su aviso.`,
    sinPrueba: 'Todavía no se probó el timbre en esta ciudad hoy.',
    sinConductores: 'Esta ciudad no tiene conductores con este servicio activo.',
    columnas: { conductor: 'Conductor', resultado: 'Resultado', aviso: 'Aviso', app: 'App' },
    estados: {
      sin_probar: 'Sin probar',
      verificado: 'Me llegó',
      abierta: 'Esperando…',
      vista: 'En su pantalla',
      aviso_llego: 'Aviso llegó, la app no la mostró',
      sin_respuesta: 'No respondió',
      aviso_fallo: 'El aviso falló',
      sin_aviso: 'Sin aviso registrado',
      en_cola: 'En cola',
      ocupado: 'En un viaje u oferta',
    } as Record<EstadoPrueba, string>,
    vistaVencida: 'La vio, no confirmó',
    pistas: {
      aviso_llego:
        'El celular recibió el aviso pero la app no mostró la oferta: puede tener la app cerrada o desconectada, o el sonido apagado.',
      sin_respuesta:
        'No hay recibo de que el aviso llegara ni la app la mostró: puede estar sin internet o con la app cerrada.',
      aviso_fallo: 'El servicio de avisos no pudo entregarla.',
      sin_aviso: 'Que abra Divoox Driver y toque «Permitir» cuando pida las notificaciones.',
      en_cola:
        'Le toca en unos minutos: la prueba sale de a poco (unos 30 conductores por minuto) para no saturar el servicio.',
      ocupado: 'Tiene un viaje o una oferta de verdad: no se le manda la prueba.',
      verificado: '',
    } as Record<EstadoPrueba, string>,
    confirmo: (s: number | null, r: 'aceptada' | 'rechazada' | null) =>
      `${r === 'rechazada' ? 'La rechazó' : 'Aceptó'}${s == null ? '' : ` a los ${s} s`}`,
    repetida: 'Repetida',
    conectado: 'Conectado',
    desconectado: 'Desconectado',
    hace: (m: number | null) =>
      m === null
        ? 'Nunca abrió la app'
        : m < 1
          ? 'ahora'
          : m < 60
            ? `hace ${m} min`
            : m < 60 * 48
              ? `hace ${Math.round(m / 60)} h`
              : `hace ${Math.round(m / 1440)} días`,
    recibos: {
      entregado: 'Entregado al celular',
      enviado: 'Enviado, esperando recibo',
      fallo: 'Falló',
    } as Record<string, string>,
    sinRecibo: 'Sin recibo todavía',
    motivos: {
      DeviceNotRegistered: 'la app ya no está en ese celular',
      MessageRateExceeded: 'demasiados avisos seguidos',
      InvalidCredentials: 'falla de credenciales de avisos',
      MismatchSenderId: 'falla de credenciales de avisos',
    } as Record<string, string>,
    canal: 'Con tono de oferta largo',
    sinCanal: 'Sin tono largo (app vieja)',
    sinTelefono: 'Sin teléfono con avisos',
    sonido:
      'El servidor no puede saber si el sonido está apagado en el celular; si el aviso llegó y la oferta no apareció, eso es lo primero a revisar.',
    version: (v: string | null) => (v ? `Versión ${v}` : 'Versión desconocida'),
    nada: '—',
  },
  en: {
    titulo: 'Test the zone’s ring',
    explicacion:
      'Sends a TEST offer to every driver in this city with the service on, online or not. It arrives as a normal offer, with its notification and sound. It is not a ride: nothing is charged and nothing changes on their account. When they tap “Accept,” it counts as “Got it” and they don’t get the test again that day.',
    servicio: 'Service',
    servicios: { moto: 'Moto', carro: 'Car' } as Record<Servicio, string>,
    probar: 'Test the zone’s ring',
    repetir: 'Repeat only to those missing',
    mandando: 'Sending…',
    confirmaTodos: (n: number, s: string) =>
      `A ${s} test offer will go to the drivers in this city who haven’t received one today (up to ${n}). Their phones will ring.`,
    confirmaFaltan: (n: number) =>
      `The test will be repeated to ${n} ${n === 1 ? 'driver' : 'drivers'} who haven’t confirmed yet. Nobody who already confirmed gets it.`,
    mandar: 'Yes, send',
    cancelar: 'Cancel',
    sinPermiso: 'Your access doesn’t include sending the test.',
    enviado: (n: number) =>
      n === 0
        ? 'None sent: everyone already got it today, confirmed, or is on a ride.'
        : `Test sent to ${n} ${n === 1 ? 'driver' : 'drivers'}. This screen refreshes by itself.`,
    error: 'We couldn’t send the test. Try again.',
    errorLeer: 'We couldn’t read this city’s test. We’ll try again.',
    verificados: 'Got it',
    verificadosDetalle: (t: number, s: string) => `Of ${t} drivers with ${s}`,
    faltan: 'Missing',
    faltanDetalle: 'Haven’t confirmed',
    sinAviso: 'No notification on file',
    sinAvisoDetalle: 'Notifications are off',
    ocupados: 'On a ride',
    ocupadosDetalle: 'Not tested right now',
    ultimo: (h: string) => `Last test: ${h}.`,
    enCola: (n: number) =>
      `Sending a little at a time, about 30 drivers per minute so the service isn’t overloaded: ${n} still waiting for their notification.`,
    sinPrueba: 'The ring hasn’t been tested in this city today.',
    sinConductores: 'This city has no drivers with this service on.',
    columnas: { conductor: 'Driver', resultado: 'Result', aviso: 'Notification', app: 'App' },
    estados: {
      sin_probar: 'Not tested',
      verificado: 'Got it',
      abierta: 'Waiting…',
      vista: 'On their screen',
      aviso_llego: 'Notification arrived, the app didn’t show it',
      sin_respuesta: 'No response',
      aviso_fallo: 'Notification failed',
      sin_aviso: 'No notification on file',
      en_cola: 'In line',
      ocupado: 'On a ride or an offer',
    } as Record<EstadoPrueba, string>,
    vistaVencida: 'Saw it, didn’t confirm',
    pistas: {
      aviso_llego:
        'The phone received the notification but the app didn’t show the offer: the app may be closed or offline, or the sound off.',
      sin_respuesta:
        'There is no receipt that the notification arrived and the app didn’t show it: they may be offline or have the app closed.',
      aviso_fallo: 'The notification service couldn’t deliver it.',
      sin_aviso: 'They should open Divoox Driver and tap “Allow” when it asks for notifications.',
      en_cola:
        'Their turn comes in a few minutes: the test goes out a little at a time (about 30 drivers per minute) so the service isn’t overloaded.',
      ocupado: 'They have a real ride or offer: the test isn’t sent.',
      verificado: '',
    } as Record<EstadoPrueba, string>,
    confirmo: (s: number | null, r: 'aceptada' | 'rechazada' | null) =>
      `${r === 'rechazada' ? 'Declined it' : 'Accepted'}${s == null ? '' : ` after ${s} s`}`,
    repetida: 'Repeated',
    conectado: 'Online',
    desconectado: 'Offline',
    hace: (m: number | null) =>
      m === null
        ? 'Never opened the app'
        : m < 1
          ? 'now'
          : m < 60
            ? `${m} min ago`
            : m < 60 * 48
              ? `${Math.round(m / 60)} h ago`
              : `${Math.round(m / 1440)} days ago`,
    recibos: {
      entregado: 'Delivered to the phone',
      enviado: 'Sent, awaiting receipt',
      fallo: 'Failed',
    } as Record<string, string>,
    sinRecibo: 'No receipt yet',
    motivos: {
      DeviceNotRegistered: 'the app is no longer on that phone',
      MessageRateExceeded: 'too many notifications in a row',
      InvalidCredentials: 'notification credentials problem',
      MismatchSenderId: 'notification credentials problem',
    } as Record<string, string>,
    canal: 'With the long offer tone',
    sinCanal: 'No long tone (old app)',
    sinTelefono: 'No phone with notifications',
    sonido:
      'The server can’t know whether the sound is off on the phone; if the notification arrived and the offer didn’t show, check that first.',
    version: (v: string | null) => (v ? `Version ${v}` : 'Unknown version'),
    nada: '—',
  },
};

const TONO: Record<EstadoPrueba, Tono> = {
  sin_probar: 'suave',
  verificado: 'exito',
  abierta: 'espera',
  vista: 'espera',
  aviso_llego: 'problema',
  sin_respuesta: 'problema',
  aviso_fallo: 'problema',
  sin_aviso: 'problema',
  en_cola: 'espera',
  ocupado: 'logistica',
};

/** La hora de una fecha de la base (UTC) en la hora de quien mira. */
const hora = (f: string | null, idioma: Idioma) =>
  f
    ? new Date(`${f.replace(' ', 'T')}Z`).toLocaleTimeString(idioma === 'en' ? 'en-US' : 'es', {
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
      })
    : '';

export function PruebaTimbre({ zona, idioma }: { zona: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('repartidores.editar');
  const [servicio, setServicio] = useState<Servicio>('moto');
  const [datos, setDatos] = useState<DatosPrueba | null>(null);
  const [errorLeer, setErrorLeer] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [confirmando, setConfirmando] = useState<null | 'todos' | 'faltan'>(null);
  const [mandando, setMandando] = useState(false);

  const ruta = `/datos/admin/prueba-timbre?zona=${encodeURIComponent(zona)}&servicio=${servicio}`;
  // C-PRUEBA-TIMBRE-TANDAS: la primera lectura es fresca; las de cada pocos segundos piden la versión
  // «ligera» (la lista pesada de conductores sale de memoria en el servidor).
  const leer = useCallback(
    (ligero = false) => {
      pedir<DatosPrueba>('GET', ligero ? `${ruta}&ligero=1` : ruta)
        .then((r) => {
          // Una respuesta que no es de esta pantalla (otra ciudad que llegó tarde) no se pinta.
          if (r && Array.isArray(r.conductores) && r.servicio === servicio) setDatos(r);
          setErrorLeer(false);
        })
        .catch(() => setErrorLeer(true));
    },
    [ruta, servicio],
  );

  const hayAbiertas = (datos?.resumen.abiertas ?? 0) + (datos?.resumen.enCola ?? 0) > 0;
  useEffect(() => {
    leer();
    const cada = hayAbiertas ? REFRESCO_PRUEBA_ABIERTA_MS : REFRESCO_PRUEBA_MS;
    const tic = setInterval(() => {
      if (document.visibilityState === 'visible') leer(true);
    }, cada);
    return () => clearInterval(tic);
  }, [leer, hayAbiertas]);

  // C-PRUEBA-TIMBRE-TANDAS: los avisos salen en segundo plano en el servidor (unos 25 s por petición).
  // Si todavía hay gente en cola y nadie está mandando, esta pantalla pide seguir (como mucho cada 8 s).
  const ultimoSeguir = useRef(0);
  const enCola = datos?.resumen.enCola ?? 0;
  const trabajando = datos?.trabajando ?? false;
  useEffect(() => {
    if (!puede || !enCola || trabajando) return;
    const ahora = Date.now();
    if (ahora - ultimoSeguir.current < ESPERA_SEGUIR_MS) return;
    ultimoSeguir.current = ahora;
    pedir('POST', '/datos/admin/prueba-timbre', { zona, servicio, modo: 'continuar' }).catch(
      () => undefined,
    );
  }, [puede, enCola, trabajando, datos, zona, servicio]);

  async function mandar(modo: 'todos' | 'faltan') {
    setMandando(true);
    setError('');
    setAviso('');
    try {
      const r = await pedir<{ enviadas: number } & DatosPrueba>(
        'POST',
        '/datos/admin/prueba-timbre',
        {
          zona,
          servicio,
          modo,
        },
      );
      if (r && Array.isArray(r.conductores)) setDatos(r);
      setAviso(t.enviado(r?.enviadas ?? 0));
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : t.error);
    } finally {
      setMandando(false);
      setConfirmando(null);
    }
  }

  const r = datos?.resumen;
  const faltanRepetir = (datos?.conductores ?? []).filter(
    (c) =>
      c.enviadaEn &&
      !c.abierta &&
      c.estado !== 'verificado' &&
      c.estado !== 'ocupado' &&
      c.estado !== 'en_cola',
  ).length;
  const porProbar = (datos?.conductores ?? []).filter(
    (c) => !c.enviadaEn && c.estado !== 'ocupado',
  ).length;

  return (
    <Tarjeta titulo={t.titulo} className="prueba-timbre">
      <div data-testid="prueba-timbre">
        <AyudaAqui guia="ring-test" idioma={idioma} />
        <p className="pista">{t.explicacion}</p>
        <div className="fila-campos">
          <label className="campo">
            <span>{t.servicio}</span>
            <select
              value={servicio}
              onChange={(e) => {
                // Otro servicio es otra lista: lo de antes no se queda a la vista (la ciudad se reinicia con `key`).
                setServicio(e.target.value as Servicio);
                setDatos(null);
                setAviso('');
                setError('');
                setConfirmando(null);
              }}
              aria-label={t.servicio}
            >
              <option value="moto">{t.servicios.moto}</option>
              <option value="carro">{t.servicios.carro}</option>
            </select>
          </label>
          <button
            type="button"
            className="boton"
            disabled={!puede || mandando || !datos}
            onClick={() => setConfirmando('todos')}
          >
            {mandando && confirmando === null ? t.mandando : t.probar}
          </button>
          <button
            type="button"
            className="boton secundario"
            disabled={!puede || mandando || faltanRepetir === 0}
            onClick={() => setConfirmando('faltan')}
          >
            {t.repetir}
          </button>
        </div>
        {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
        {confirmando ? (
          <div className="aviso-alarma" role="alertdialog" data-testid="prueba-confirmar">
            <p>
              {confirmando === 'todos'
                ? // eslint-disable-next-line security/detect-object-injection -- `servicio` es moto o carro (el selector)
                  t.confirmaTodos(porProbar, t.servicios[servicio])
                : t.confirmaFaltan(faltanRepetir)}
            </p>
            <div className="fila-campos">
              <button
                type="button"
                className="boton"
                disabled={mandando}
                onClick={() => void mandar(confirmando)}
              >
                {mandando ? t.mandando : t.mandar}
              </button>
              <button
                type="button"
                className="boton secundario"
                disabled={mandando}
                onClick={() => setConfirmando(null)}
              >
                {t.cancelar}
              </button>
            </div>
          </div>
        ) : null}
        {aviso ? (
          <p className="exito-general" role="status">
            {aviso}
          </p>
        ) : null}
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
        {errorLeer ? <p className="suave">{t.errorLeer}</p> : null}
        {r ? (
          <>
            <Metricas>
              <TarjetaMetrica
                etiqueta={t.verificados}
                valor={r.verificados}
                icono="verifications"
                tono={r.verificados ? 'exito' : 'neutro'}
                // eslint-disable-next-line security/detect-object-injection -- `servicio` es moto o carro (el selector)
                detalle={t.verificadosDetalle(r.total, t.servicios[servicio])}
              />
              <TarjetaMetrica
                etiqueta={t.faltan}
                valor={r.faltan}
                icono="signup-reminders"
                tono={r.faltan ? 'problema' : 'exito'}
                detalle={t.faltanDetalle}
              />
              <TarjetaMetrica
                etiqueta={t.sinAviso}
                valor={r.sinAviso + r.avisoFallo}
                icono="tickets"
                tono={r.sinAviso + r.avisoFallo ? 'problema' : 'neutro'}
                detalle={t.sinAvisoDetalle}
              />
              <TarjetaMetrica
                etiqueta={t.ocupados}
                valor={r.ocupados}
                icono="rides"
                tono="logistica"
                detalle={t.ocupadosDetalle}
              />
            </Metricas>
            <p className="pista" data-testid="prueba-ultimo">
              {datos?.ultimoEnvio ? t.ultimo(hora(datos.ultimoEnvio, idioma)) : t.sinPrueba}
            </p>
            {r.enCola ? (
              <p className="pista" data-testid="prueba-cola" role="status">
                {t.enCola(r.enCola)}
              </p>
            ) : null}
            <p className="pista">{t.sonido}</p>
            <Tabla
              vacio={t.sinConductores}
              columnas={[
                { clave: 'conductor', titulo: t.columnas.conductor },
                { clave: 'resultado', titulo: t.columnas.resultado },
                { clave: 'aviso', titulo: t.columnas.aviso },
                { clave: 'app', titulo: t.columnas.app },
              ]}
              filas={datos!.conductores.map((c) => ({
                id: c.conductorId,
                conductor: (
                  <span className="operacion-celda">
                    <strong>{c.nombre}</strong>
                    <small className="suave">
                      {c.conectado ? t.conectado : t.desconectado} · {t.hace(c.haceMin)}
                    </small>
                  </span>
                ),
                resultado: (
                  <span className="operacion-celda">
                    <span>
                      <Pastilla tono={TONO[c.estado]}>
                        {c.estado === 'vista' && !c.abierta ? t.vistaVencida : t.estados[c.estado]}
                      </Pastilla>
                    </span>
                    {c.respuesta ? (
                      <small className="suave">
                        {t.confirmo(c.segundos, c.respuesta)} · {hora(c.confirmadaEn, idioma)}
                      </small>
                    ) : c.enviadaEn ? (
                      <small className="suave">
                        {hora(c.enviadaEn, idioma)}
                        {c.repeticion ? ` · ${t.repetida}` : ''}
                      </small>
                    ) : null}
                    {c.estado !== 'verificado' && t.pistas[c.estado] ? (
                      <small className="suave">{t.pistas[c.estado]}</small>
                    ) : null}
                  </span>
                ),
                aviso: (
                  <span className="operacion-celda">
                    <span>
                      {c.recibo ? (
                        <Pastilla
                          tono={
                            c.recibo === 'entregado'
                              ? 'exito'
                              : c.recibo === 'fallo'
                                ? 'problema'
                                : 'espera'
                          }
                        >
                          {t.recibos[c.recibo] ?? c.recibo}
                        </Pastilla>
                      ) : (
                        <small className="suave">{c.enviadaEn ? t.sinRecibo : t.nada}</small>
                      )}
                    </span>
                    {c.reciboError ? (
                      <small className="suave">{t.motivos[c.reciboError] ?? c.reciboError}</small>
                    ) : null}
                    <small className="suave">
                      {c.canalOfertas === null
                        ? t.sinTelefono
                        : c.canalOfertas
                          ? t.canal
                          : t.sinCanal}
                    </small>
                  </span>
                ),
                app: <small className="suave">{t.version(c.versionApp)}</small>,
              }))}
            />
          </>
        ) : null}
      </div>
    </Tarjeta>
  );
}

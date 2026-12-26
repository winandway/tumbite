import { useCallback, useEffect, useState } from 'react';
import {
  type ConfigCamiones,
  ErrorApi,
  type Idioma,
  enIdioma,
  formatearMonto,
} from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { Insignia } from './diseno/Insignia';
import { fechaSuper } from './horario';
import { ListaCasos, TarjetaCaso, useFiltroCiudad } from './armazon/Piezas';
import './camionesZonas.css';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard) — Venezuela. En «Países y servicios»:
 * Camiones por ciudad (nace apagado en todas), los interruptores y topes de la función, lo que pasó
 * en la semana y los acuerdos cerrados, cada uno en su tarjeta. Divoox no toca el pago del flete:
 * aquí solo se ve la comisión, que sale del saldo prepago del conductor al entregar.
 */
const T = {
  es: {
    titulo: 'Camiones por ciudad',
    ayuda:
      'Avisos clasificados de camiones: el cliente publica su carga una vez, los camiones de la ciudad contestan con su precio y el trato se cierra por el chat. Encender una ciudad pone el cuadro «Camiones» en el inicio de todos, en cualquier país.',
    ciudad: 'Ciudad',
    estado: 'Estado',
    camiones: 'Camiones aprobados',
    abiertas: 'Cargas abiertas',
    encender: (c: string) => `Encender en ${c}`,
    apagar: (c: string) => `Apagar en ${c}`,
    encendida: 'Encendida',
    pruebas: 'Solo pruebas',
    apagada: 'Apagada',
    error: 'No pudimos traer Camiones. Revisa tu conexión.',
    semana: 'Últimos siete días',
    cargas7: 'Cargas publicadas',
    respuestas7: 'Precios contestados',
    acuerdos7: 'Acuerdos aceptados',
    avisosCelular7: 'Avisos por celular escrito',
    smsHoy: 'Mensajes de texto hoy',
    ajustes: 'Interruptores y topes',
    guardar: 'Guardar los cambios de Camiones',
    guardado: 'Guardado.',
    interruptores: {
      bannerInicio: 'Banner «Contrata camiones» en el inicio',
      smsActivo: 'Mensaje de texto al camión desconectado',
      taparCelular: 'Tapar el celular escrito antes del acuerdo (apagado: solo se avisa)',
      compartirCelularTrasAcuerdo: 'Mostrar el celular de cada uno al aceptar el acuerdo',
      avisarCiudadDestino: 'Avisar también a los camiones de la ciudad de destino',
      fotoRegistroPublica: 'Usar la foto del registro si el conductor no publicó la suya',
      referenciaActiva: 'Mostrar el rango de precios de viajes parecidos',
    },
    topes: {
      diasAbierta: 'Días que una carga queda abierta',
      cargasPorClienteDia: 'Cargas por cliente al día',
      smsPorCamionDia: 'Mensajes de texto por camión al día',
      smsPorClienteDia: 'Mensajes de texto por cliente al día',
      smsPorCiudadDia: 'Mensajes de texto por ciudad al día',
      silencioDesde: 'Sin mensajes de texto desde las (hora)',
      silencioHasta: 'Sin mensajes de texto hasta las (hora)',
      referenciaMinAcuerdos: 'Acuerdos mínimos para mostrar el rango',
      referenciaMinConductores: 'Conductores distintos para mostrar el rango',
      referenciaDias: 'Días que cuentan para el rango',
      calificacionDiasCiega: 'Días para publicar una calificación sin la del otro',
    },
    acuerdos: 'Acuerdos',
    sinAcuerdos: 'Todavía no hay acuerdos.',
    con: (cliente: string, conductor: string) => `${cliente} con ${conductor}`,
    pasos: {
      contratado: 'Contratado',
      recogida: 'Carga recogida',
      en_viaje: 'En viaje',
      entregado: 'Entregado',
      pagado: 'Pagado',
    },
    cancelado: 'Cancelado',
    precio: 'Precio del flete',
    comision: 'Comisión de Divoox',
    comisionEstados: {
      cobrada: 'cobrada',
      pendiente: 'pendiente: al conductor no le alcanzó el saldo',
      prevista: 'se cobra al entregar',
      sin: 'sin comisión',
    },
    dia: 'Día del viaje',
    aceptado: 'Aceptado',
    cancelar: (cliente: string, conductor: string) =>
      `Cancelar el flete de ${cliente} con ${conductor}`,
    motivo: 'Motivo (le llega a los dos)',
    confirmar: (cliente: string, conductor: string) =>
      `Sí, cancelar el flete de ${cliente} con ${conductor}`,
    volver: 'No cancelar',
    faltaMotivo: 'Escribe el motivo.',
  },
  en: {
    titulo: 'Trucks by city',
    ayuda:
      'Truck classifieds: the customer posts a load once, trucks in that city reply with their price and the deal is closed in the chat. Turning a city on puts the “Trucks” tile on everyone’s home screen, in any country.',
    ciudad: 'City',
    estado: 'Status',
    camiones: 'Approved trucks',
    abiertas: 'Open loads',
    encender: (c: string) => `Turn on in ${c}`,
    apagar: (c: string) => `Turn off in ${c}`,
    encendida: 'On',
    pruebas: 'Testing only',
    apagada: 'Off',
    error: 'We could not load Trucks. Check your connection.',
    semana: 'Last seven days',
    cargas7: 'Loads posted',
    respuestas7: 'Prices sent',
    acuerdos7: 'Deals accepted',
    avisosCelular7: 'Phone-number notices',
    smsHoy: 'Text messages today',
    ajustes: 'Switches and limits',
    guardar: 'Save the Trucks changes',
    guardado: 'Saved.',
    interruptores: {
      bannerInicio: '“Hire a truck” banner on the home screen',
      smsActivo: 'Text message to an offline truck',
      taparCelular: 'Hide a phone number written before the deal (off: notice only)',
      compartirCelularTrasAcuerdo: 'Show each other’s phone once the deal is accepted',
      avisarCiudadDestino: 'Also notify trucks in the destination city',
      fotoRegistroPublica: 'Use the registration photo when the driver has not posted one',
      referenciaActiva: 'Show the price range of similar hauls',
    },
    topes: {
      diasAbierta: 'Days a load stays open',
      cargasPorClienteDia: 'Loads per customer per day',
      smsPorCamionDia: 'Text messages per truck per day',
      smsPorClienteDia: 'Text messages per customer per day',
      smsPorCiudadDia: 'Text messages per city per day',
      silencioDesde: 'No text messages from (hour)',
      silencioHasta: 'No text messages until (hour)',
      referenciaMinAcuerdos: 'Minimum deals to show the range',
      referenciaMinConductores: 'Different drivers to show the range',
      referenciaDias: 'Days counted for the range',
      calificacionDiasCiega: 'Days to publish a rating without the other one',
    },
    acuerdos: 'Deals',
    sinAcuerdos: 'There are no deals yet.',
    con: (cliente: string, conductor: string) => `${cliente} with ${conductor}`,
    pasos: {
      contratado: 'Booked',
      recogida: 'Load picked up',
      en_viaje: 'On the way',
      entregado: 'Delivered',
      pagado: 'Paid',
    },
    cancelado: 'Canceled',
    precio: 'Haul price',
    comision: 'Divoox commission',
    comisionEstados: {
      cobrada: 'charged',
      pendiente: 'pending: the driver’s balance was not enough',
      prevista: 'charged on delivery',
      sin: 'no commission',
    },
    dia: 'Haul day',
    aceptado: 'Accepted',
    cancelar: (cliente: string, conductor: string) => `Cancel ${cliente}’s haul with ${conductor}`,
    motivo: 'Reason (both of them get it)',
    confirmar: (cliente: string, conductor: string) =>
      `Yes, cancel ${cliente}’s haul with ${conductor}`,
    volver: 'Keep the haul',
    faltaMotivo: 'Enter the reason.',
  },
};

type Textos = (typeof T)['es'];
type ZonaFila = {
  id: string;
  nombre: string;
  pais: string;
  estado: string;
  camiones: number;
  cargasAbiertas: number;
};
type Acuerdo = {
  id: string;
  estado: 'aceptado' | 'cancelado';
  paso: string | null;
  precio: number;
  moneda: string;
  queLleva: string;
  recoger: string;
  entregar: string;
  dia: string;
  comisionPrevista: number;
  comisionCobrada: number;
  comisionEstado: string | null;
  aceptadoEn: string | null;
  creadoEn: string;
  ciudad: string;
  cliente: string;
  conductor: string;
};
type Totales = {
  cargas7: number;
  respuestas7: number;
  acuerdos7: number;
  smsHoy: number;
  avisosCelular7: number;
};
type Respuesta = {
  config: ConfigCamiones;
  zonas: ZonaFila[];
  acuerdos: Acuerdo[];
  totales: Totales | null;
};

const INTERRUPTORES = [
  'bannerInicio',
  'smsActivo',
  'taparCelular',
  'compartirCelularTrasAcuerdo',
  'avisarCiudadDestino',
  'fotoRegistroPublica',
  'referenciaActiva',
] as const;
const TOPES = [
  'diasAbierta',
  'cargasPorClienteDia',
  'smsPorCamionDia',
  'smsPorClienteDia',
  'smsPorCiudadDia',
  'silencioDesde',
  'silencioHasta',
  'referenciaMinAcuerdos',
  'referenciaMinConductores',
  'referenciaDias',
  'calificacionDiasCiega',
] as const;
const TOTALES = ['cargas7', 'respuestas7', 'acuerdos7', 'avisosCelular7', 'smsHoy'] as const;

const de = <V,>(o: Record<string, V>, clave: string): V | undefined =>
  new Map(Object.entries(o)).get(clave);

export function CamionesZonas({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [borrador, setBorrador] = useState<Partial<ConfigCamiones>>({});
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(() => {
    pedir<Respuesta>('GET', '/datos/admin/camiones')
      .then((r) =>
        setDatos({
          config: r.config,
          zonas: Array.isArray(r?.zonas) ? r.zonas : [],
          acuerdos: Array.isArray(r?.acuerdos) ? r.acuerdos : [],
          totales: r?.totales ?? null,
        }),
      )
      .catch(() => setError(t.error));
  }, [t.error]);
  useEffect(cargar, [cargar]);

  async function cambiarZona(z: ZonaFila) {
    setError('');
    try {
      await pedir('PUT', `/datos/admin/camiones/zonas/${z.id}`, {
        activo: z.estado !== 'disponible',
      });
      cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  async function guardar() {
    if (guardando || !Object.keys(borrador).length) return;
    setGuardando(true);
    setError('');
    setAviso('');
    try {
      const r = await pedir<{ config: ConfigCamiones }>(
        'PUT',
        '/datos/admin/camiones/config',
        borrador,
      );
      setDatos((d) => (d ? { ...d, config: r.config } : d));
      setBorrador({});
      setAviso(t.guardado);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setGuardando(false);
    }
  }

  const config = datos ? { ...datos.config, ...borrador } : null;
  const filtro = useFiltroCiudad(datos?.acuerdos ?? [], idioma);

  return (
    <section className="tarjeta-form" data-testid="camiones-zonas">
      <h2>
        {t.titulo} <AyudaAqui guia="trucks-classifieds" idioma={idioma} />
      </h2>
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}
      {datos ? (
        <>
          <div className="tabla-ancha">
            <table className="tabla">
              <thead>
                <tr>
                  <th>{t.ciudad}</th>
                  <th>{t.estado}</th>
                  <th>{t.camiones}</th>
                  <th>{t.abiertas}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {datos.zonas.map((z) => (
                  <tr key={z.id} data-testid={`camiones-zona-${z.id}`}>
                    <th scope="row">{z.nombre}</th>
                    <td>
                      <Insignia
                        tono={
                          z.estado === 'disponible'
                            ? 'hecho'
                            : z.estado === 'pruebas'
                              ? 'pendiente'
                              : 'apagado'
                        }
                      >
                        {z.estado === 'disponible'
                          ? t.encendida
                          : z.estado === 'pruebas'
                            ? t.pruebas
                            : t.apagada}
                      </Insignia>
                    </td>
                    <td>{z.camiones}</td>
                    <td>{z.cargasAbiertas}</td>
                    <td>
                      <button type="button" onClick={() => void cambiarZona(z)}>
                        {z.estado === 'disponible' ? t.apagar(z.nombre) : t.encender(z.nombre)}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {datos.totales ? (
            <>
              <h3>{t.semana}</h3>
              <dl className="camiones-totales" data-testid="camiones-totales">
                {TOTALES.map((clave) => (
                  <div key={clave}>
                    <dt>{de(t, clave) as string}</dt>
                    <dd>{de(datos.totales ?? {}, clave) ?? 0}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : null}

          <h3>{t.ajustes}</h3>
          {config ? (
            <form
              className="camiones-ajustes"
              data-testid="camiones-ajustes"
              onSubmit={(e) => {
                e.preventDefault();
                void guardar();
              }}
            >
              {INTERRUPTORES.map((clave) => (
                <label key={clave} className="casilla">
                  <input
                    type="checkbox"
                    checked={Boolean(de(config, clave))}
                    onChange={(e) => {
                      setAviso('');
                      setBorrador((b) => ({ ...b, [clave]: e.target.checked }));
                    }}
                    data-testid={`camiones-${clave}`}
                  />
                  <span>{de(t.interruptores, clave)}</span>
                </label>
              ))}
              <div className="camiones-topes">
                {TOPES.map((clave) => (
                  <label key={clave}>
                    <span>{de(t.topes, clave)}</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={String(de(config, clave) ?? '')}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        setAviso('');
                        if (e.target.value !== '' && Number.isFinite(n))
                          setBorrador((b) => ({ ...b, [clave]: Math.round(n) }));
                      }}
                      data-testid={`camiones-${clave}`}
                    />
                  </label>
                ))}
              </div>
              <button
                type="submit"
                className="boton"
                disabled={guardando || !Object.keys(borrador).length}
              >
                {t.guardar}
              </button>
              {aviso ? (
                <p role="status" className="exito">
                  {aviso}
                </p>
              ) : null}
            </form>
          ) : null}

          <h3>{t.acuerdos}</h3>
          {filtro.selector}
          {filtro.visibles.length ? (
            <ListaCasos testId="camiones-acuerdos">
              {filtro.visibles.map((a) => (
                <TarjetaAcuerdo key={a.id} a={a} t={t} idioma={idioma} alCambiar={cargar} />
              ))}
            </ListaCasos>
          ) : (
            <p className="pista">{t.sinAcuerdos}</p>
          )}
        </>
      ) : null}
    </section>
  );
}

function TarjetaAcuerdo({
  a,
  t,
  idioma,
  alCambiar,
}: {
  a: Acuerdo;
  t: Textos;
  idioma: Idioma;
  alCambiar: () => void;
}) {
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const comision = a.comisionCobrada || a.comisionPrevista;
  const estadoComision =
    a.comisionEstado === 'cobrada'
      ? t.comisionEstados.cobrada
      : a.comisionEstado === 'pendiente'
        ? t.comisionEstados.pendiente
        : comision > 0
          ? t.comisionEstados.prevista
          : t.comisionEstados.sin;
  // Se puede cancelar mientras el flete no quedó pagado.
  const vivo = a.estado === 'aceptado' && a.paso !== 'pagado';

  async function cancelar() {
    if (ocupado) return;
    if (motivo.trim().length < 3) return setError(t.faltaMotivo);
    setOcupado(true);
    setError('');
    try {
      await pedir('POST', `/datos/admin/camiones/acuerdos/${a.id}/cancelar`, {
        motivo: motivo.trim(),
      });
      setCancelando(false);
      alCambiar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <TarjetaCaso
      testId={`camiones-acuerdo-${a.id}`}
      quien={t.con(a.cliente, a.conductor)}
      ciudad={a.ciudad}
      // La comisión es ingreso de Divoox: en verde. El precio del flete es entre ellos dos.
      monto={comision > 0 ? formatearMonto(comision, a.moneda, idioma) : undefined}
      montoTono={a.comisionEstado === 'pendiente' ? 'neutro' : 'exito'}
      detalle={`${t.comision}: ${estadoComision}`}
      acciones={
        !vivo ? undefined : cancelando ? (
          <div className="camiones-cancelar">
            <label>
              <span>{t.motivo}</span>
              <input
                value={motivo}
                maxLength={200}
                onChange={(e) => setMotivo(e.target.value)}
                data-testid={`camiones-motivo-${a.id}`}
              />
            </label>
            <div className="fila-botones">
              <button
                type="button"
                className="boton peligro"
                disabled={ocupado}
                onClick={() => void cancelar()}
              >
                {t.confirmar(a.cliente, a.conductor)}
              </button>
              <button
                type="button"
                className="boton terciario"
                onClick={() => {
                  setCancelando(false);
                  setError('');
                }}
              >
                {t.volver}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="boton terciario" onClick={() => setCancelando(true)}>
            {t.cancelar(a.cliente, a.conductor)}
          </button>
        )
      }
    >
      <p>
        <Insignia tono={a.estado === 'cancelado' ? 'apagado' : 'hecho'}>
          {a.estado === 'cancelado'
            ? t.cancelado
            : ((de(t.pasos, a.paso ?? 'contratado') as string | undefined) ?? t.pasos.contratado)}
        </Insignia>
      </p>
      <p>{a.queLleva}</p>
      <p>{`${a.recoger} → ${a.entregar}`}</p>
      <p>
        {`${t.precio}: ${formatearMonto(a.precio, a.moneda, idioma)} · ${t.dia}: ${a.dia}`}
        {a.aceptadoEn ? ` · ${t.aceptado}: ${fechaSuper(a.aceptadoEn, idioma)}` : ''}
      </p>
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}
    </TarjetaCaso>
  );
}

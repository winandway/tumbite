import { useCallback, useEffect, useState } from 'react';
import {
  type ConfigCamiones,
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  conHora,
  formatearMonto,
  type MomentoPago,
  partesDePago,
  textoCuandoPaga,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { AvisoBorrador } from './AvisoBorrador';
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
    noSeVen: {
      cuenta: (n: number) => `${n} no se ${n === 1 ? 've' : 'ven'}: cuenta apagada`,
      identidad: (n: number) => `${n} no se ${n === 1 ? 've' : 'ven'}: falta aprobar la identidad`,
      escondido: (n: number) =>
        `${n} no se ${n === 1 ? 've' : 'ven'}: el conductor escondió su aviso`,
    },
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
      smsActivo:
        'Mensaje de texto cuando un cliente le avisa a un camión desconectado (publicar una carga nunca manda)',
      taparCelular: 'Tapar el celular escrito antes del acuerdo (apagado: solo se avisa)',
      avisarDestino: 'Avisar también a los camiones de la ciudad de destino',
      precioReferencia:
        'Precio de referencia por kilómetro (una guía que ven el cliente y el conductor; no bloquea ningún precio)',
    },
    topes: {
      diasAbierta: 'Días que una carga queda abierta',
      cargasPorClienteDia: 'Cargas por cliente al día',
      cargasAbiertasPorCliente: 'Cargas abiertas a la vez por cliente',
      cambiosDePrecio: 'Veces que un conductor cambia su precio en una carga',
      radioCercaKm: 'Kilómetros a la redonda para avisar a camiones cercanos',
      smsPorCamionDia: 'Mensajes de texto por camión al día',
      smsPorClienteDia: 'Mensajes de texto por cliente al día',
      smsPorCiudadDia: 'Mensajes de texto por ciudad al día',
      silencioDesde: 'Sin mensajes de texto desde las (hora)',
      silencioHasta: 'Sin mensajes de texto hasta las (hora)',
      calificacionDiasCiega: 'Días para publicar una calificación sin la del otro',
      refDesde: 'Referencia: desde cuántos centavos de dólar por kilómetro recibe el conductor',
      refHasta: 'Referencia: hasta cuántos centavos de dólar por kilómetro recibe el conductor',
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
    cerradoSolo: 'Se cerró solo',
    revisarCierre: (cliente: string, conductor: string, veces: number) =>
      `Nadie marcó la recogida en siete días. Pregúntale a ${cliente} si ${conductor} hizo el flete.${
        veces > 1 ? ` A ${conductor} ya se le cerraron solos ${veces} fletes.` : ''
      }`,
    precio: 'Precio del flete',
    cuandoPaga: 'Se paga',
    pagoCarga: (monto: string, confirmado: boolean) =>
      confirmado
        ? `Ya pagó ${monto} al cargar, confirmado por el conductor. Fue directo entre ellos: Divoox no tiene ese dinero.`
        : `El cliente dice que pagó ${monto} al cargar y el conductor no lo ha confirmado. Fue directo entre ellos: Divoox no tiene ese dinero.`,
    comision: 'Comisión de Divoox',
    comisionEstados: {
      cobrada: 'cobrada',
      enRevision: 'apartada: espera a que el equipo resuelva',
      anulada: 'anulada por el equipo: no se cobra',
      apartada: 'apartada: se cobra al entregar',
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
    enDisputa: 'En disputa',
    problema: 'Problema',
    motivoInterno: 'Motivo (queda en la auditoría)',
    comoSeResolvio: 'Cómo se resolvió (queda en la auditoría)',
    dejarlo: 'Volver',
    disputa: (cliente: string, conductor: string) =>
      `Poner en disputa el flete de ${cliente} con ${conductor}`,
    quitarDisputa: (cliente: string, conductor: string) =>
      `Quitar la disputa del flete de ${cliente} con ${conductor}`,
    resolver: (cliente: string, conductor: string) =>
      `Dar por resuelto el problema de ${cliente} con ${conductor}`,
    sinComision: (cliente: string, conductor: string) =>
      `No cobrar la comisión del flete de ${cliente} con ${conductor}`,
  },
  en: {
    titulo: 'Trucks by city',
    ayuda:
      'Truck classifieds: the customer posts a load once, trucks in that city reply with their price and the deal is closed in the chat. Turning a city on puts the “Trucks” tile on everyone’s home screen, in any country.',
    ciudad: 'City',
    estado: 'Status',
    camiones: 'Approved trucks',
    noSeVen: {
      cuenta: (n: number) => `${n} not shown: account turned off`,
      identidad: (n: number) => `${n} not shown: identity not approved yet`,
      escondido: (n: number) => `${n} not shown: the driver hid the listing`,
    },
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
      smsActivo:
        'Text message when a customer contacts one offline truck (posting a load never sends any)',
      taparCelular: 'Hide a phone number written before the deal (off: notice only)',
      avisarDestino: 'Also notify trucks based in the destination city',
      precioReferencia:
        'Reference price per kilometer (a guide the customer and the driver see; it never blocks a price)',
    },
    topes: {
      diasAbierta: 'Days a load stays open',
      cargasPorClienteDia: 'Loads per customer per day',
      cargasAbiertasPorCliente: 'Open loads per customer at the same time',
      cambiosDePrecio: 'Times a driver can change their price on a load',
      radioCercaKm: 'Kilometers around the pickup to notify nearby trucks',
      smsPorCamionDia: 'Text messages per truck per day',
      smsPorClienteDia: 'Text messages per customer per day',
      smsPorCiudadDia: 'Text messages per city per day',
      silencioDesde: 'No text messages from (hour)',
      silencioHasta: 'No text messages until (hour)',
      calificacionDiasCiega: 'Days to publish a rating without the other one',
      refDesde: 'Reference: lowest US cents per kilometer the driver receives',
      refHasta: 'Reference: highest US cents per kilometer the driver receives',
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
    cerradoSolo: 'Closed by itself',
    revisarCierre: (cliente: string, conductor: string, veces: number) =>
      `No one marked the pickup in seven days. Ask ${cliente} whether ${conductor} did the haul.${
        veces > 1 ? ` ${veces} of ${conductor}’s hauls have closed by themselves.` : ''
      }`,
    precio: 'Haul price',
    cuandoPaga: 'Paid',
    pagoCarga: (monto: string, confirmado: boolean) =>
      confirmado
        ? `${monto} was already paid at pickup, confirmed by the driver. It went directly between them: Divoox doesn’t have that money.`
        : `The customer says they paid ${monto} at pickup and the driver hasn’t confirmed it. It went directly between them: Divoox doesn’t have that money.`,
    comision: 'Divoox commission',
    comisionEstados: {
      cobrada: 'charged',
      enRevision: 'held until the team resolves it',
      anulada: 'waived by the team: not charged',
      apartada: 'held: charged on delivery',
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
    enDisputa: 'In dispute',
    problema: 'Problem',
    motivoInterno: 'Reason (kept in the audit log)',
    comoSeResolvio: 'How it was resolved (kept in the audit log)',
    dejarlo: 'Back',
    disputa: (cliente: string, conductor: string) =>
      `Mark ${cliente}’s haul with ${conductor} as in dispute`,
    quitarDisputa: (cliente: string, conductor: string) =>
      `Remove the dispute from ${cliente}’s haul with ${conductor}`,
    resolver: (cliente: string, conductor: string) =>
      `Mark ${cliente}’s problem with ${conductor} as resolved`,
    sinComision: (cliente: string, conductor: string) =>
      `Don’t charge the commission on ${cliente}’s haul with ${conductor}`,
  },
};

type Textos = (typeof T)['es'];
type MotivoNoSeVe = 'cuenta' | 'identidad' | 'escondido';
const MOTIVOS_NO_SE_VE: readonly MotivoNoSeVe[] = ['cuenta', 'identidad', 'escondido'];
type ZonaFila = {
  id: string;
  nombre: string;
  pais: string;
  estado: string;
  camiones: number;
  /** De los aprobados, cuántos no ve el cliente y por qué. */
  noSeVen?: Partial<Record<MotivoNoSeVe, number>>;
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
  hora?: string | null;
  cuandoPaga: MomentoPago;
  pagoCargaAvisadoEn: string | null;
  pagoCargaEn: string | null;
  comisionPrevista: number;
  comisionCobrada: number;
  comisionEstado: string | null;
  aceptadoEn: string | null;
  creadoEn: string;
  ciudad: string;
  cliente: string;
  conductor: string;
  /** Lo que contó una de las partes y el equipo no ha resuelto. */
  problema?: string | null;
  enDisputa?: boolean;
  /** El equipo resolvió no cobrar la comisión. */
  comisionAnulada?: boolean;
  /** Nadie marcó la recogida y se cerró solo; y cuántos lleva así ese conductor. */
  cerradoSolo?: boolean;
  cerradosSolos?: number;
};
type Accion = 'cancelar' | 'disputa' | 'resolver' | 'sinComision';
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
  'avisarDestino',
  'precioReferencia',
] as const;
const TOPES = [
  'diasAbierta',
  'cargasPorClienteDia',
  'cargasAbiertasPorCliente',
  'cambiosDePrecio',
  'radioCercaKm',
  'smsPorCamionDia',
  'smsPorClienteDia',
  'smsPorCiudadDia',
  'silencioDesde',
  'silencioHasta',
  'calificacionDiasCiega',
  'refDesde',
  'refHasta',
] as const;
const TOTALES = ['cargas7', 'respuestas7', 'acuerdos7', 'avisosCelular7', 'smsHoy'] as const;

const SIN_CAMBIOS: { cambios: Partial<ConfigCamiones> } = { cambios: {} };

const de = <V,>(o: Record<string, V>, clave: string): V | undefined =>
  new Map(Object.entries(o)).get(clave);

export function CamionesZonas({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Respuesta | null>(null);
  // C-BORRADOR-TODOS: lo que cambió sin guardar no se pierde al salir.
  const b = useBorrador<{ cambios: Partial<ConfigCamiones> }>({
    formulario: 'super-camiones-ajustes',
    inicial: SIN_CAMBIOS,
    almacen: almacenNavegador,
  });
  const borrador = b.valores.cambios;
  const cambiar = (cambio: Partial<ConfigCamiones>) =>
    b.setValores((v) => ({ cambios: { ...v.cambios, ...cambio } }));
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
      await b.limpiar();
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
                    <td>
                      {z.camiones}
                      {MOTIVOS_NO_SE_VE.map((m) => {
                        const n = de(z.noSeVen ?? {}, m) ?? 0;
                        return n > 0 ? (
                          <p key={m} className="pista">
                            {de(t.noSeVen, m)?.(n)}
                          </p>
                        ) : null;
                      })}
                    </td>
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
              <AvisoBorrador
                visible={b.recuperado}
                idioma={idioma}
                empezar={() => void b.empezarDeNuevo()}
              />
              {INTERRUPTORES.map((clave) => (
                <label key={clave} className="casilla">
                  <input
                    type="checkbox"
                    checked={Boolean(de(config, clave))}
                    onChange={(e) => {
                      setAviso('');
                      cambiar({ [clave]: e.target.checked });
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
                          cambiar({ [clave]: Math.round(n) });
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
  const [accion, setAccion] = useState<Accion | null>(null);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const comision = a.comisionAnulada ? 0 : a.comisionCobrada || a.comisionPrevista;
  const enRevision = Boolean(a.enDisputa || a.problema);
  const estadoComision =
    a.comisionEstado === 'cobrada'
      ? t.comisionEstados.cobrada
      : a.comisionAnulada
        ? t.comisionEstados.anulada
        : a.comisionEstado === 'apartada'
          ? enRevision
            ? t.comisionEstados.enRevision
            : t.comisionEstados.apartada
          : t.comisionEstados.sin;
  // Se puede cancelar mientras la carga no esté entregada (el servidor tampoco deja después).
  const vivo = a.estado === 'aceptado' && a.paso !== 'entregado' && a.paso !== 'pagado';

  const nombres: Record<Accion, string> = {
    cancelar: t.cancelar(a.cliente, a.conductor),
    disputa: (a.enDisputa ? t.quitarDisputa : t.disputa)(a.cliente, a.conductor),
    resolver: t.resolver(a.cliente, a.conductor),
    sinComision: t.sinComision(a.cliente, a.conductor),
  };
  // Con algo apartado y el flete en revisión, o entregado sin que el cobro terminara. Sin comisión (sus
  // días sin cobro) no hay nada que anular; una ya cobrada no se devuelve desde aquí.
  const entregado = a.paso === 'entregado' || a.paso === 'pagado';
  const porCobrar = a.comisionEstado === 'apartada' && (enRevision || entregado);
  const posibles: Accion[] = [
    ...(a.problema ? (['resolver'] as const) : []),
    // Entregado también se puede disputar; pagado y sin nada abierto, ya no queda qué revisar.
    ...(a.enDisputa || (a.estado === 'aceptado' && (vivo || a.problema))
      ? (['disputa'] as const)
      : []),
    ...(porCobrar ? (['sinComision'] as const) : []),
    ...(vivo ? (['cancelar'] as const) : []),
  ];

  async function mandar(cual: Accion) {
    if (ocupado) return;
    const texto = motivo.trim();
    if (texto.length < 3) return setError(t.faltaMotivo);
    setOcupado(true);
    setError('');
    try {
      const ruta = `/datos/admin/camiones/acuerdos/${a.id}`;
      if (cual === 'cancelar') await pedir('POST', `${ruta}/cancelar`, { motivo: texto });
      else if (cual === 'disputa')
        await pedir('POST', `${ruta}/disputa`, { enDisputa: !a.enDisputa, motivo: texto });
      else if (cual === 'sinComision')
        await pedir('POST', `${ruta}/sin-comision`, { motivo: texto });
      else await pedir('POST', `${ruta}/problema-resuelto`, { nota: texto });
      setAccion(null);
      setMotivo('');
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
      montoTono={a.comisionEstado === 'apartada' && enRevision ? 'neutro' : 'exito'}
      detalle={`${t.comision}: ${estadoComision}`}
      acciones={
        !posibles.length ? undefined : accion ? (
          <div className="camiones-cancelar">
            <label>
              <span>
                {accion === 'cancelar'
                  ? t.motivo
                  : accion === 'resolver'
                    ? t.comoSeResolvio
                    : t.motivoInterno}
              </span>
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
                className={accion === 'cancelar' ? 'boton peligro' : 'boton'}
                disabled={ocupado}
                onClick={() => void mandar(accion)}
              >
                {accion === 'cancelar' ? t.confirmar(a.cliente, a.conductor) : de(nombres, accion)}
              </button>
              <button
                type="button"
                className="boton terciario"
                onClick={() => {
                  setAccion(null);
                  setMotivo('');
                  setError('');
                }}
              >
                {accion === 'cancelar' ? t.volver : t.dejarlo}
              </button>
            </div>
          </div>
        ) : (
          <div className="fila-botones">
            {posibles.map((cual) => (
              <button
                key={cual}
                type="button"
                className="boton terciario"
                onClick={() => setAccion(cual)}
              >
                {de(nombres, cual)}
              </button>
            ))}
          </div>
        )
      }
    >
      <p>
        <Insignia tono={a.estado === 'cancelado' ? 'apagado' : 'hecho'}>
          {a.estado === 'cancelado'
            ? t.cancelado
            : ((de(t.pasos, a.paso ?? 'contratado') as string | undefined) ?? t.pasos.contratado)}
        </Insignia>
        {a.enDisputa ? <Insignia tono="pendiente">{t.enDisputa}</Insignia> : null}
        {a.cerradoSolo ? <Insignia tono="pendiente">{t.cerradoSolo}</Insignia> : null}
      </p>
      {a.cerradoSolo ? (
        <p data-testid={`camiones-cierre-${a.id}`}>
          {t.revisarCierre(a.cliente, a.conductor, a.cerradosSolos ?? 1)}
        </p>
      ) : null}
      {a.problema ? <p>{`${t.problema}: ${a.problema}`}</p> : null}
      <p>{a.queLleva}</p>
      <p>{`${a.recoger} → ${a.entregar}`}</p>
      <p>
        {`${t.precio}: ${formatearMonto(a.precio, a.moneda, idioma)} · ${t.dia}: ${conHora(a.dia, a.hora, idioma === 'en' ? 'en' : 'es')}`}
        {a.aceptadoEn ? ` · ${t.aceptado}: ${fechaSuper(a.aceptadoEn, idioma)}` : ''}
      </p>
      <p>{`${t.cuandoPaga}: ${textoCuandoPaga(a, idioma)}`}</p>
      {a.paso !== 'pagado' && (a.pagoCargaEn || a.pagoCargaAvisadoEn) ? (
        <p data-testid={`camiones-pago-carga-${a.id}`}>
          <strong>
            {t.pagoCarga(
              formatearMonto(partesDePago(a.cuandoPaga, a.precio).carga, a.moneda, idioma),
              Boolean(a.pagoCargaEn),
            )}
          </strong>
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}
    </TarjetaCaso>
  );
}

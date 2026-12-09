import { useCallback, useEffect, useState } from 'react';
import { type Idioma, ErrorApi, almacenNavegador, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { MapaFicha } from './FichaPiezas';
import { usePermisos } from './permisosPanel';
import {
  EncabezadoPagina,
  EsqueletoTabla,
  Metricas,
  Pastilla,
  Tabla,
  Tarjeta,
  TarjetaMetrica,
  type Tono,
} from './armazon/Piezas';

/**
 * C-OPERACION-CIUDAD (6 dic 2026, Richard vía Gerencia, apertura de Guayana) — todos los países.
 * «Operación de ciudad»: la flota de UNA ciudad ahora mismo, como el tablero de flota de los
 * grandes. Arriba los números grandes (conectados de verdad, carros y motos aparte, libres, en
 * viaje, sin señal, desconectados y los pedidos de hoy); un aviso de quién NO puede recibir avisos
 * y cómo se arregla; el mapa de los conectados; y la lista de cada conductor con Llamar y WhatsApp.
 * Solo lee: se refresca cada 30 segundos mientras la pestaña está a la vista. Llamar y WhatsApp
 * piden el número completo por la ruta de datos personales (esa vista queda registrada).
 */
export const REFRESCO_OPERACION_MS = 30_000;
/**
 * C-EQUIPO-SIN-N-MAS-1 en el mapa del Gerente (9 dic 2026): nunca menos de un minuto. El servidor guarda
 * la vista un minuto por equipo; pedirla más seguido solo cargaba la base (emergencia del 9 dic).
 */
export const REFRESCO_MAPA_GERENTE_MS = 60_000;
const CLAVE_CIUDAD = 'divoox.operacion-ciudad';
/** Sin la llave del mapa web (un sitio local) el mapa no se dibuja: se dice en palabras. */
const LLAVE_MAPA = (import.meta.env.VITE_GOOGLE_MAPS_WEB_KEY as string | undefined) ?? '';

type TipoPedidoMapa = 'atendido' | 'buscando' | 'sin_conductor' | 'cancelado';

/** C-OPERACION-MAPA-PEDIDOS: verde atendido, ámbar buscando, rojo oscuro sin conductor, gris cancelado. */
export const COLOR_PEDIDO: Record<TipoPedidoMapa, string> = {
  atendido: '#1B7A3A',
  buscando: '#D98A00',
  sin_conductor: '#C20A1A',
  cancelado: '#666B73',
};
const LEYENDA_PEDIDOS = Object.entries(COLOR_PEDIDO);

type Estado = 'en_viaje' | 'libre' | 'pausa' | 'sin_senal' | 'desconectado';
type Campana = 'entregado' | 'enviado' | 'fallo' | 'sin_recibo' | 'no_enviado' | null;

export type Conductor = {
  id: string;
  nombre: string;
  telefono: string;
  vehiculo: { tipo: string; detalle: string; placa: string } | null;
  puedeTrabajar: boolean;
  estado: Estado;
  haceMin: number | null;
  avisos: boolean;
  campana: Campana;
  campanaError: string;
  ubicacion: { lat: number; lng: number } | null;
};

export type DatosOperacion = {
  zona: { id: string; nombre: string; pais: string };
  generadoEn: string;
  conUbicacion: boolean;
  /** C-OPERACION-MAPA-PEDIDOS: dónde se pidió cada carrera de hoy (redondeado a ~100 m). */
  pedidosMapa?: { lat: number; lng: number; tipo: TipoPedidoMapa; cantidad: number }[];
  resumen: {
    conectados: number;
    carros: number;
    motos: number;
    libres: number;
    enViaje: number;
    enPausa: number;
    sinSenal: number;
    desconectados: number;
    registrados: number;
    puedenTrabajar: number;
    conAvisos: number;
    sinAvisos: number;
  };
  hoy: {
    pedidos: number;
    aceptados: number;
    completados: number;
    sinConductor: number;
    cancelados: number;
    buscando: number;
  };
  ultimaCampana: {
    nombre: string;
    en: string;
    entregados: number;
    fallidos: number;
    pendientes: number;
  } | null;
  conductores: Conductor[];
};

type ZonaLista = { id: string; nombre: string; pais: string; conductores: number };

const T = {
  es: {
    titulo: 'Operación de ciudad',
    detalle: 'La flota de una ciudad ahora mismo. Se actualiza sola cada 30 segundos.',
    actualizado: (h: string) => `Actualizado a las ${h}. Se actualiza sola cada 30 segundos.`,
    ciudad: 'Ciudad',
    cargando: 'Cargando la ciudad…',
    error: 'No pudimos traer los datos de la ciudad. Lo volvemos a intentar en 30 segundos.',
    sinCiudades: 'No hay ciudades activas en tu zona de trabajo.',
    flota: 'Conductores ahora',
    conectados: 'Conectados ahora',
    carrosMotos: (c: number, m: number) =>
      `${c} ${c === 1 ? 'carro' : 'carros'} · ${m} ${m === 1 ? 'moto' : 'motos'}`,
    libres: 'Libres',
    libresDetalle: (p: number) => (p ? `y ${p} en pausa` : 'Esperando un viaje'),
    enViaje: 'En viaje',
    enViajeDetalle: 'Llevando a alguien ahora',
    sinSenal: 'Sin señal',
    sinSenalDetalle: 'Marcados como conectados, sin ubicación hace más de 5 min',
    desconectados: 'Desconectados',
    desconectadosDetalle: (r: number, p: number) => `De ${r} registrados · ${p} pueden trabajar`,
    pedidosHoy: 'Pedidos de hoy',
    pedidos: 'Pedidos',
    pedidosDetalle: 'Desde la medianoche de la ciudad',
    aceptados: 'Aceptados',
    aceptadosDetalle: 'Un conductor los tomó',
    completados: 'Completados',
    completadosDetalle: 'Terminados',
    sinConductor: 'Sin conductor',
    sinConductorDetalle: (c: number, b: number) =>
      `${c} ${c === 1 ? 'cancelado' : 'cancelados'} · ${b} buscando ahora`,
    noAvisosTitulo: (n: number) =>
      n === 1 ? '1 conductor no puede recibir avisos' : `${n} conductores no pueden recibir avisos`,
    noAvisosTexto:
      'No les llegan las campañas ni los avisos de viajes. Cómo se arregla: que abra la app Divoox Driver en su celular y toque «Permitir» cuando pida las notificaciones. Si ya dijo que no, que entre a los ajustes del celular, busque Divoox Driver y encienda las notificaciones. Al abrir la app, aparece aquí con avisos activos.',
    verSoloSinAvisos: 'Ver solo a quién no le llegan',
    verTodos: 'Ver a todos',
    sinSenalTitulo: (n: number) =>
      n === 1
        ? '1 conductor figura conectado pero sin señal'
        : `${n} conductores figuran conectados pero sin señal`,
    sinSenalTexto:
      'Cerraron la app sin desconectarse o el celular la apagó. No reciben viajes. Cómo se arregla: que abra la app Divoox Driver y la deje abierta mientras trabaja.',
    campana: (nombre: string, e: number, f: number, p: number) =>
      `Última campaña a conductores: «${nombre}». Le llegó a ${e}${f ? `, falló en ${f}` : ''}${p ? `, ${p} esperando el recibo` : ''}.`,
    sinCampana: 'Esta ciudad todavía no tiene campañas a conductores.',
    mapa: 'Dónde están los conectados y dónde piden',
    sinMapa: 'Nadie conectado con señal y ningún pedido hoy.',
    sinPermisoMapa: 'Tu acceso no incluye ver la ubicación en vivo.',
    sinLlaveMapa: 'El mapa no está disponible en este sitio.',
    leyendaConductor: 'Conductor conectado',
    leyendaPedidos: {
      atendido: 'Pedido de hoy atendido',
      buscando: 'Pedido buscando conductor ahora',
      sin_conductor: 'Pedido de hoy sin conductor',
      cancelado: 'Pedido de hoy cancelado',
    } as Record<TipoPedidoMapa, string>,
    pedidosAqui: (n: number, tipo: string) =>
      n === 1 ? `1 pedido · ${tipo}` : `${n} pedidos · ${tipo}`,
    lista: 'Cada conductor',
    columnas: {
      nombre: 'Conductor',
      estado: 'Estado',
      avisos: 'Avisos',
      telefono: 'Contacto',
    },
    campanaCorta: 'Última campaña',
    vacio: 'Esta ciudad todavía no tiene conductores registrados.',
    estados: {
      en_viaje: 'En viaje',
      libre: 'Libre',
      pausa: 'En pausa',
      sin_senal: 'Sin señal',
      desconectado: 'Desconectado',
    } as Record<Estado, string>,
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
    faltaAprobar: 'Falta aprobar',
    avisosSi: 'Activos',
    avisosNo: 'No le llegan',
    campanas: {
      entregado: 'Le llegó',
      enviado: 'Esperando recibo',
      fallo: 'Falló',
      sin_recibo: 'Sin recibo',
      no_enviado: 'No le llegó',
    } as Record<Exclude<Campana, null>, string>,
    motivos: {
      DeviceNotRegistered: 'la app ya no está en ese celular',
      MessageRateExceeded: 'demasiados avisos seguidos',
      MessageTooBig: 'aviso demasiado largo',
      InvalidCredentials: 'falla de credenciales de avisos',
      MismatchSenderId: 'falla de credenciales de avisos',
    } as Record<string, string>,
    sinVehiculo: 'Sin vehículo',
    tipos: { carro: 'Carro', moto: 'Moto' } as Record<string, string>,
    llamar: 'Llamar',
    whatsapp: 'WhatsApp',
    llamarA: (n: string) => `Llamar a ${n}`,
    whatsappA: (n: string) => `Escribir por WhatsApp a ${n}`,
    sinPermisoTel: 'Tu acceso no incluye ver teléfonos completos.',
    sinTelefono: 'Sin teléfono',
    // C-MAPA-VIVO-GERENTE: el panel del Gerente de Zona.
    tituloGerente: 'Mapa en vivo',
    detalleGerente:
      'Tu equipo y los pedidos de tu ciudad ahora mismo. Se actualiza sola cada 30 segundos.',
    errorGerente: 'No pudimos traer el mapa. Lo volvemos a intentar en 30 segundos.',
    cargandoGerente: 'Cargando el mapa…',
    notaMapaGerente:
      'En el mapa salen los conductores libres de tu equipo que aceptaron en Divoox Driver que los veas. Los pedidos son solo puntos de la zona, sin datos del cliente.',
    vacioGerente: 'Tu equipo todavía no tiene conductores registrados.',
  },
  en: {
    titulo: 'City operations',
    detalle: 'One city’s fleet right now. It refreshes every 30 seconds.',
    actualizado: (h: string) => `Updated at ${h}. It refreshes every 30 seconds.`,
    ciudad: 'City',
    cargando: 'Loading the city…',
    error: 'We couldn’t load the city. We’ll try again in 30 seconds.',
    sinCiudades: 'There are no active cities in your work area.',
    flota: 'Drivers right now',
    conectados: 'Online now',
    carrosMotos: (c: number, m: number) =>
      `${c} ${c === 1 ? 'car' : 'cars'} · ${m} ${m === 1 ? 'motorcycle' : 'motorcycles'}`,
    libres: 'Available',
    libresDetalle: (p: number) => (p ? `and ${p} paused` : 'Waiting for a ride'),
    enViaje: 'On a ride',
    enViajeDetalle: 'Carrying someone now',
    sinSenal: 'No signal',
    sinSenalDetalle: 'Marked online, no location for over 5 min',
    desconectados: 'Offline',
    desconectadosDetalle: (r: number, p: number) => `Of ${r} registered · ${p} can drive`,
    pedidosHoy: 'Today’s requests',
    pedidos: 'Requests',
    pedidosDetalle: 'Since midnight in the city',
    aceptados: 'Accepted',
    aceptadosDetalle: 'A driver took them',
    completados: 'Completed',
    completadosDetalle: 'Finished',
    sinConductor: 'No driver',
    sinConductorDetalle: (c: number, b: number) => `${c} canceled · ${b} searching now`,
    noAvisosTitulo: (n: number) =>
      n === 1 ? '1 driver can’t get notifications' : `${n} drivers can’t get notifications`,
    noAvisosTexto:
      'Campaigns and ride alerts don’t reach them. How to fix it: they open the Divoox Driver app on their phone and tap “Allow” when it asks for notifications. If they said no before, they go to the phone’s settings, find Divoox Driver and turn notifications on. Once they open the app, they show up here with notifications on.',
    verSoloSinAvisos: 'Show only who isn’t reached',
    verTodos: 'Show everyone',
    sinSenalTitulo: (n: number) =>
      n === 1 ? '1 driver shows online with no signal' : `${n} drivers show online with no signal`,
    sinSenalTexto:
      'They closed the app without going offline, or the phone shut it down. They don’t get rides. How to fix it: they open the Divoox Driver app and keep it open while they work.',
    campana: (nombre: string, e: number, f: number, p: number) =>
      `Latest driver campaign: “${nombre}.” Reached ${e}${f ? `, failed for ${f}` : ''}${p ? `, ${p} awaiting receipt` : ''}.`,
    sinCampana: 'This city has no driver campaigns yet.',
    mapa: 'Where drivers are and where people request',
    sinMapa: 'Nobody online with a signal and no requests today.',
    sinPermisoMapa: 'Your access doesn’t include live location.',
    sinLlaveMapa: 'The map isn’t available on this site.',
    leyendaConductor: 'Online driver',
    leyendaPedidos: {
      atendido: 'Today’s request, served',
      buscando: 'Request looking for a driver now',
      sin_conductor: 'Today’s request, no driver',
      cancelado: 'Today’s request, canceled',
    } as Record<TipoPedidoMapa, string>,
    pedidosAqui: (n: number, tipo: string) =>
      n === 1 ? `1 request · ${tipo}` : `${n} requests · ${tipo}`,
    lista: 'Every driver',
    columnas: {
      nombre: 'Driver',
      estado: 'Status',
      avisos: 'Notifications',
      telefono: 'Contact',
    },
    campanaCorta: 'Latest campaign',
    vacio: 'This city has no registered drivers yet.',
    estados: {
      en_viaje: 'On a ride',
      libre: 'Available',
      pausa: 'Paused',
      sin_senal: 'No signal',
      desconectado: 'Offline',
    } as Record<Estado, string>,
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
    faltaAprobar: 'Not approved yet',
    avisosSi: 'On',
    avisosNo: 'Not reached',
    campanas: {
      entregado: 'Delivered',
      enviado: 'Awaiting receipt',
      fallo: 'Failed',
      sin_recibo: 'No receipt',
      no_enviado: 'Not reached',
    } as Record<Exclude<Campana, null>, string>,
    motivos: {
      DeviceNotRegistered: 'the app is no longer on that phone',
      MessageRateExceeded: 'too many notifications in a row',
      MessageTooBig: 'notification too long',
      InvalidCredentials: 'notification credentials problem',
      MismatchSenderId: 'notification credentials problem',
    } as Record<string, string>,
    sinVehiculo: 'No vehicle',
    tipos: { carro: 'Car', moto: 'Motorcycle' } as Record<string, string>,
    llamar: 'Call',
    whatsapp: 'WhatsApp',
    llamarA: (n: string) => `Call ${n}`,
    whatsappA: (n: string) => `Message ${n} on WhatsApp`,
    sinPermisoTel: 'Your access doesn’t include full phone numbers.',
    sinTelefono: 'No phone',
    tituloGerente: 'Live map',
    detalleGerente: 'Your team and your city’s requests right now. It refreshes every 30 seconds.',
    errorGerente: 'We couldn’t load the map. We’ll try again in 30 seconds.',
    cargandoGerente: 'Loading the map…',
    notaMapaGerente:
      'The map shows the available drivers on your team who agreed in Divoox Driver to let you see them. Requests are only area dots, with no customer details.',
    vacioGerente: 'Your team has no registered drivers yet.',
  },
};

const TONO_ESTADO: Record<Estado, Tono> = {
  en_viaje: 'logistica',
  libre: 'exito',
  pausa: 'espera',
  sin_senal: 'problema',
  desconectado: 'suave',
};
/** Lee una ruta ahora y cada `cada` milisegundos mientras la pestaña está a la vista. Solo lee. */
export function useLectura<D>(ruta: string | null, cada = REFRESCO_OPERACION_MS) {
  const [x, setX] = useState<D | null>(null);
  const [fallo, setFallo] = useState(false);
  const [en, setEn] = useState<Date | null>(null);
  const leer = useCallback(() => {
    if (!ruta) return;
    pedir<D>('GET', ruta)
      .then((r) => {
        setX(r);
        setFallo(false);
        setEn(new Date());
      })
      .catch(() => setFallo(true));
  }, [ruta]);
  useEffect(() => {
    leer();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') leer();
    }, cada);
    const alVolver = () => {
      if (document.visibilityState === 'visible') leer();
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [leer, cada]);
  return { x, fallo, en };
}

export function OperacionCiudad({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [zonas, setZonas] = useState<ZonaLista[] | null>(null);
  const [errorZonas, setErrorZonas] = useState(false);
  const [zona, setZona] = useState<string>(() => {
    const guardada = almacenNavegador.leer(CLAVE_CIUDAD);
    return typeof guardada === 'string' ? guardada : '';
  });
  useEffect(() => {
    pedir<{ zonas: ZonaLista[] }>('GET', '/datos/admin/operacion-ciudad')
      .then((r) => {
        setZonas(r.zonas);
        setZona((z) => (r.zonas.some((x) => x.id === z) ? z : (r.zonas[0]?.id ?? '')));
      })
      .catch(() => setErrorZonas(true));
  }, []);
  const ruta = zona ? `/datos/admin/operacion-ciudad?zona=${encodeURIComponent(zona)}` : null;
  const { x, fallo, en } = useLectura<DatosOperacion>(ruta);
  const hora = en?.toLocaleTimeString(idioma === 'en' ? 'en-US' : 'es', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return (
    <section className="super operacion-ciudad" data-testid="operacion-ciudad">
      <EncabezadoPagina titulo={t.titulo} detalle={hora ? t.actualizado(hora) : t.detalle}>
        <AyudaAqui guia="city-operations" idioma={idioma} />
      </EncabezadoPagina>
      {errorZonas || fallo ? (
        <p className="error-general" role="alert">
          {t.error}
        </p>
      ) : null}
      {zonas && zonas.length === 0 ? <p className="suave">{t.sinCiudades}</p> : null}
      {zonas && zonas.length > 0 ? (
        <div className="fila-campos">
          <label className="campo">
            <span>{t.ciudad}</span>
            <select
              value={zona}
              onChange={(e) => {
                setZona(e.target.value);
                almacenNavegador.guardar(CLAVE_CIUDAD, e.target.value);
              }}
            >
              {zonas.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.nombre}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
      {/* Al cambiar de ciudad, lo de la anterior no se muestra mientras llega la nueva. */}
      {x && x.zona.id === zona ? (
        <Tablero d={x} idioma={idioma} />
      ) : zona ? (
        <EsqueletoTabla filas={5} etiqueta={t.cargando} />
      ) : null}
    </section>
  );
}

/**
 * C-OPERACION-MAPA-PEDIDOS: las marcas del mapa de la ciudad. Cada conductor con señal es el isotipo
 * (apagado si se quedó sin señal); cada sitio donde se pidió hoy es un punto del color de cómo
 * terminó. La leyenda solo nombra lo que de verdad aparece en el mapa.
 */
export function marcasDelMapa(
  conectados: Conductor[],
  pedidos: NonNullable<DatosOperacion['pedidosMapa']>,
  idioma: Idioma,
) {
  const t = enIdioma(T, idioma);
  const puntos = conectados
    .map((c) => ({
      id: c.id,
      lat: c.ubicacion?.lat ?? 0,
      lng: c.ubicacion?.lng ?? 0,
      color: '#F20D20',
      isotipo: true,
      apagado: c.estado === 'sin_senal',
      etiqueta: `${c.nombre} · ${t.estados[c.estado]}${c.vehiculo ? ` · ${t.tipos[c.vehiculo.tipo] ?? c.vehiculo.tipo}` : ''}`,
    }))
    .concat(
      pedidos.map((p, k) => ({
        id: `pedido-${k}`,
        lat: p.lat,
        lng: p.lng,
        color: COLOR_PEDIDO[p.tipo],
        isotipo: false,
        apagado: false,
        etiqueta: t.pedidosAqui(p.cantidad, t.leyendaPedidos[p.tipo]),
      })),
    );
  const leyenda = [
    ...(conectados.length ? [{ texto: t.leyendaConductor, isotipo: true }] : []),
    ...LEYENDA_PEDIDOS.filter(([tipo]) => pedidos.some((p) => p.tipo === tipo)).map(
      ([tipo, color]) => ({
        texto: t.leyendaPedidos[tipo as keyof typeof t.leyendaPedidos],
        color,
      }),
    ),
  ];
  return { puntos, leyenda };
}

export function Tablero({
  d,
  idioma,
  paraGerente = false,
}: {
  d: DatosOperacion;
  idioma: Idioma;
  /**
   * C-MAPA-VIVO-GERENTE: el panel del Gerente de Zona. Sus conductores traen el celular completo (es su
   * equipo): Llamar y WhatsApp abren directo. En el celular, el mapa va arriba y la lista en tarjetas.
   */
  paraGerente?: boolean;
}) {
  const t = enIdioma(T, idioma);
  const [soloSinAvisos, setSoloSinAvisos] = useState(false);
  const r = d.resumen;
  const h = d.hoy;
  const conectadosConMapa = d.conductores.filter((c) => c.ubicacion);
  const pedidosMapa = d.pedidosMapa ?? [];
  const marcas = marcasDelMapa(conectadosConMapa, pedidosMapa, idioma);
  const lista = soloSinAvisos ? d.conductores.filter((c) => !c.avisos) : d.conductores;
  const cuerpo = (
    <>
      <h2 className="operacion-subtitulo">{t.flota}</h2>
      <Metricas>
        <TarjetaMetrica
          etiqueta={t.conectados}
          valor={r.conectados}
          icono="drivers"
          tono={r.conectados ? 'exito' : 'problema'}
          detalle={t.carrosMotos(r.carros, r.motos)}
        />
        <TarjetaMetrica
          etiqueta={t.libres}
          valor={r.libres}
          icono="live"
          tono="exito"
          detalle={t.libresDetalle(r.enPausa)}
        />
        <TarjetaMetrica
          etiqueta={t.enViaje}
          valor={r.enViaje}
          icono="rides"
          tono="logistica"
          detalle={t.enViajeDetalle}
        />
        <TarjetaMetrica
          etiqueta={t.sinSenal}
          valor={r.sinSenal}
          icono="signup-reminders"
          tono={r.sinSenal ? 'problema' : 'neutro'}
          detalle={t.sinSenalDetalle}
        />
        <TarjetaMetrica
          etiqueta={t.desconectados}
          valor={r.desconectados}
          icono="team"
          tono="suave"
          detalle={t.desconectadosDetalle(r.registrados, r.puedenTrabajar)}
        />
      </Metricas>
      <h2 className="operacion-subtitulo">{t.pedidosHoy}</h2>
      <Metricas>
        <TarjetaMetrica
          etiqueta={t.pedidos}
          valor={h.pedidos}
          icono="orders"
          detalle={t.pedidosDetalle}
        />
        <TarjetaMetrica
          etiqueta={t.aceptados}
          valor={h.aceptados}
          icono="verifications"
          tono="logistica"
          detalle={t.aceptadosDetalle}
        />
        <TarjetaMetrica
          etiqueta={t.completados}
          valor={h.completados}
          icono="approvals"
          tono="exito"
          detalle={t.completadosDetalle}
        />
        <TarjetaMetrica
          etiqueta={t.sinConductor}
          valor={h.sinConductor}
          icono="tickets"
          tono={h.sinConductor ? 'problema' : 'neutro'}
          detalle={t.sinConductorDetalle(h.cancelados, h.buscando)}
        />
      </Metricas>

      {r.sinAvisos > 0 ? (
        <div className="aviso-alarma aviso-no-elegibles" role="status" data-testid="sin-avisos">
          <strong>{t.noAvisosTitulo(r.sinAvisos)}</strong>
          <p>{t.noAvisosTexto}</p>
          <button
            type="button"
            className="boton secundario chico"
            onClick={() => setSoloSinAvisos((s) => !s)}
            aria-pressed={soloSinAvisos}
          >
            {soloSinAvisos ? t.verTodos : t.verSoloSinAvisos}
          </button>
        </div>
      ) : null}
      {r.sinSenal > 0 ? (
        <div className="aviso-alarma aviso-no-elegibles" role="status" data-testid="sin-senal">
          <strong>{t.sinSenalTitulo(r.sinSenal)}</strong>
          <p>{t.sinSenalTexto}</p>
        </div>
      ) : null}
      <p className="pista" data-testid="ultima-campana">
        {d.ultimaCampana
          ? t.campana(
              d.ultimaCampana.nombre,
              d.ultimaCampana.entregados,
              d.ultimaCampana.fallidos,
              d.ultimaCampana.pendientes,
            )
          : t.sinCampana}
      </p>

      <Tarjeta titulo={t.mapa} className="operacion-mapa">
        {paraGerente ? <p className="pista">{t.notaMapaGerente}</p> : null}
        {!d.conUbicacion ? (
          <p className="suave">{t.sinPermisoMapa}</p>
        ) : conectadosConMapa.length === 0 && pedidosMapa.length === 0 ? (
          <p className="suave">{t.sinMapa}</p>
        ) : !LLAVE_MAPA ? (
          <p className="suave">{t.sinLlaveMapa}</p>
        ) : (
          <MapaFicha
            idioma={idioma}
            etiqueta={t.mapa}
            enVivo
            zoom={12}
            puntos={marcas.puntos}
            leyenda={marcas.leyenda}
          />
        )}
      </Tarjeta>

      <h2 className="operacion-subtitulo">{t.lista}</h2>
      <Tabla
        vacio={paraGerente ? t.vacioGerente : t.vacio}
        tarjetasEnCelular={paraGerente}
        columnas={[
          { clave: 'nombre', titulo: t.columnas.nombre },
          { clave: 'estado', titulo: t.columnas.estado },
          { clave: 'avisos', titulo: t.columnas.avisos },
          { clave: 'telefono', titulo: t.columnas.telefono },
        ]}
        filas={lista.map((c) => ({
          id: c.id,
          // Nombre, vehículo y si puede trabajar en una sola celda: la tabla cabe en una laptop.
          nombre: (
            <span className="operacion-celda">
              <strong>{c.nombre}</strong>
              <small className="suave">
                {c.vehiculo
                  ? `${t.tipos[c.vehiculo.tipo] ?? c.vehiculo.tipo}${c.vehiculo.detalle ? ` · ${c.vehiculo.detalle}` : ''}`
                  : t.sinVehiculo}
              </small>
              {c.puedeTrabajar ? null : (
                <span>
                  <Pastilla tono="suave">{t.faltaAprobar}</Pastilla>
                </span>
              )}
            </span>
          ),
          estado: (
            <span className="operacion-celda">
              <span>
                <Pastilla tono={TONO_ESTADO[c.estado]}>{t.estados[c.estado]}</Pastilla>
              </span>
              <small className="suave">{t.hace(c.haceMin)}</small>
            </span>
          ),
          avisos: (
            <span className="operacion-celda">
              <span>
                {c.avisos ? (
                  <Pastilla tono="exito">{t.avisosSi}</Pastilla>
                ) : (
                  <Pastilla tono="problema">{t.avisosNo}</Pastilla>
                )}
              </span>
              {c.campana ? (
                <small className="suave">
                  {t.campanaCorta}: {t.campanas[c.campana]}
                  {c.campanaError ? ` · ${t.motivos[c.campanaError] ?? c.campanaError}` : ''}
                </small>
              ) : null}
            </span>
          ),
          telefono: paraGerente ? (
            <ContactoDirecto c={c} idioma={idioma} />
          ) : (
            <Contacto c={c} idioma={idioma} />
          ),
        }))}
      />
    </>
  );
  // El equipo interno ve la pantalla de siempre; el Gerente, dentro de su caja (mapa arriba en el celular).
  return paraGerente ? <div className="operacion-gerente">{cuerpo}</div> : cuerpo;
}

/**
 * C-MAPA-VIVO-GERENTE: el Gerente ya tiene el celular de su gente (el mismo de «Mi equipo»): Llamar y
 * WhatsApp son enlaces directos, sin pedir nada más al servidor.
 */
function ContactoDirecto({ c, idioma }: { c: Conductor; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const digitos = c.telefono.replace(/\D/g, '');
  if (!digitos) return <span className="suave">{t.sinTelefono}</span>;
  return (
    <span className="operacion-celda">
      <span>{c.telefono}</span>
      <span className="operacion-contacto">
        <a
          className="boton secundario chico"
          href={`tel:+${digitos}`}
          aria-label={t.llamarA(c.nombre)}
        >
          {t.llamar}
        </a>
        <a
          className="boton secundario chico"
          href={`https://wa.me/${digitos}`}
          target="_blank"
          rel="noreferrer"
          aria-label={t.whatsappA(c.nombre)}
        >
          {t.whatsapp}
        </a>
      </span>
    </span>
  );
}

/** C-MAPA-VIVO-GERENTE: la pantalla en el panel del Gerente de Zona (su ciudad la decide el servidor). */
export function MapaEnVivoGerente({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { x, fallo, en } = useLectura<DatosOperacion>(
    '/datos/agent/live-map',
    REFRESCO_MAPA_GERENTE_MS,
  );
  const hora = en?.toLocaleTimeString(idioma === 'en' ? 'en-US' : 'es', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return (
    <section className="super operacion-ciudad" data-testid="gerente-mapa-vivo">
      <EncabezadoPagina
        titulo={x ? `${t.tituloGerente} · ${x.zona.nombre}` : t.tituloGerente}
        detalle={hora ? t.actualizado(hora) : t.detalleGerente}
      />
      {fallo ? (
        <p className="error-general" role="alert">
          {t.errorGerente}
        </p>
      ) : null}
      {x ? (
        <Tablero d={x} idioma={idioma} paraGerente />
      ) : fallo ? null : (
        <EsqueletoTabla filas={5} etiqueta={t.cargandoGerente} />
      )}
    </section>
  );
}

/** Teléfono enmascarado con Llamar y WhatsApp: el número completo se pide al tocar (queda registrado). */
function Contacto({ c, idioma }: { c: Conductor; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const [error, setError] = useState('');
  if (!c.telefono) return <span className="suave">{t.sinTelefono}</span>;
  const permitido = puedeVer('clientes.datos_personales');
  async function abrir(como: 'llamar' | 'whatsapp') {
    setError('');
    // La ventana se abre en el mismo toque (si no, el navegador la bloquea) y luego se le da la
    // dirección.
    const ventana = como === 'whatsapp' ? window.open('', '_blank') : null;
    try {
      const r = await pedir<{ valor: string }>(
        'GET',
        `/datos/admin/datos-personales/repartidor/${encodeURIComponent(c.id)}/telefono`,
      );
      const digitos = r.valor.replace(/\D/g, '');
      if (como === 'llamar') window.location.href = `tel:+${digitos}`;
      else if (ventana) ventana.location.href = `https://wa.me/${digitos}`;
    } catch (x) {
      ventana?.close();
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  return (
    <span className="operacion-celda">
      <span className="eq-dato-mascara">{c.telefono}</span>
      {permitido ? (
        <span className="operacion-contacto">
          <button
            type="button"
            className="boton secundario chico"
            aria-label={t.llamarA(c.nombre)}
            onClick={() => void abrir('llamar')}
          >
            {t.llamar}
          </button>
          <button
            type="button"
            className="boton secundario chico"
            aria-label={t.whatsappA(c.nombre)}
            onClick={() => void abrir('whatsapp')}
          >
            {t.whatsapp}
          </button>
        </span>
      ) : (
        <small className="suave">{t.sinPermisoTel}</small>
      )}
      {error ? (
        <span className="error-campo" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}

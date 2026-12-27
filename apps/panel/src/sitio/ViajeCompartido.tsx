import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  PAISES,
  PANICO_ESCALA_MS,
  TEXTOS_PREGUNTA_PANICO,
  decodificarRuta,
  enIdioma,
  estiloWebMarcaAgua,
  numeroEmergencia,
} from '@tumbite/compartido';
import { elegirMapaWeb } from '@tumbite/compartido/src/mapaWebGoogle';
import { MapaEnMarco } from './MapaEnMarco';
import {
  carroEnElMapa,
  debePedirLinea,
  lineaDelPasajero,
} from '@tumbite/compartido/src/rutaPasajero';
import { api } from '../panel/api';
import { Enlace } from '../Enlace';

/**
 * C-MARCA-DE-AGUA (17 dic 2026): esta página se captura y se pasa por WhatsApp. El isotipo tenue,
 * repetido, va encima de toda la pantalla visible (fijo), sin recibir clics ni leerse en voz alta.
 */
const MARCA_DE_AGUA: CSSProperties = { ...estiloWebMarcaAgua(), position: 'fixed' };
const MarcaDeAguaWeb = () => (
  <div aria-hidden="true" data-testid="compartido-marca-de-agua" style={MARCA_DE_AGUA} />
);

const T = {
  es: {
    titulo: 'Viaje en Moto en vivo',
    tituloCarro: 'Viaje en Carro en vivo',
    // C-ENVIO-TEXTOS (14 nov 2026): quien recibe un paquete ve su envío, no «un viaje».
    tituloEnvio: 'Tu paquete en vivo',
    privadoEnvio:
      'Te enviaron un paquete. Solo lo ve quien tiene el enlace, y se apaga al entregarlo.',
    terminadoEnvio: 'Este envío ya terminó. El enlace dejó de mostrar el recorrido.',
    estadosEnvio: {
      buscando: 'Buscando conductor',
      pago_pendiente: 'Buscando conductor',
      asignado: 'El conductor va a recoger el paquete',
      conductor_llego: 'El conductor está recogiendo el paquete',
      en_curso: 'Tu paquete va en camino',
    } as Record<string, string>,
    carro: 'Carro',
    cargando: 'Cargando el viaje…',
    noExiste: 'Este enlace no existe o está incompleto.',
    terminado: 'Este viaje ya terminó. El enlace dejó de mostrar el recorrido.',
    privado:
      'Te compartieron este viaje. Solo lo ve quien tiene el enlace, y se apaga al terminar.',
    estados: {
      buscando: 'Buscando conductor',
      pago_pendiente: 'Buscando conductor',
      asignado: 'El conductor va a recoger',
      conductor_llego: 'El conductor llegó a la recogida',
      en_curso: 'En camino al destino',
    } as Record<string, string>,
    conductor: 'Conductor',
    moto: 'Moto',
    placa: 'Placa',
    desde: 'Desde',
    // C-VIAJE-PARADAS (14 nov 2026).
    parada: 'Parada',
    paradaHecha: 'hecha',
    hacia: 'Hacia',
    mapa: 'Ver la ubicación del conductor en el mapa',
    mapaVivo: 'Mapa del viaje en vivo',
    destinoEnMapa: 'Destino',
    recogidaEnMapa: 'Recogida',
    actualizado: 'Se actualiza solo cada pocos segundos.',
    volver: '← Volver al inicio',
    // C-VIAJE-TERCERO (6 dic 2026): el enlace que le llega a la persona sin app.
    tuViaje: (n: string) => `Tu viaje, ${n}`,
    pedidoPor: (p: string) => (p ? `Viaje pedido por ${p}` : 'Viaje pedido para ti'),
    pagado: 'Pagado',
    pagaQuienPide: (p: string) => (p ? `Paga ${p} en el punto` : 'Paga quien lo pidió'),
    tuCodigo: 'Tu código para subir',
    codigoAyuda: 'Díselo al conductor al subir. Sin el código, el viaje no empieza.',
    fotoConductor: 'Foto del conductor',
    seguridad: 'Seguridad',
    seguridadAyuda: 'Llama al número de emergencias. Después avisamos a nuestro equipo.',
    seguridadListo: 'Avisamos al equipo de Divoox. Te estamos comunicando con emergencias.',
    seguridadFallo:
      'No pudimos avisar a nuestro equipo. Si estás en peligro, llama al número de emergencias.',
  },
  en: {
    titulo: 'Live Moto ride',
    tituloCarro: 'Live car ride',
    tituloEnvio: 'Your package, live',
    privadoEnvio:
      'Someone sent you a package. Only people with the link can see it, and it turns off once it’s delivered.',
    terminadoEnvio: 'This delivery has ended. The link no longer shows the trip.',
    estadosEnvio: {
      buscando: 'Looking for a driver',
      pago_pendiente: 'Looking for a driver',
      asignado: 'The driver is heading to pick up the package',
      conductor_llego: 'The driver is picking up the package',
      en_curso: 'Your package is on its way',
    } as Record<string, string>,
    carro: 'Car',
    cargando: 'Loading the ride…',
    noExiste: 'This link doesn’t exist or is incomplete.',
    terminado: 'This ride has ended. The link no longer shows the trip.',
    privado:
      'This ride was shared with you. Only people with the link can see it, and it turns off when the ride ends.',
    estados: {
      buscando: 'Looking for a driver',
      pago_pendiente: 'Looking for a driver',
      asignado: 'The driver is heading to pickup',
      conductor_llego: 'The driver arrived at pickup',
      en_curso: 'On the way to the destination',
    } as Record<string, string>,
    conductor: 'Driver',
    moto: 'Motorcycle',
    placa: 'Plate',
    desde: 'From',
    parada: 'Stop',
    paradaHecha: 'done',
    hacia: 'To',
    mapa: 'See the driver’s location on the map',
    mapaVivo: 'Live map of the ride',
    destinoEnMapa: 'Destination',
    recogidaEnMapa: 'Pickup',
    actualizado: 'Updates on its own every few seconds.',
    volver: '← Back to home',
    tuViaje: (n: string) => `Your ride, ${n}`,
    pedidoPor: (p: string) => (p ? `Ride requested by ${p}` : 'Ride requested for you'),
    pagado: 'Paid',
    pagaQuienPide: (p: string) => (p ? `${p} pays at pickup` : 'The requester pays'),
    tuCodigo: 'Your code to get in',
    codigoAyuda: 'Tell it to the driver when you get in. Without the code, the ride doesn’t start.',
    fotoConductor: 'Driver’s photo',
    seguridad: 'Safety',
    seguridadAyuda: 'Calls emergency services. Then we alert our team.',
    seguridadListo: 'We alerted the Divoox team. Connecting you with emergency services.',
    seguridadFallo: 'We couldn’t alert our team. If you’re in danger, call your emergency number.',
  },
};

type Compartido = {
  estado: string;
  /** C-WEB-EMERGENCIA-PRIMERO: el país del viaje, para marcar su número de emergencias sin esperar. */
  pais?: string | null;
  servicio?: string;
  terminado: boolean;
  origen?: string;
  destino?: string;
  conductor?: string | null;
  vehiculo?: {
    marca: string | null;
    modelo: string | null;
    color: string | null;
    placa: string | null;
  } | null;
  ubicacion?: { lat: number; lng: number } | null;
  /** C-MAPA-EN-EL-ENLACE: los puntos del viaje y la marca de la línea por las calles. */
  destinoPunto?: { lat: number; lng: number } | null;
  origenPunto?: { lat: number; lng: number } | null;
  rutaMarca?: number | null;
  paradas?: { direccion: string; hecha: boolean }[];
  /** C-VIAJE-TERCERO: solo en el enlace de la persona para quien se pidió el viaje. */
  paraTi?: {
    nombre: string;
    pidio: string;
    pin: string | null;
    pagado: boolean;
    conductorFoto: boolean;
  } | null;
};

type LineaGuardada = {
  etapa: 'recogida' | 'destino' | null;
  puntos: { lat: number; lng: number }[];
};

/**
 * C-MAPA-EN-EL-ENLACE (26 dic 2026, Richard) — todos los países. El mapa en vivo del enlace
 * compartido: el conductor encajado sobre la ruta real por las calles (la misma que ve el pasajero
 * en la app; nunca una raya recta), la recogida mientras viene y el destino. Solo con el mapa de
 * Google; sin llave queda el enlace de siempre a la ubicación.
 * C-MAPA-EN-MARCO: esta página se abre con un código secreto, así que NO carga Google: el mapa va en
 * el marco de dirección fija. El carro se desliza y la cámara no se mueve sola (quien mira no pierde
 * su acercamiento).
 */
function MapaDelEnlace({
  codigo,
  viaje,
  idioma,
  textos,
}: {
  codigo: string;
  viaje: Compartido;
  idioma: Idioma;
  textos: { mapaVivo: string; destinoEnMapa: string; recogidaEnMapa: string };
}) {
  const llave = (import.meta.env.VITE_GOOGLE_MAPS_WEB_KEY as string | undefined) ?? '';
  const [linea, setLinea] = useState<LineaGuardada | null>(null);
  const pedida = useRef<number | null>(null);
  const marca = viaje.rutaMarca ?? null;
  // La línea se pide solo cuando su marca cambia, no cada cinco segundos.
  useEffect(() => {
    if (marca == null) {
      pedida.current = null;
      return;
    }
    if (!debePedirLinea(marca, pedida.current)) return;
    pedida.current = marca;
    let vivo = true;
    api
      .pedir<{ etapa: LineaGuardada['etapa']; puntos: string | null }>(
        'GET',
        `/datos/publico/viaje/${codigo}/ruta-mapa`,
      )
      .then((r) => {
        if (!vivo) return;
        const puntos = decodificarRuta(r.puntos);
        setLinea(puntos.length > 1 ? { etapa: r.etapa, puntos } : null);
      })
      .catch((x: unknown) => console.warn('enlace: no se pudo traer la línea del mapa', x));
    return () => {
      vivo = false;
    };
  }, [codigo, marca]);

  const carro = viaje.ubicacion ?? null;
  if (!carro || elegirMapaWeb({ llave }) !== 'google') return null;
  const etapa =
    viaje.estado === 'asignado' ? 'recogida' : viaje.estado === 'en_curso' ? 'destino' : null;
  const vigente = marca != null && etapa != null && linea?.etapa === etapa ? linea.puntos : null;
  const dibujada = lineaDelPasajero({ mapaDeGoogle: true, linea: vigente, carro, sinSenal: false });
  // El carro va encajado en el comienzo de lo que FALTA por recorrer (no en el de la línea guardada).
  const enCalle = carroEnElMapa(carro, dibujada) ?? carro;
  const meta = viaje.estado === 'en_curso' ? viaje.destinoPunto : viaje.origenPunto;
  return (
    <div data-testid="compartido-mapa" style={{ margin: '12px 0' }}>
      <MapaEnMarco
        idioma={idioma === 'en' ? 'en' : 'es'}
        centro={enCalle}
        alto={320}
        etiqueta={textos.mapaVivo}
        abierto
        deslizar
        puntos={[
          ...(meta
            ? [
                {
                  // Un nombre por tramo: al subir el pasajero el punto cambia de recogida a destino
                  // y el mapa vuelve a encuadrar una vez (con el mismo nombre, la cámara se quedaba
                  // en la recogida y el destino quedaba fuera de la vista).
                  id: viaje.estado === 'en_curso' ? 'destino' : 'recogida',
                  lat: meta.lat,
                  lng: meta.lng,
                  color: '#F20D20',
                  radio: 9,
                  etiqueta:
                    viaje.estado === 'en_curso' ? textos.destinoEnMapa : textos.recogidaEnMapa,
                },
              ]
            : []),
          { id: 'conductor', lat: enCalle.lat, lng: enCalle.lng, color: '#101010', isotipo: true },
        ]}
        lineas={
          dibujada ? [{ id: 'ruta-real', puntos: [...dibujada], color: '#101010', viva: true }] : []
        }
      />
    </div>
  );
}

/**
 * Divoox Moto · M6: lo que ve quien recibe el enlace de «Compartir mi viaje» (como «Share My Ride»
 * de Grab). Sin cuenta, sin indexar, y se apaga solo cuando el viaje termina.
 */
export function ViajeCompartido({ codigo, idioma }: { codigo: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [viaje, setViaje] = useState<Compartido | null>(null);
  const [falla, setFalla] = useState('');
  // Lo que contestó el servidor al aviso de emergencia: true llegó, false no llegó, null sin respuesta.
  const [avisado, setAvisado] = useState<boolean | null>(null);
  // C-PANICO-PREGUNTA: el caso abierto, para preguntar «¿Estás bien?» (y qué contestó).
  const [panico, setPanico] = useState<string | null>(null);
  const [contesto, setContesto] = useState<'bien' | 'ayuda' | null>(null);
  const [fallaRespuesta, setFallaRespuesta] = useState(false);
  const tp = enIdioma(TEXTOS_PREGUNTA_PANICO, idioma);
  const contestar = (respuesta: 'bien' | 'ayuda' | 'sin_respuesta') =>
    panico
      ? api.pedir('POST', `/datos/publico/viaje/${codigo}/emergencia/${panico}/respuesta`, {
          respuesta,
        })
      : Promise.resolve();
  // A los 2 minutos sin respuesta, la página avisa sola (una vez) y el caso sube a rojo.
  useEffect(() => {
    if (!panico || contesto) return;
    const reloj = setTimeout(() => {
      void contestar('sin_respuesta').catch((x: unknown) =>
        console.warn('pánico: aviso de sin respuesta', x),
      );
    }, PANICO_ESCALA_MS);
    return () => clearTimeout(reloj);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- el reloj nace una vez por caso
  }, [panico, contesto]);
  // C-VIAJE-TERCERO y C-WEB-EMERGENCIA-PRIMERO (27 dic 2026): PRIMERO la llamada, en el mismo toque y sin
  // esperar red ni ubicación; el pánico llega al equipo después, en segundo plano, como el de la app.
  const seguridad = () => {
    // Sin el país del viaje, el de la hora del teléfono (Bogotá → Colombia); si no se conoce, 911.
    const hora = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const pais = viaje?.pais ?? Object.values(PAISES).find((p) => p.zonaHoraria === hora)?.iso;
    window.location.href = `tel:${numeroEmergencia(pais)}`;
    // `keepalive`: la petición sigue viva aunque el teléfono pase a la pantalla de la llamada.
    const mandar = async (ruta: string, cuerpo: object) => {
      const r = await fetch(`/datos/publico/viaje/${codigo}/emergencia${ruta}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-idioma': idioma },
        body: JSON.stringify(cuerpo),
        keepalive: true,
      });
      if (!r.ok) throw new Error(`la emergencia respondió ${r.status}`);
      return (await r.json()) as { panicoId?: string };
    };
    const anotar = (x: unknown) => {
      console.warn('emergencia: no salió', x);
      return null;
    };
    const avisar = (lugar: object) =>
      mandar('', { ...lugar, llamadaAbierta: true })
        .then((d) => {
          setAvisado(true);
          if (d.panicoId) setPanico(d.panicoId);
          return d;
        })
        .catch((x: unknown) => {
          // Un aviso que ya llegó no se desdice porque falle otro toque.
          setAvisado((a) => a ?? false);
          return anotar(x);
        });
    const primero = avisar({});
    // La ubicación nunca frena nada: si llega, va a la misma alerta; si no llega, a los 10 segundos se
    // deja de esperar (el permiso sin contestar no vence solo).
    const ubicacion = new Promise<{ lat: number; lng: number; edadS: number } | null>((ok) => {
      setTimeout(() => ok(null), 10_000);
      navigator.geolocation?.getCurrentPosition(
        (p) =>
          ok({
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            edadS: Math.max(0, Math.round((Date.now() - p.timestamp) / 1000)),
          }),
        () => ok(null),
        { timeout: 10_000, maximumAge: 0 },
      );
    });
    void Promise.all([primero, ubicacion]).then(([caso, lugar]) => {
      if (!caso) return avisar(lugar ?? {});
      if (lugar && caso.panicoId) return mandar(`/${caso.panicoId}/ubicacion`, lugar).catch(anotar);
    });
  };

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  const cargar = useCallback(() => {
    api
      .pedir<{ viaje: Compartido }>('GET', `/datos/publico/viaje/${codigo}`)
      .then((r) => setViaje(r.viaje))
      .catch((x: unknown) =>
        setFalla(x instanceof ErrorApi && x.estado === 404 ? t.noExiste : String(x)),
      );
  }, [codigo, t.noExiste]);
  useEffect(() => {
    cargar();
    const r = setInterval(cargar, 5_000);
    return () => clearInterval(r);
  }, [cargar]);

  const envio = viaje?.servicio === 'envios';
  const titulo = envio ? t.tituloEnvio : viaje?.servicio === 'carro' ? t.tituloCarro : t.titulo;
  const estados = envio ? t.estadosEnvio : t.estados;
  if (!viaje || viaje.terminado)
    return (
      <main className="ticket">
        <h1>{titulo}</h1>
        <p role={falla ? 'alert' : 'status'}>
          {falla || (viaje?.terminado ? (envio ? t.terminadoEnvio : t.terminado) : t.cargando)}
        </p>
        <Enlace a="/" className="docs-volver">
          {t.volver}
        </Enlace>
        <MarcaDeAguaWeb />
      </main>
    );

  const v = viaje.vehiculo;
  const ti = viaje.paraTi ?? null;
  return (
    <main className="ticket">
      <h1>{ti ? t.tuViaje(ti.nombre) : titulo}</h1>
      {ti ? (
        <p data-testid="compartido-para-ti">
          {t.pedidoPor(ti.pidio)} ·{' '}
          <strong>{ti.pagado ? t.pagado : t.pagaQuienPide(ti.pidio)}</strong>
        </p>
      ) : null}
      <p className="ticket-estado">
        <span className="insignia ticket-abierto">{estados[viaje.estado] ?? viaje.estado}</span>{' '}
        {envio ? t.privadoEnvio : t.privado}
      </p>
      {ti?.pin ? (
        <section className="viaje-codigo" data-testid="compartido-codigo" aria-live="polite">
          <strong>{t.tuCodigo}</strong>
          <span className="viaje-codigo-cifras">{ti.pin}</span>
          <small>{t.codigoAyuda}</small>
        </section>
      ) : null}
      {ti?.conductorFoto ? (
        <img
          className="viaje-foto-conductor"
          src={`/datos/publico/viaje/${codigo}/foto`}
          alt={t.fotoConductor}
          width={72}
          height={72}
        />
      ) : null}
      {viaje.conductor ? (
        <p>
          <strong>{t.conductor}:</strong> {viaje.conductor}
          {v ? (
            <>
              <br />
              <strong>{viaje.servicio === 'carro' ? t.carro : t.moto}:</strong>{' '}
              {[v.marca, v.modelo, v.color].filter(Boolean).join(' · ')}
              {v.placa ? (
                <>
                  <br />
                  <strong>{t.placa}:</strong> {v.placa}
                </>
              ) : null}
            </>
          ) : null}
        </p>
      ) : null}
      <p>
        <strong>{t.desde}:</strong> {viaje.origen}
        <br />
        {(viaje.paradas ?? []).map((p, i) => (
          <span key={i} data-testid={`compartido-parada-${i + 1}`}>
            <strong>
              {t.parada} {i + 1}:
            </strong>{' '}
            {p.direccion}
            {p.hecha ? ` (${t.paradaHecha})` : ''}
            <br />
          </span>
        ))}
        <strong>{t.hacia}:</strong> {viaje.destino}
      </p>
      <MapaDelEnlace codigo={codigo} viaje={viaje} idioma={idioma} textos={t} />
      {viaje.ubicacion ? (
        <p>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${viaje.ubicacion.lat},${viaje.ubicacion.lng}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.mapa}
          </a>
        </p>
      ) : null}
      {ti ? (
        <section data-testid="compartido-seguridad">
          <button type="button" className="boton boton-peligro" onClick={seguridad}>
            {t.seguridad}
          </button>
          <p className="ticket-estado" role={avisado === null ? undefined : 'status'}>
            {avisado === null ? t.seguridadAyuda : avisado ? t.seguridadListo : t.seguridadFallo}
          </p>
          {panico && !contesto ? (
            <div className="tarjeta-form" data-testid="compartido-pregunta-panico">
              <strong>{tp.titulo}</strong>
              <p>{tp.cuerpo}</p>
              {(['ayuda', 'bien'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  className={r === 'ayuda' ? 'boton boton-peligro' : 'boton'}
                  onClick={() => {
                    setFallaRespuesta(false);
                    void contestar(r)
                      .then(() => setContesto(r))
                      .catch(() => setFallaRespuesta(true));
                  }}
                >
                  {r === 'ayuda' ? tp.ayuda : tp.bien}
                </button>
              ))}
              {fallaRespuesta ? (
                <p className="error-general" role="alert">
                  {tp.error}
                </p>
              ) : null}
            </div>
          ) : contesto ? (
            <p className="ticket-estado" role="status">
              {contesto === 'bien' ? tp.gracias : tp.enCamino}
            </p>
          ) : null}
        </section>
      ) : null}
      <p className="ticket-estado">{t.actualizado}</p>
      <MarcaDeAguaWeb />
    </main>
  );
}

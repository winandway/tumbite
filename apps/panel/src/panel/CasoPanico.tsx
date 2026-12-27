import { useEffect, useState } from 'react';
import {
  almacenNavegador,
  useBorrador,
  CIERRES_PANICO,
  NO_CONTESTA,
  ErrorApi,
  type Idioma,
  PREGUNTAS_PANICO,
  colorCasoPanico,
  enIdioma,
  minutosDeUbicacion,
  numeroEmergencia,
  ubicacionEsDeAhora,
} from '@tumbite/compartido';
import { Hora } from './horario';
import { haceTanto } from './LuzSemaforo';
import { MapaFicha, type PuntoFicha } from './FichaPiezas';
import './casoPanico.css';

/**
 * C-PANICO-PREGUNTA (16 dic 2026, Richard por Gerencia: «la gente toca los botones de pánico y uno no
 * sabe qué preguntar… si yo no sé, menos van a saber los gerentes de zona») — todos los países.
 * La tarjeta del caso de pánico, la MISMA para el superadmin y para el Gerente de Zona: el color
 * (ámbar esperando, verde «fue sin querer», rojo «necesita ayuda» o sin respuesta en 2 minutos),
 * cuántas veces tocó, el mapa con el punto del pánico, el conductor y el recorrido, los botones de
 * llamar, el chat por el canal oficial de Divoox con las preguntas listas, y el cierre con opciones.
 *
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026): la misma tarjeta para la emergencia que un conductor toca
 * en Driver (`rol: 'repartidor'`). A él nadie le pregunta antes si está bien: nace en rojo. Una de
 * antes que nunca se cerró (`anterior`) se ve en ámbar y con su fecha; si es de hace más de un día
 * (`plegada`), en gris. Sin nada en curso (`en_curso` 0), en ámbar y sin sirena. Lo primero es «Llamar» a
 * quien tocó; se cierra con un toque; «Tomar el caso» calla la sirena para todos sin cerrarlo. La
 * tarjeta nunca dice que Divoox manda ayuda.
 */
export type CasoPanicoDatos = Record<string, unknown> & { id: unknown; operacion_id?: unknown };

type Pedir = <R>(metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown) => Promise<R>;

type Mensaje = { id: string; autor: string; texto: string; fecha: string };

const T = {
  es: {
    rojo: 'LLAMAR YA',
    rojoAyuda: 'Pidió ayuda',
    rojoSinRespuesta: 'No contestó en 2 minutos',
    rojoBoton: 'Tocó el botón de emergencia',
    anterior: 'Quedó sin cerrar, no está pasando ahora',
    anteriorReciente: 'Quedó sin cerrar: confirma cómo está',
    horaDesconocida: 'hora desconocida',
    recien: 'hace menos de un minuto',
    conductorUltima: 'Última ubicación del conductor',
    verde: 'Dijo que fue sin querer',
    sinCurso: 'Por atender · sin viaje en curso, puede ser un toque sin querer',
    noSeSupo: 'No pudimos saber si tenía un viaje en curso: lo tratamos como si lo tuviera.',
    abrioLlamada: (n: string) => `La app abrió la llamada al ${n}.`,
    tomar: 'Tomar el caso',
    tomarAyuda: 'Calla la sirena para todo el equipo. El caso sigue abierto hasta que se cierre.',
    tomarSinSirena:
      'El equipo ve que ya lo estás atendiendo. El caso sigue abierto hasta que se cierre.',
    tomado: (quien: string) => `Lo tiene ${quien} desde`,
    alguien: 'el equipo',
    ambar: 'Esperando su respuesta',
    toques: (n: number) => `Tocó ${n} veces`,
    pasajero: 'Pasajero',
    conductor: 'Conductor',
    quien: (rol: string) => `Lo tocó el ${rol === 'pasajero' ? 'pasajero' : 'conductor'}`,
    vaEnElViaje: 'Va en el viaje',
    loPidio: 'Lo pidió',
    llamarAQuienVa: 'Llamar a quien va en el viaje',
    llamarAQuienPidio: 'Llamar a quien lo pidió',
    bienDespues: 'Después tocó: fue sin querer ·',
    llamar: (quien: string) => `Llamar al ${quien.toLowerCase()}`,
    sinTelefono: 'sin celular',
    mapa: 'Dónde está',
    puntoPanico: (rol: string) =>
      `Donde tocó el botón el ${rol === 'pasajero' ? 'pasajero' : 'conductor'}`,
    conductorAhora: 'El conductor ahora',
    recogida: 'Recogida',
    destino: 'Destino',
    abrirMapa: 'Abrir en Google Maps',
    chat: 'Chat con la persona',
    abrirChat: 'Escribirle',
    cerrarChat: 'Ocultar el chat',
    sinMensajes: 'Todavía no hay mensajes.',
    pregunta: 'Pregunta lista',
    elegir: 'Elige una pregunta…',
    escribir: 'O escribe tu mensaje',
    enviar: 'Enviar',
    canal:
      'Sale por el canal oficial de Divoox (la app, WhatsApp o SMS). La persona nunca ve tu número.',
    equipo: 'Equipo',
    persona: 'Persona',
    cierre: 'Ciérralo con un toque: ¿qué pasó?',
    notaOpcional: 'Nota (opcional; en «Otro», escribe qué pasó)',
    notaFalta: 'Escribe en la nota qué pasó y vuelve a tocar «Otro».',
    noContesta: 'No contesta',
    noContestaAyuda:
      'Si nadie habló con la persona, no lo cierres: toca «No contesta». Queda tu intento y el caso sigue abierto.',
    intento: (quien: string) => `No contestó · ${quien} ·`,
    verFicha: 'Ver el viaje',
    avisados: 'A quién se avisó',
    canales: { whatsapp: 'WhatsApp', sms: 'SMS', correo: 'Correo', panel: 'Su panel' } as Record<
      string,
      string
    >,
    estados: {
      enviado: 'enviado',
      entregado: 'le llegó',
      leido: 'lo leyó',
      fallido: 'no salió',
      omitido: 'no se mandó',
    } as Record<string, string>,
    motivos: {
      plantilla_no_aprobada: 'la plantilla espera la aprobación de Meta',
      sin_celular: 'no tiene celular',
      sin_correo: 'no tiene correo',
      tope_persona: 'esta persona ya pasó el tope de SMS de pánico',
      apagado: 'WhatsApp apagado',
      sin_meta: 'WhatsApp sin conectar',
    } as Record<string, string>,
  },
  en: {
    rojo: 'CALL NOW',
    rojoAyuda: 'Asked for help',
    rojoSinRespuesta: 'No answer in 2 minutes',
    rojoBoton: 'Pressed the emergency button',
    anterior: 'Left open, not happening now',
    anteriorReciente: 'Left open: check that they are OK',
    horaDesconocida: 'time unknown',
    recien: 'less than a minute ago',
    conductorUltima: 'Driver’s last location',
    verde: 'Said it was an accident',
    sinCurso: 'To review · no trip in progress, it may be an accidental tap',
    noSeSupo: 'We could not tell if they had a trip in progress, so we treat it as if they did.',
    abrioLlamada: (n: string) => `The app opened the call to ${n}.`,
    tomar: 'Take the case',
    tomarAyuda: 'Silences the siren for the whole team. The case stays open until it is closed.',
    tomarSinSirena: 'The team can see you’re on it. The case stays open until it’s closed.',
    tomado: (quien: string) => `${quien} has had it since`,
    alguien: 'The team',
    ambar: 'Waiting for their answer',
    toques: (n: number) => `Pressed ${n} times`,
    pasajero: 'Rider',
    conductor: 'Driver',
    quien: (rol: string) => `Pressed by the ${rol === 'pasajero' ? 'rider' : 'driver'}`,
    vaEnElViaje: 'On the ride',
    loPidio: 'Requested by',
    llamarAQuienVa: 'Call the person on the ride',
    llamarAQuienPidio: 'Call the person who requested it',
    bienDespues: 'Then pressed: it was an accident ·',
    llamar: (quien: string) => `Call the ${quien.toLowerCase()}`,
    sinTelefono: 'no phone',
    mapa: 'Where they are',
    puntoPanico: (rol: string) =>
      `Where the ${rol === 'pasajero' ? 'rider' : 'driver'} pressed the button`,
    conductorAhora: 'The driver now',
    recogida: 'Pickup',
    destino: 'Drop-off',
    abrirMapa: 'Open in Google Maps',
    chat: 'Chat with the person',
    abrirChat: 'Message them',
    cerrarChat: 'Hide the chat',
    sinMensajes: 'No messages yet.',
    pregunta: 'Ready question',
    elegir: 'Pick a question…',
    escribir: 'Or write your message',
    enviar: 'Send',
    canal:
      'It goes through the official Divoox channel (the app, WhatsApp or SMS). They never see your number.',
    equipo: 'Team',
    persona: 'Person',
    cierre: 'Close it with one tap: what happened?',
    notaOpcional: 'Note (optional; for “Other”, write what happened)',
    notaFalta: 'Write what happened in the note and tap “Other” again.',
    noContesta: 'No answer',
    noContestaAyuda:
      'If nobody talked to the person, don’t close it: tap “No answer”. Your attempt is saved and the case stays open.',
    intento: (quien: string) => `Called, no answer · ${quien} ·`,
    verFicha: 'See the ride',
    avisados: 'Who was alerted',
    canales: { whatsapp: 'WhatsApp', sms: 'SMS', correo: 'Email', panel: 'Their panel' } as Record<
      string,
      string
    >,
    estados: {
      enviado: 'sent',
      entregado: 'delivered',
      leido: 'read',
      fallido: 'failed',
      omitido: 'not sent',
    } as Record<string, string>,
    motivos: {
      plantilla_no_aprobada: 'the template is waiting for Meta’s approval',
      sin_celular: 'no phone on file',
      sin_correo: 'no email on file',
      tope_persona: 'this person already hit the panic SMS limit',
      apagado: 'WhatsApp is off',
      sin_meta: 'WhatsApp not connected',
    } as Record<string, string>,
  },
};

const de = (m: Record<string, string>, k: string) => new Map(Object.entries(m)).get(k);

type AvisoPanico = { nombre: string; canal: string; estado: string; motivo: string | null };

/** C-PANICO-ALERTAS-ZONA: la lista de avisos llega como texto JSON en la misma lectura del caso. */
export function avisosDelCaso(v: unknown): AvisoPanico[] {
  if (Array.isArray(v)) return v as AvisoPanico[];
  if (typeof v !== 'string' || !v) return [];
  try {
    const l = JSON.parse(v) as unknown;
    return Array.isArray(l) ? (l as AvisoPanico[]).filter((x) => x && x.canal) : [];
  } catch {
    return [];
  }
}

const num = (v: unknown) => (v == null || v === '' ? null : Number(v));
const txt = (v: unknown) => (v == null ? '' : String(v));

export function CasoPanico({
  caso,
  idioma,
  pedir,
  rutaChat,
  rutaCerrar,
  rutaTomar,
  enlaceViaje,
  alCerrar,
}: {
  caso: CasoPanicoDatos;
  idioma: Idioma;
  pedir: Pedir;
  /** Dónde se lee y se escribe el chat de este caso (superadmin o Gerente). */
  rutaChat: string;
  /** Dónde se cierra (superadmin: «atender»; Gerente: «close»). */
  rutaCerrar: string;
  /** Dónde se toma (superadmin: «tomar»; Gerente: «take»). */
  rutaTomar: string;
  /** Un enlace a la ficha del viaje (solo el superadmin la tiene). */
  enlaceViaje?: React.ReactNode;
  alCerrar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const id = txt(caso.id);
  const respuesta = caso.respuesta == null ? null : txt(caso.respuesta);
  const deConductor = caso.rol === 'repartidor';
  const anterior = deConductor && Number(caso.anterior ?? 0) === 1;
  const plegada = deConductor && Number(caso.plegada ?? 0) === 1;
  const enCurso = caso.en_curso == null ? null : Number(caso.en_curso);
  const color = anterior
    ? plegada
      ? 'neutro'
      : 'ambar'
    : deConductor
      ? enCurso === 0
        ? 'ambar'
        : 'rojo'
      : colorCasoPanico({
          respuesta,
          escalada_en: caso.escalada_en == null ? null : txt(caso.escalada_en),
        });
  // Pidió ayuda y después dijo que fue sin querer: el caso sigue en rojo y esto lo cuenta.
  const dijoBienDespues = respuesta === 'ayuda' && Boolean(caso.bien_despues_en);
  const toques = Number(caso.toques ?? 1);
  const avisos = avisosDelCaso(caso.avisos);
  const [chatAbierto, setChatAbierto] = useState(color === 'rojo');
  const [mensajes, setMensajes] = useState<Mensaje[] | null>(null);
  // Lo escrito en el chat no se pierde si se recarga la página (C-BORRADOR: cada <form> lo guarda).
  const b = useBorrador<{ texto: string }>({
    formulario: 'caso-panico-chat',
    cuenta: id,
    inicial: { texto: '' },
    almacen: almacenNavegador,
  });
  const borrador = b.valores.texto;
  const setBorrador = (x: string) => b.cambiar('texto', x);
  const [nota, setNota] = useState('');
  const [falla, setFalla] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const [vueltaChat, setVueltaChat] = useState(0);
  const leerChat = () => setVueltaChat((n) => n + 1);

  // El chat se lee al abrirlo y, mientras está abierto y la pestaña a la vista, cada 15 segundos
  // (es una persona mirando un caso abierto; cerrado, no lee nada).
  useEffect(() => {
    if (!chatAbierto) return;
    let vivo = true;
    pedir<{ mensajes: Mensaje[] }>('GET', rutaChat)
      .then((r) => {
        if (vivo) setMensajes(r.mensajes);
      })
      .catch((x: unknown) => {
        if (vivo) setFalla(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, [chatAbierto, pedir, rutaChat, vueltaChat]);

  useEffect(() => {
    if (!chatAbierto) return;
    const r = setInterval(() => {
      if (document.visibilityState === 'visible') setVueltaChat((n) => n + 1);
    }, 15_000);
    return () => clearInterval(r);
  }, [chatAbierto]);

  async function enviar(texto: string) {
    const limpio = texto.trim();
    if (!limpio) return;
    setFalla('');
    setOcupado(true);
    try {
      await pedir('POST', rutaChat, { texto: limpio });
      void b.limpiar();
      leerChat();
    } catch (x) {
      setFalla(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }

  async function cerrar(opcion: (typeof CIERRES_PANICO)[number]) {
    if (opcion.notaObligatoria && nota.trim().length < 3) {
      setFalla(t.notaFalta);
      return;
    }
    await mandar(rutaCerrar, { cierre: opcion.clave, nota: nota.trim() || undefined });
  }

  /** Tomar o cerrar: y la lista se vuelve a leer. */
  async function mandar(ruta: string, cuerpo?: unknown) {
    setFalla('');
    setOcupado(true);
    try {
      await pedir('POST', ruta, cuerpo);
      alCerrar();
    } catch (x) {
      setFalla(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }

  // La hora de cada ubicación, a la vista. Sin el dato se dice «hora desconocida», nunca «ahora».
  const ubicaciones: { etiqueta: string; edad: string }[] = [];
  const edad = (minutos: number | null) =>
    minutos == null ? t.horaDesconocida : minutos < 1 ? t.recien : haceTanto(minutos, idioma);
  // El mapa: el punto del pánico, el conductor en vivo y la recogida y el destino del viaje.
  const puntos: (PuntoFicha & { isotipo?: boolean })[] = [];
  const lat = num(caso.lat);
  const lng = num(caso.lng);
  if (lat != null && lng != null) {
    const u = {
      etiqueta: t.puntoPanico(txt(caso.rol)),
      edad: edad(minutosDeUbicacion(caso.ubicacion_en)),
    };
    puntos.push({
      id: 'panico',
      lat,
      lng,
      color: '#F20D20',
      etiqueta: `${u.etiqueta} · ${u.edad}`,
    });
    ubicaciones.push(u);
  }
  const cLat = num(caso.conductor_lat);
  const cLng = num(caso.conductor_lng);
  if (cLat != null && cLng != null) {
    const minutos = minutosDeUbicacion(caso.conductor_ubicacion_en);
    const etiqueta = ubicacionEsDeAhora(minutos) ? t.conductorAhora : t.conductorUltima;
    puntos.push({
      id: 'conductor',
      lat: cLat,
      lng: cLng,
      color: '#101010',
      etiqueta: `${etiqueta} · ${edad(minutos)}`,
      isotipo: true,
    });
    ubicaciones.push({ etiqueta, edad: edad(minutos) });
  }
  const oLat = num(caso.origen_lat);
  const oLng = num(caso.origen_lng);
  if (oLat != null && oLng != null)
    puntos.push({ id: 'recogida', lat: oLat, lng: oLng, color: '#101010', etiqueta: t.recogida });
  const dLat = num(caso.destino_lat);
  const dLng = num(caso.destino_lng);
  if (dLat != null && dLng != null)
    puntos.push({ id: 'destino', lat: dLat, lng: dLng, color: '#666B73', etiqueta: t.destino });

  // Primero, llamar a quien tocó el botón.
  // En un viaje para otra persona, quien puede estar en peligro es ella; quien lo pidió va aparte.
  const viajero = txt(caso.viajero_nombre);
  const cliente = { nombre: txt(caso.cliente_nombre), tel: txt(caso.cliente_telefono) };
  const delPasajero = viajero
    ? [
        { llamar: t.llamarAQuienVa, nombre: viajero, tel: txt(caso.viajero_telefono) },
        { llamar: t.llamarAQuienPidio, ...cliente },
      ]
    : [{ llamar: t.llamar(t.pasajero), ...cliente }];
  const delConductor = [
    {
      llamar: t.llamar(t.conductor),
      nombre: txt(caso.conductor_nombre),
      tel: txt(caso.conductor_telefono),
    },
  ];
  const llamadas = (
    caso.rol === 'pasajero' ? [...delPasajero, ...delConductor] : [...delConductor, ...delPasajero]
  ).filter((x) => x.nombre);

  // Tomada vale hasta que la persona vuelve a dar señales (otro toque o «Necesito ayuda»).
  const tomada = txt(caso.tomada_en);
  const senal = [caso.creado_en, caso.ultimo_toque_en, respuesta === 'ayuda' && caso.respondida_en]
    .map((x) => txt(x || ''))
    .reduce((a, b2) => (b2 > a ? b2 : a), '');
  const sigueTomada = Boolean(tomada) && tomada >= senal;

  const estado = anterior
    ? plegada
      ? t.anterior
      : t.anteriorReciente
    : color === 'rojo'
      ? `${t.rojo} · ${deConductor ? t.rojoBoton : respuesta === 'ayuda' ? t.rojoAyuda : t.rojoSinRespuesta}`
      : color === 'verde'
        ? t.verde
        : enCurso === 0
          ? t.sinCurso
          : t.ambar;

  return (
    <article className={`caso-panico caso-panico-${color}`} data-testid={`caso-panico-${id}`}>
      <header className="caso-panico-cabeza">
        <span
          className={`insignia ${color === 'rojo' ? 'insignia-rechazado' : color === 'verde' ? 'insignia-aprobado' : color === 'neutro' ? '' : 'insignia-pendiente'}`}
          role={color === 'rojo' ? 'alert' : 'status'}
        >
          {estado}
        </span>
        {toques > 1 ? <span className="insignia">{t.toques(toques)}</span> : null}
        <span className="caso-panico-hora">
          <Hora fecha={txt(caso.creado_en)} idioma={idioma} />
          {caso.zona ? ` · ${txt(caso.zona)}` : ''}
        </span>
      </header>
      <div className="caso-panico-llamar">
        {llamadas.map((x) =>
          x.tel ? (
            <a key={x.llamar} className="boton" href={`tel:${x.tel.replace(/[^\d+]/g, '')}`}>
              {x.llamar} · {x.nombre}
            </a>
          ) : (
            <span key={x.llamar} className="boton secundario" aria-disabled="true">
              {x.llamar} · {x.nombre} ({t.sinTelefono})
            </span>
          ),
        )}
      </div>

      <p className="caso-panico-quien">
        <strong>{t.quien(txt(caso.rol))}</strong>:{' '}
        {viajero && caso.rol === 'pasajero' ? viajero : txt(caso.nombre)}
        {enlaceViaje ? <> · {enlaceViaje}</> : null}
        {Number(caso.abrio_llamada ?? 0) === 1 ? (
          <> · {t.abrioLlamada(numeroEmergencia(txt(caso.pais)))}</>
        ) : null}
        {enCurso === 2 && !anterior ? <> · {t.noSeSupo}</> : null}
      </p>

      {viajero ? (
        <p className="caso-panico-quien" data-testid="caso-panico-para-otra">
          <strong>{t.vaEnElViaje}</strong>: {viajero}, {txt(caso.viajero_telefono) || t.sinTelefono}
          <br />
          <strong>{t.loPidio}</strong>: {cliente.nombre || '—'}, {cliente.tel || t.sinTelefono}
        </p>
      ) : null}
      {dijoBienDespues ? (
        <p className="caso-panico-tomado" data-testid="caso-panico-bien-despues">
          {t.bienDespues} <Hora fecha={txt(caso.bien_despues_en)} idioma={idioma} />
        </p>
      ) : null}
      {tomada ? (
        <p className="caso-panico-tomado" data-testid="caso-panico-tomado">
          {t.tomado(txt(caso.tomada_por_nombre) || t.alguien)}{' '}
          <Hora fecha={tomada} idioma={idioma} />
        </p>
      ) : null}
      {caso.no_contesta_en ? (
        <p className="caso-panico-tomado" data-testid="caso-panico-no-contesta">
          {t.intento(txt(caso.no_contesta_por_nombre) || t.alguien)}{' '}
          <Hora fecha={txt(caso.no_contesta_en)} idioma={idioma} />
        </p>
      ) : null}
      {!anterior && !sigueTomada ? (
        <div className="caso-panico-tomar">
          <button
            type="button"
            className="boton secundario"
            disabled={ocupado}
            onClick={() => void mandar(rutaTomar)}
          >
            {t.tomar}
          </button>
          <span className="caso-panico-canal">
            {color === 'ambar' && enCurso === 0 ? t.tomarSinSirena : t.tomarAyuda}
          </span>
        </div>
      ) : null}

      {avisos.length ? (
        <details className="caso-panico-avisos" data-testid="caso-panico-avisos">
          <summary>
            {t.avisados} ({new Set(avisos.map((a) => a.nombre)).size})
          </summary>
          <ul>
            {avisos.map((a, i) => (
              <li key={`${a.nombre}-${a.canal}-${String(i)}`}>
                <strong>{a.nombre}</strong> · {de(t.canales, a.canal) ?? a.canal}:{' '}
                <span className={a.estado === 'fallido' ? 'caso-panico-aviso-mal' : undefined}>
                  {de(t.estados, a.estado) ?? a.estado}
                </span>
                {a.motivo && de(t.motivos, a.motivo) ? ` (${de(t.motivos, a.motivo) ?? ''})` : ''}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {puntos.length ? (
        <div className="caso-panico-mapa">
          <MapaFicha
            puntos={puntos}
            idioma={idioma}
            etiqueta={t.mapa}
            leyenda={puntos.map((p) => ({
              texto: p.etiqueta,
              color: p.color,
              isotipo: p.isotipo,
            }))}
          />
          {lat != null && lng != null ? (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.abrirMapa}
            </a>
          ) : null}
        </div>
      ) : null}

      {ubicaciones.length ? (
        <ul className="caso-panico-ubicaciones" data-testid="caso-panico-ubicaciones">
          {ubicaciones.map((u) => (
            <li key={u.etiqueta}>
              {u.etiqueta}: <strong>{u.edad}</strong>
            </li>
          ))}
        </ul>
      ) : null}

      <section className="caso-panico-chat">
        <button
          type="button"
          className="boton secundario"
          onClick={() => setChatAbierto((v) => !v)}
        >
          {chatAbierto ? t.cerrarChat : t.abrirChat}
        </button>
        {chatAbierto ? (
          <>
            <h4>{t.chat}</h4>
            <ul className="caso-panico-mensajes">
              {mensajes?.length ? (
                mensajes.map((m) => (
                  <li key={m.id} className={m.autor === 'persona' ? 'de-persona' : 'de-equipo'}>
                    <span className="caso-panico-autor">
                      {m.autor === 'persona' ? t.persona : t.equipo} ·{' '}
                      <Hora fecha={m.fecha} idioma={idioma} />
                    </span>
                    <span>{m.texto}</span>
                  </li>
                ))
              ) : (
                <li className="caso-panico-vacio">{t.sinMensajes}</li>
              )}
            </ul>
            <label className="campo">
              <span>{t.pregunta}</span>
              <select
                value=""
                disabled={ocupado}
                onChange={(x) => {
                  const p = PREGUNTAS_PANICO[Number(x.target.value)];
                  if (p) void enviar(enIdioma(p, idioma));
                }}
              >
                <option value="">{t.elegir}</option>
                {PREGUNTAS_PANICO.map((p, i) =>
                  // Al propio conductor no se le pregunta si el conductor sigue con él.
                  deConductor && p.es === '¿El conductor sigue contigo?' ? null : (
                    <option key={p.es} value={i}>
                      {enIdioma(p, idioma)}
                    </option>
                  ),
                )}
              </select>
            </label>
            <form
              className="caso-panico-escribir"
              onSubmit={(x) => {
                x.preventDefault();
                void enviar(borrador);
              }}
            >
              <label className="campo">
                <span>{t.escribir}</span>
                <input
                  value={borrador}
                  maxLength={1000}
                  onChange={(x) => setBorrador(x.target.value)}
                />
              </label>
              <button type="submit" className="boton" disabled={ocupado || !borrador.trim()}>
                {t.enviar}
              </button>
            </form>
            <p className="caso-panico-canal">{t.canal}</p>
          </>
        ) : null}
      </section>

      <section className="caso-panico-cierre">
        <h4>{t.cierre}</h4>
        <label className="campo">
          <span>{t.notaOpcional}</span>
          <input value={nota} maxLength={500} onChange={(x) => setNota(x.target.value)} />
        </label>
        <div className="caso-panico-opciones">
          {CIERRES_PANICO.filter(
            (c) => !c.soloSiDijoBien || respuesta === 'bien' || dijoBienDespues,
          ).map((c) => (
            <button
              key={c.clave}
              type="button"
              className="boton secundario"
              disabled={ocupado}
              onClick={() => void cerrar(c)}
            >
              {enIdioma(c.nombre, idioma)}
            </button>
          ))}
        </div>
        <div className="caso-panico-tomar">
          <button
            type="button"
            className="boton secundario"
            disabled={ocupado}
            onClick={() => void mandar(rutaCerrar, { cierre: NO_CONTESTA })}
          >
            {t.noContesta}
          </button>
          <span className="caso-panico-canal">{t.noContestaAyuda}</span>
        </div>
      </section>
      {falla ? (
        <p className="error-general" role="alert">
          {falla}
        </p>
      ) : null}
    </article>
  );
}

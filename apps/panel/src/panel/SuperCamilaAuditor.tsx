import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';
import { Insignia } from './diseno/Insignia';
import { palabra } from './diseno/palabras';
import { fechaSuper } from './horario';

/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. La pestaña «Auditor» del buzón de Camila: lo que midió el
 * auditor, que solo lee. Los siete estados de la semana, cada número abre sus asuntos, y cada asunto
 * abre su conversación. Arriba dice qué se puede comprobar hoy y qué no: el silencio no es un éxito.
 */
const T = {
  es: {
    titulo: '¿Sirvió lo que contestamos?',
    ayuda:
      'Un auditor aparte de Camila revisa cada hora si lo que se le contestó a la persona tuvo un resultado en su cuenta. Camila no puede cambiar lo que dice aquí.',
    cargando: 'Cargando…',
    encendido: 'Auditor: encendido',
    apagado: 'Auditor: apagado',
    loUltimo: 'Lo que ves es lo último que revisó.',
    apagar: 'Apagar el auditor',
    encender: 'Encender el auditor',
    comprobable: (n: number, total: number) =>
      `De ${total} asuntos de los últimos 7 días, ${n} se pueden comprobar con registros de la cuenta.`,
    queSi:
      'Se puede comprobar: conectarse, recibir carreras, documentos, saldo, acceso a la cuenta y actualizar la app.',
    queNo:
      'No se puede comprobar: precios, requisitos, ciudades, quejas de trato y todo lo que escribe alguien sin cuenta enlazada. Terminan en «Sin evidencia suficiente», salvo que la persona diga que ya quedó.',
    palabras:
      'El tema y el «sigue igual» se reconocen por palabras. Su acierto todavía no se midió a mano.',
    causa:
      '«Confirmado» quiere decir que el resultado llegó después de la respuesta. No prueba que Camila lo causó.',
    leido: (f: string) => `Revisado hasta el ${f}.`,
    sinLeer: 'Todavía no ha revisado ninguna conversación.',
    faltan: (n: string, f: string) => `Faltan ${n} mensajes por revisar, desde el ${f}.`,
    masDeMil: 'más de 1.000',
    detenido:
      'El auditor está detenido: hay mensajes por revisar y no avanza. Avísale al equipo técnico.',
    estados: {
      resuelto_confirmado: 'Resuelto y confirmado',
      resuelto_persona: 'Resuelto por una persona',
      parcial: 'Parcialmente resuelto',
      pendiente: 'Pendiente',
      sin_evidencia: 'Sin evidencia suficiente',
      reabierto: 'Reabierto',
      fallido: 'Fallido',
    },
    ver: (e: string, n: number) => `${e}: ver ${n === 1 ? '1 asunto' : `${n} asuntos`}`,
    lista: (e: string, n: number) => `${e} (${n})`,
    vacio: 'No hay asuntos en este estado en los últimos 7 días.',
    mas: 'Ver más asuntos',
    abrir: 'Ver la conversación',
    sinNombre: 'Sin nombre',
    razones: {
      senal_nueva: 'Pasó en su cuenta después de la respuesta',
      dice_que_ya: 'La persona dijo que ya quedó',
      un_tema_de_varios: 'Se confirmó un tema; de los otros no hay señal',
      falta_aprobacion: 'La persona ya hizo su parte y falta aprobarlo',
      caso_abierto: 'Tiene un caso abierto',
      ticket_abierto: 'Tiene un ticket abierto',
      plazo_corre: 'Todavía está a tiempo de verse el resultado',
      volvio_mismo_tema: 'Estaba resuelto y volvió con el mismo tema',
      senal_contraria: 'Después de la respuesta pasó lo contrario',
      dice_que_sigue: 'La persona dijo que sigue igual',
      sin_respuesta: 'Nadie le contestó',
      sin_cuenta: 'No sabemos cuál es su cuenta',
      tema_sin_senal: 'De este tema no hay registro que lo compruebe',
      ya_estaba: 'Hubo una señal, pero ya venía de antes',
      sin_historia: 'Hubo una señal, pero no hay registro de cómo estaba antes',
      sin_senal: 'No llegó ninguna señal a tiempo',
    },
    temas: {
      pasajero_viaje_en_curso: 'Viaje en curso',
      saldo_recarga: 'Saldo y recargas',
      dinero_ganancias: 'Ganancias y regalos',
      acceso_codigo: 'Acceso y códigos',
      documentos_aprobacion: 'Documentos y aprobación',
      conectarse: 'Conectarse',
      carreras_viajes: 'Carreras y viajes',
      uniforme_material: 'Uniforme y material',
      redes_referidos: 'Redes y referidos',
      actualizar_instalar: 'Actualizar la app',
      fallo_app: 'Fallo de la app',
      registro_ser_conductor: 'Registro de conductor',
      gerente_equipo_linea: 'Gerente y equipo',
      comercio: 'Comercio',
      envios_flex: 'Envíos',
      cobertura_zona: 'Ciudades',
      como_funciona_info: 'Cómo funciona',
      pide_persona: 'Pide una persona',
      baja_privacidad: 'Baja y privacidad',
      ruido: 'Reacción o publicidad',
      flujo_registro: 'Pasos del registro',
      respuesta_a_aviso: 'Respuesta a un aviso',
      audio_o_foto: 'Solo audio o foto',
      saludo: 'Solo saludo',
      dato_suelto: 'Dato suelto',
      sin_clasificar: 'Sin clasificar',
    },
    canales: {
      whatsapp: 'WhatsApp',
      correo: 'correo',
      web: 'chat de la web',
      app: 'chat de la app',
      sms: 'SMS',
    },
    contesto: {
      camila: 'Contestó Camila',
      equipo: 'Contestó el equipo',
      ambos: 'Contestaron Camila y el equipo',
      nadie: 'Sin respuesta',
    },
    clases: {
      conexion: 'Se conectó',
      rechazo_conexion: 'La app no permitió conectarse',
      oferta: 'Recibió una oferta',
      documento_aprobado: 'Documento aprobado',
      documento_rechazado: 'Documento rechazado',
      documento_subido: 'Subió un documento',
      documento_reemplazado: 'Documento reemplazado',
      vehiculo_aprobado: 'Vehículo aprobado',
      bloqueo_levantado: 'Bloqueo levantado',
      recarga_aprobada: 'Recarga aprobada',
      recarga_rechazada: 'Recarga rechazada',
      carga_equipo: 'El equipo le cargó saldo',
      sesion: 'Entró a su cuenta',
      correo_confirmado: 'Confirmó su correo',
      equipo_al_dia: 'Celular con la app al día',
      equipo_viejo: 'Celular con una versión vieja',
      palabras: 'Lo dijo con sus palabras',
    },
    usos: {
      buena: 'confirma',
      contraria: 'en contra',
      paso: 'espera aprobación',
      antes: 'antes de eso',
      previa: 'ya venía de antes',
      no_cuenta: 'no cuenta',
    },
  },
  en: {
    titulo: 'Did our answer help?',
    ayuda:
      'An auditor separate from Camila checks every hour whether what the person was told led to a result in their account. Camila cannot change what it says here.',
    cargando: 'Loading…',
    encendido: 'Auditor: on',
    apagado: 'Auditor: off',
    loUltimo: 'What you see is the last thing it reviewed.',
    apagar: 'Turn the auditor off',
    encender: 'Turn the auditor on',
    comprobable: (n: number, total: number) =>
      `Of ${total} matters in the last 7 days, ${n} can be checked against account records.`,
    queSi:
      'Can be checked: going online, getting rides, documents, balance, account access and updating the app.',
    queNo:
      'Cannot be checked: prices, requirements, cities, complaints about treatment, and anything from someone without a linked account. They end in “Not enough evidence” unless the person says it is solved.',
    palabras:
      'The topic and “still the same” are recognized by words. How often that is right has not been measured by hand yet.',
    causa:
      '“Confirmed” means the result came after the answer. It does not prove Camila caused it.',
    leido: (f: string) => `Reviewed up to ${f}.`,
    sinLeer: 'It has not reviewed any conversation yet.',
    faltan: (n: string, f: string) => `${n} messages left to review, since ${f}.`,
    masDeMil: 'More than 1,000',
    detenido:
      'The auditor is stuck: there are messages to review and it is not moving. Tell the technical team.',
    estados: {
      resuelto_confirmado: 'Solved and confirmed',
      resuelto_persona: 'Solved by a person',
      parcial: 'Partly solved',
      pendiente: 'Pending',
      sin_evidencia: 'Not enough evidence',
      reabierto: 'Reopened',
      fallido: 'Failed',
    },
    ver: (e: string, n: number) => `${e}: see ${n === 1 ? '1 matter' : `${n} matters`}`,
    lista: (e: string, n: number) => `${e} (${n})`,
    vacio: 'No matters in this state in the last 7 days.',
    mas: 'See more matters',
    abrir: 'See the conversation',
    sinNombre: 'No name',
    razones: {
      senal_nueva: 'It happened in their account after the answer',
      dice_que_ya: 'The person said it is solved',
      un_tema_de_varios: 'One topic was confirmed; there is no signal for the others',
      falta_aprobacion: 'The person did their part and it is waiting for approval',
      caso_abierto: 'They have an open case',
      ticket_abierto: 'They have an open ticket',
      plazo_corre: 'There is still time for the result to show',
      volvio_mismo_tema: 'It was solved and they came back with the same topic',
      senal_contraria: 'The opposite happened after the answer',
      dice_que_sigue: 'The person said it is still the same',
      sin_respuesta: 'Nobody answered',
      sin_cuenta: 'We do not know which account is theirs',
      tema_sin_senal: 'There is no record that can check this topic',
      ya_estaba: 'There was a signal, but it was already happening before',
      sin_historia: 'There was a signal, but no record of how things were before',
      sin_senal: 'No signal arrived in time',
    },
    temas: {
      pasajero_viaje_en_curso: 'Ride in progress',
      saldo_recarga: 'Balance and top-ups',
      dinero_ganancias: 'Earnings and gifts',
      acceso_codigo: 'Access and codes',
      documentos_aprobacion: 'Documents and approval',
      conectarse: 'Going online',
      carreras_viajes: 'Rides',
      uniforme_material: 'Uniform and gear',
      redes_referidos: 'Social media and referrals',
      actualizar_instalar: 'Updating the app',
      fallo_app: 'App problem',
      registro_ser_conductor: 'Driver sign-up',
      gerente_equipo_linea: 'Manager and team',
      comercio: 'Merchant',
      envios_flex: 'Deliveries',
      cobertura_zona: 'Cities',
      como_funciona_info: 'How it works',
      pide_persona: 'Asks for a person',
      baja_privacidad: 'Opt-out and privacy',
      ruido: 'Reaction or advertising',
      flujo_registro: 'Sign-up steps',
      respuesta_a_aviso: 'Reply to a notice',
      audio_o_foto: 'Audio or photo only',
      saludo: 'Greeting only',
      dato_suelto: 'Single piece of data',
      sin_clasificar: 'Not classified',
    },
    canales: {
      whatsapp: 'WhatsApp',
      correo: 'email',
      web: 'website chat',
      app: 'app chat',
      sms: 'SMS',
    },
    contesto: {
      camila: 'Camila answered',
      equipo: 'The team answered',
      ambos: 'Camila and the team answered',
      nadie: 'No answer',
    },
    clases: {
      conexion: 'Went online',
      rechazo_conexion: 'The app did not let them go online',
      oferta: 'Got an offer',
      documento_aprobado: 'Document approved',
      documento_rechazado: 'Document rejected',
      documento_subido: 'Uploaded a document',
      documento_reemplazado: 'Document replaced',
      vehiculo_aprobado: 'Vehicle approved',
      bloqueo_levantado: 'Block lifted',
      recarga_aprobada: 'Top-up approved',
      recarga_rechazada: 'Top-up rejected',
      carga_equipo: 'The team added balance',
      sesion: 'Signed in',
      correo_confirmado: 'Confirmed their email',
      equipo_al_dia: 'Phone with an up-to-date app',
      equipo_viejo: 'Phone with an old version',
      palabras: 'Said it in their own words',
    },
    usos: {
      buena: 'confirms',
      contraria: 'against',
      paso: 'waiting for approval',
      antes: 'before that',
      previa: 'already there before',
      no_cuenta: 'does not count',
    },
  },
};
type Textos = (typeof T)['es'];
type Estado = keyof Textos['estados'];

const TONO = {
  resuelto_confirmado: 'hecho',
  resuelto_persona: 'hecho',
  parcial: 'pendiente',
  pendiente: 'pendiente',
  sin_evidencia: 'apagado',
  reabierto: 'problema',
  fallido: 'problema',
} as const;

type Resumen = {
  encendido: boolean;
  desde: string;
  hasta: string;
  total: number;
  comprobables: number;
  estados: { estado: Estado; cuantos: number }[];
  marcha: {
    leidoHasta: string | null;
    faltan: number;
    faltanDesde: string | null;
    detenido: boolean;
  };
};
type Asunto = {
  id: string;
  persona_id: string;
  nombre: string;
  canal: string;
  tema: string;
  estado: Estado;
  razon: string;
  contesto: string;
  inicio_en: string;
  evidencia: { tema: string; uso: string; clase: string; en: string }[];
};
type Pagina = { asuntos: Asunto[]; siguiente: { inicio: string; id: string } | null };

const mensajeDe = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
/** La hora de la base («2026-12-26 20:48:00», UTC) dicha para una persona. */
const hora = (en: string | null, idioma: Idioma) =>
  fechaSuper(en ? `${en.slice(0, 19).replace(' ', 'T')}Z` : null, idioma);

export function AuditorCamila({
  idioma,
  abrir,
}: {
  idioma: Idioma;
  /** Abre la conversación de esa persona en la pestaña de al lado. */
  abrir: (persona: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Resumen | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [estado, setEstado] = useState<Estado | null>(null);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    pedir<Resumen>('GET', '/datos/admin/camila/auditor')
      .then((d) => vivo && setDatos(d))
      .catch((x: unknown) => vivo && setError(mensajeDe(x)));
    return () => {
      vivo = false;
    };
  }, [vuelta]);

  if (!datos)
    return error ? (
      <p className="error" role="alert">
        {error}
      </p>
    ) : (
      <p className="pista">{t.cargando}</p>
    );
  const m = datos.marcha;
  const cuantosFaltan =
    m.faltan > 1000 ? t.masDeMil : new Intl.NumberFormat(idioma).format(m.faltan);

  async function cambiar() {
    setError('');
    setOcupado(true);
    try {
      await pedir('PUT', '/datos/admin/camila/auditor/interruptor', {
        encendido: !datos?.encendido,
      });
      setVuelta((n) => n + 1);
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section data-testid="camila-auditor">
      <h3>
        {t.titulo}
        <AyudaAqui guia="camila-auditor" idioma={idioma} />
      </h3>
      <p className="pista">{t.ayuda}</p>
      <div className="flex-tarjeta" data-testid="camila-auditor-comprobable">
        <p>
          <strong>{t.comprobable(datos.comprobables, datos.total)}</strong>
        </p>
        <p className="pista">{t.queSi}</p>
        <p className="pista">{t.queNo}</p>
        <p className="pista">{t.palabras}</p>
        <p className="pista">{t.causa}</p>
      </div>
      <div className="camila-auditor-estados">
        {datos.estados.map((e) => (
          <button
            key={e.estado}
            type="button"
            className={estado === e.estado ? 'camila-fila activa' : 'camila-fila'}
            aria-pressed={estado === e.estado}
            aria-label={t.ver(t.estados[e.estado], e.cuantos)}
            data-testid={`camila-auditor-${e.estado}`}
            onClick={() => setEstado(estado === e.estado ? null : e.estado)}
          >
            <strong className="camila-auditor-numero">{e.cuantos}</strong>
            <Insignia tono={TONO[e.estado]}>{t.estados[e.estado]}</Insignia>
          </button>
        ))}
      </div>
      {estado ? (
        <Asuntos
          key={`${estado}-${datos.hasta}`}
          t={t}
          idioma={idioma}
          estado={estado}
          cuantos={datos.estados.find((e) => e.estado === estado)?.cuantos ?? 0}
          semana={datos}
          abrir={abrir}
        />
      ) : null}
      <p data-testid="camila-auditor-marcha">
        <Insignia tono={datos.encendido ? 'hecho' : 'apagado'}>
          {datos.encendido ? t.encendido : t.apagado}
        </Insignia>
      </p>
      <p className="pista">
        {datos.encendido ? '' : `${t.loUltimo} `}
        {m.leidoHasta ? t.leido(hora(m.leidoHasta, idioma)) : t.sinLeer}
        {m.faltan ? ` ${t.faltan(cuantosFaltan, hora(m.faltanDesde, idioma))}` : ''}
      </p>
      {m.detenido ? (
        <p className="error" role="alert">
          {t.detenido}
        </p>
      ) : null}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="fila-botones">
        <button
          type="button"
          className="boton secundario"
          disabled={ocupado}
          onClick={() => void cambiar()}
        >
          {datos.encendido ? t.apagar : t.encender}
        </button>
      </div>
    </section>
  );
}

function Asuntos({
  t,
  idioma,
  estado,
  cuantos,
  semana,
  abrir,
}: {
  t: Textos;
  idioma: Idioma;
  estado: Estado;
  cuantos: number;
  semana: { desde: string; hasta: string };
  abrir: (persona: string) => void;
}) {
  const [lista, setLista] = useState<Asunto[] | null>(null);
  const [sigue, setSigue] = useState<Pagina['siguiente']>(null);
  const [error, setError] = useState('');
  const { desde, hasta } = semana;
  const pedirPagina = useCallback(
    (antes: Pagina['siguiente']) => {
      const q = new URLSearchParams({ estado, desde, hasta });
      if (antes) {
        q.set('antes', antes.inicio);
        q.set('id', antes.id);
      }
      return pedir<Pagina>('GET', `/datos/admin/camila/auditor/asuntos?${q.toString()}`);
    },
    [estado, desde, hasta],
  );
  useEffect(() => {
    let vivo = true;
    pedirPagina(null)
      .then((p) => {
        if (!vivo) return;
        setLista(p.asuntos);
        setSigue(p.siguiente);
      })
      .catch((x: unknown) => vivo && setError(mensajeDe(x)));
    return () => {
      vivo = false;
    };
  }, [pedirPagina]);

  async function mas() {
    setError('');
    try {
      const p = await pedirPagina(sigue);
      setLista((l) => [...(l ?? []), ...p.asuntos]);
      setSigue(p.siguiente);
    } catch (x) {
      setError(mensajeDe(x));
    }
  }

  return (
    <div className="flex-tarjeta" data-testid="camila-auditor-lista">
      <h4>{t.lista(palabra(t.estados, estado), cuantos)}</h4>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {!lista && !error ? <p className="pista">{t.cargando}</p> : null}
      {lista?.length === 0 ? <p className="pista">{t.vacio}</p> : null}
      {lista?.length ? (
        <ul className="camila-lista">
          {lista.map((a) => (
            <li key={a.id}>
              <button type="button" className="camila-fila" onClick={() => abrir(a.persona_id)}>
                <span className="camila-fila-cabeza">
                  <strong>{a.nombre || t.sinNombre}</strong>
                  <span className="camila-chip">{palabra(t.temas, a.tema)}</span>
                  <small className="pista">
                    {palabra(t.canales, a.canal)} · {hora(a.inicio_en, idioma)}
                  </small>
                </span>
                <span className="camila-resumen">
                  {palabra(t.razones, a.razon)}. {palabra(t.contesto, a.contesto)}.
                </span>
                {a.evidencia.map((e) => (
                  <small className="pista" key={`${e.tema}-${e.uso}-${e.clase}-${e.en}`}>
                    {palabra(t.clases, e.clase)} · {hora(e.en, idioma)} · {palabra(t.usos, e.uso)}
                  </small>
                ))}
                <span className="camila-auditor-abrir">{t.abrir}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {sigue ? (
        <button type="button" className="boton secundario" onClick={() => void mas()}>
          {t.mas}
        </button>
      ) : null}
    </div>
  );
}

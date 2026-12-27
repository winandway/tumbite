import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';
import { Insignia } from './diseno/Insignia';
import { palabra } from './diseno/palabras';
import { fechaSuper } from './horario';

/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. La pestaña «Auditor» del buzón de Camila: lo que midió el
 * auditor, que solo lee. Arriba los tres números, siempre juntos; debajo los siete estados, cada uno abre sus asuntos, y cada asunto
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
      `De ${total} asuntos que empezaron o cambiaron de estado en los últimos 7 días, ${n} se pueden comprobar enteros con registros de la cuenta.`,
    queSi:
      'Se puede comprobar, si consta que antes estaba mal: conectarse, la aprobación de un documento y una recarga pedida.',
    queNo:
      'No se puede comprobar: precios, requisitos, ciudades, quejas de trato, recibir carreras, entrar a la cuenta, confirmar el correo, actualizar la app y todo lo que escribe alguien sin cuenta enlazada. Si un asunto trae varios temas y uno no deja registro, no llega a «Resuelto y confirmado». Que la persona diga «ya pude» tampoco alcanza: queda en «Parcialmente resuelto».',
    palabras:
      'El tema y el «sigue igual» se reconocen por palabras. Un «no» o un «todavía no» sueltos solo cuentan si le acababan de preguntar si se resolvió. Su acierto con estas reglas todavía no se midió a mano.',
    causa:
      '«Confirmado» quiere decir que el resultado llegó después de la respuesta. No prueba que Camila lo causó.',
    limites:
      'Estos números no son una nota de Camila. «No resuelto» se queda corto: quien cuenta un problema una sola vez y no vuelve a escribir casi siempre queda en «No se puede saber».',
    observacion:
      'Estas cifras están en observación: el equipo todavía no revisó una muestra a mano. No se usan para decidir nada.',
    numeros: {
      con_prueba: 'Resuelto con prueba',
      no_resuelto: 'No resuelto',
      no_se_sabe: 'No se puede saber',
    },
    notas: {
      con_prueba: 'Consta en su cuenta que estaba mal y quedó bien.',
      no_resuelto: 'Falló, volvió con lo mismo o tiene un caso o un ticket abierto.',
      no_se_sabe: 'No cuenta a favor ni en contra.',
    },
    frase: (x: number, n: number, y: number) =>
      `${x} comprobados de ${n}; ${y} sin forma de saberlo.`,
    de: (n: number) => `de ${n}`,
    sinAsunto: (n: number) =>
      `Sin asunto: ${n}. Son mensajes de solo saludos, gracias o emojis: van fuera del total.`,
    constancia: {
      registro: 'Constan en un registro',
      palabras: 'Porque la persona lo dijo',
    },
    dependen: {
      equipo: 'Depende del equipo',
      persona: 'Depende de la persona',
      sin_saber: 'No se sabe de quién depende',
    },
    porques: {
      sin_fuente: 'El tema no deja registro',
      sin_antes: 'No consta que antes estuviera mal',
      plazo: 'El plazo corre, o se venció sin resultado',
      sin_cuenta: 'No sabemos cuál es su cuenta',
      error: 'No se pudo medir por un error',
      otra: 'Otra razón',
    },
    errores: (n: number) =>
      `${n === 1 ? '1 asunto no se pudo medir' : `${n} asuntos no se pudieron medir`} por un error. Avísale al equipo técnico.`,
    fuentes: {
      conectarse: 'Conectarse',
      papeles_vehiculo: 'Papeles del vehículo',
      papeles_conductor: 'Papeles del conductor',
      saldo_recarga: 'Saldo y recargas',
    },
    historia: 'Hay registros para comprobar desde estas fechas. De antes no se puede saber.',
    sinHistoria: 'todavía no hay',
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
    vacio: 'Ningún asunto empezó ni pasó a este estado en los últimos 7 días.',
    mas: 'Ver más asuntos',
    abrir: 'Ver la conversación',
    sinNombre: 'Sin nombre',
    razones: {
      con_constancia: 'Consta en su cuenta: antes estaba mal y después quedó bien',
      dice_que_ya: 'La persona dijo que ya quedó, pero no consta en su cuenta',
      un_tema_de_varios: 'Se confirmó un tema; de los otros no hay señal',
      queda_algo: 'Algo se arregló, pero todavía hay algo en contra o dudoso',
      falta_aprobacion: 'La persona ya hizo su parte y falta aprobarlo',
      caso_abierto: 'Tiene un caso abierto',
      ticket_abierto: 'Tiene un ticket abierto',
      plazo_corre: 'Todavía está a tiempo de verse el resultado',
      volvio_mismo_tema: 'Estaba resuelto y volvió con el mismo tema, o dijo que sigue',
      volvio_a_reclamar: 'Parecía resuelto y volvió a reclamar',
      senal_contraria: 'Después de la respuesta pasó lo contrario',
      dice_que_sigue: 'La persona dijo que sigue igual',
      sigue_sin_atender: 'Lo pidió y no se atendió dentro del plazo',
      sigue_rechazado: 'Se lo rechazaron y no lo ha vuelto a subir',
      se_atendio_tarde: 'Se atendió, pero después del plazo',
      escribio_despues: 'Quedó bien, pero después escribió algo que no se reconoce',
      sin_respuesta: 'Nadie le contestó',
      sin_cuenta: 'No sabemos cuál es su cuenta',
      tema_sin_senal: 'De este tema no hay registro que lo compruebe',
      reclamo_no_claro: 'No se reconoce un reclamo concreto',
      sin_antes: 'No consta que antes estuviera mal',
      sin_despues: 'Estaba mal y no consta que se arreglara a tiempo',
      otra_cosa: 'Se arregló otra cosa, o no se sabe cuál reclamaba',
      no_se_pudo_medir: 'No se pudo medir por un error nuestro',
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
      documento_aprobado: 'Documento aprobado',
      documento_rechazado: 'Documento rechazado',
      documento_subido: 'Subió un documento',
      recarga_pedida: 'Pidió una recarga',
      recarga_aprobada: 'Recarga aprobada',
      recarga_rechazada: 'Recarga rechazada',
      palabras: 'Lo dijo con sus palabras',
    },
    papeles: {
      licencia_moto: 'licencia de moto',
      licencia_conducir: 'licencia de conducir',
      antecedentes_penales: 'antecedentes penales',
      certificado_medico: 'certificado médico',
      registro: 'título del vehículo',
      seguro: 'seguro',
      seguro_pasajeros: 'seguro de pasajeros',
      inspeccion: 'inspección',
      foto_frente: 'foto de frente',
      foto_lado: 'foto de lado',
      foto_placa: 'foto de la placa',
      foto_interior: 'foto del interior',
      foto_equipo_frio: 'foto del equipo de frío',
      permiso_sanitario: 'permiso sanitario',
    },
    usos: {
      buena: 'lo arregló',
      contraria: 'en contra',
      paso: 'sigue esperando',
      antes: 'así estaba antes',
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
      `Of ${total} matters that started or changed state in the last 7 days, ${n} can be fully checked against account records.`,
    queSi:
      'Can be checked, if there is a record that it was wrong before: going online, the approval of a document and a requested top-up.',
    queNo:
      'Cannot be checked: prices, requirements, cities, complaints about treatment, getting rides, signing in, confirming the email, updating the app, and anything from someone without a linked account. If a matter has several topics and one leaves no record, it never reaches “Solved and confirmed.” The person saying “it works now” is not enough either: it stays in “Partly solved.”',
    palabras:
      'The topic and “still the same” are recognized by words. A “no” or a “not yet” on its own only counts if they had just been asked whether it was solved. How often these rules are right has not been measured by hand yet.',
    causa:
      '“Confirmed” means the result came after the answer. It does not prove Camila caused it.',
    limites:
      'These numbers are not a grade for Camila. “Not solved” falls short: someone who reports a problem only once and does not write again almost always stays in “Cannot be known.”',
    observacion:
      'These figures are under observation: the team has not reviewed a sample by hand yet. They are not used to decide anything.',
    numeros: {
      con_prueba: 'Solved, with proof',
      no_resuelto: 'Not solved',
      no_se_sabe: 'Cannot be known',
    },
    notas: {
      con_prueba: 'Their account shows it was wrong and then right.',
      no_resuelto: 'It failed, they came back with the same thing, or a case or ticket is open.',
      no_se_sabe: 'It counts neither for nor against.',
    },
    frase: (x: number, n: number, y: number) =>
      `${x} verified out of ${n}; ${y} with no way to know.`,
    de: (n: number) => `of ${n}`,
    sinAsunto: (n: number) =>
      `No matter: ${n}. These are only greetings, thanks or emojis: they are outside the total.`,
    constancia: {
      registro: 'On record',
      palabras: 'Because the person said so',
    },
    dependen: {
      equipo: 'Up to the team',
      persona: 'Up to the person',
      sin_saber: 'Not known who it is up to',
    },
    porques: {
      sin_fuente: 'The topic leaves no record',
      sin_antes: 'No record that it was wrong before',
      plazo: 'Still in time, or time ran out with no result',
      sin_cuenta: 'We do not know which account is theirs',
      error: 'Could not be measured because of an error',
      otra: 'Another reason',
    },
    errores: (n: number) =>
      `${n === 1 ? '1 matter' : `${n} matters`} could not be measured because of an error. Tell the technical team.`,
    fuentes: {
      conectarse: 'Going online',
      papeles_vehiculo: 'Vehicle documents',
      papeles_conductor: 'Driver documents',
      saldo_recarga: 'Balance and top-ups',
    },
    historia: 'There are records to check from these dates on. Before them it cannot be known.',
    sinHistoria: 'none yet',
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
    vacio: 'No matter started or moved to this state in the last 7 days.',
    mas: 'See more matters',
    abrir: 'See the conversation',
    sinNombre: 'No name',
    razones: {
      con_constancia: 'It is on their account: it was wrong before and right afterwards',
      dice_que_ya: 'The person said it is solved, but their account does not show it',
      un_tema_de_varios: 'One topic was confirmed; there is no signal for the others',
      queda_algo: 'Something was fixed, but something is still against it or in doubt',
      falta_aprobacion: 'The person did their part and it is waiting for approval',
      caso_abierto: 'They have an open case',
      ticket_abierto: 'They have an open ticket',
      plazo_corre: 'There is still time for the result to show',
      volvio_mismo_tema:
        'It was solved and they came back with the same topic, or said it is still the same',
      volvio_a_reclamar: 'It looked solved and they complained again',
      senal_contraria: 'The opposite happened after the answer',
      dice_que_sigue: 'The person said it is still the same',
      sigue_sin_atender: 'They requested it and it was not handled in time',
      sigue_rechazado: 'It was rejected and they have not uploaded it again',
      se_atendio_tarde: 'It was handled, but after the time limit',
      escribio_despues: 'It was fixed, but then they wrote something that was not recognized',
      sin_respuesta: 'Nobody answered',
      sin_cuenta: 'We do not know which account is theirs',
      tema_sin_senal: 'There is no record that can check this topic',
      reclamo_no_claro: 'No specific complaint was recognized',
      sin_antes: 'There is no record that it was wrong before',
      sin_despues: 'It was wrong and there is no record that it was fixed in time',
      otra_cosa: 'Something else was fixed, or it is not known which one they meant',
      no_se_pudo_medir: 'It could not be measured because of an error on our side',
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
      documento_aprobado: 'Document approved',
      documento_rechazado: 'Document rejected',
      documento_subido: 'Uploaded a document',
      recarga_pedida: 'Requested a top-up',
      recarga_aprobada: 'Top-up approved',
      recarga_rechazada: 'Top-up rejected',
      palabras: 'Said it in their own words',
    },
    papeles: {
      licencia_moto: 'motorcycle license',
      licencia_conducir: 'driver license',
      antecedentes_penales: 'criminal record certificate',
      certificado_medico: 'medical certificate',
      registro: 'vehicle registration',
      seguro: 'insurance',
      seguro_pasajeros: 'passenger insurance',
      inspeccion: 'inspection',
      foto_frente: 'front photo',
      foto_lado: 'side photo',
      foto_placa: 'license plate photo',
      foto_interior: 'interior photo',
      foto_equipo_frio: 'cold equipment photo',
      permiso_sanitario: 'health permit',
    },
    usos: {
      buena: 'fixed it',
      contraria: 'against',
      paso: 'still waiting',
      antes: 'how it was before',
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
  calculadoEn: string;
  totales: { asuntos: number; comprobables: number; sinAsunto: number };
  /** Los tres juntos, que suman el total. */
  numeros: { clave: keyof Textos['numeros']; cuantos: number }[];
  /** Los no resueltos: dónde constan y de quién dependen. */
  constancia: { clave: keyof Textos['constancia']; cuantos: number }[];
  dependen: { clave: keyof Textos['dependen']; cuantos: number }[];
  /** Los que no se pueden saber: por qué. */
  porques: { clave: keyof Textos['porques']; cuantos: number }[];
  /** Hasta que se revise una muestra a mano. Se quita en el código, no aquí. */
  enObservacion: boolean;
  estados: { clave: Estado; cuantos: number }[];
  faltan: number;
  /** Una fila por cada base: la central y la de cada estado. */
  bases: {
    leidoHasta: string | null;
    faltanDesde: string | null;
    detenido: boolean;
    /** Desde cuándo guarda esa base lo que sirve para comprobar cada tema. */
    historia: { tema: string; desde: string | null }[];
  }[];
};
type Asunto = {
  id: string;
  persona_id: string;
  nombre: string;
  canal: string;
  tema: string;
  estado: Estado;
  razon: string;
  /** De quién depende, si no quedó resuelto. */
  depende: keyof Textos['dependen'] | null;
  contesto: string;
  inicio_en: string;
  evidencia: { tema: string; uso: string; clase: string; en: string; tipo?: string }[];
};
type Pagina = { asuntos: Asunto[]; siguiente: string | null };

const mensajeDe = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
/** Lo más atrasado de todas las bases: «revisado hasta» vale solo si todas llegaron hasta ahí. */
const primera = (horas: (string | null)[]) =>
  horas.flatMap((x) => (x ? [x] : [])).sort((a, b) => (a < b ? -1 : 1))[0] ?? null;
/** Lo más nuevo arriba y cada asunto una vez, aunque las páginas vengan de varias bases. */
const enOrden = (asuntos: Asunto[]) =>
  [...new Map(asuntos.map((a) => [a.id, a])).values()].sort((a, b) =>
    `${a.inicio_en} ${a.id}` < `${b.inicio_en} ${b.id}` ? 1 : -1,
  );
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
  const { faltan, bases } = datos;
  const leidoHasta = primera(bases.map((b) => b.leidoHasta));
  const faltanDesde = primera(bases.map((b) => b.faltanDesde));
  const total = datos.totales.asuntos;
  const cuantosDe = (clave: keyof Textos['numeros']) =>
    datos.numeros.find((n) => n.clave === clave)?.cuantos ?? 0;
  /** Lo que va debajo de cada número: de dónde sale. */
  const debajo = (clave: keyof Textos['numeros']): [string, number][] => {
    if (clave === 'no_resuelto')
      return [
        ...datos.constancia.map((x): [string, number] => [t.constancia[x.clave], x.cuantos]),
        ...datos.dependen.map((x): [string, number] => [t.dependen[x.clave], x.cuantos]),
      ];
    return clave === 'no_se_sabe' ? datos.porques.map((x) => [t.porques[x.clave], x.cuantos]) : [];
  };
  const temasConHistoria = [...new Set(bases.flatMap((b) => b.historia.map((h) => h.tema)))];
  const historia = temasConHistoria.map((tema) => {
    const desde = primera(
      bases.flatMap((b) => b.historia.filter((h) => h.tema === tema).map((h) => h.desde)),
    );
    return `${palabra(t.fuentes, tema)}: ${desde ? hora(desde, idioma) : t.sinHistoria}`;
  });
  const errores = datos.porques.find((x) => x.clave === 'error')?.cuantos ?? 0;
  const cuantosFaltan = faltan > 1000 ? t.masDeMil : new Intl.NumberFormat(idioma).format(faltan);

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
      {datos.enObservacion ? <p className="pista">{t.observacion}</p> : null}
      <p data-testid="camila-auditor-frase">
        <strong>{t.frase(cuantosDe('con_prueba'), total, cuantosDe('no_se_sabe'))}</strong>
      </p>
      <ul
        className="camila-auditor-estados camila-auditor-tres"
        data-testid="camila-auditor-numeros"
      >
        {datos.numeros.map((n) => (
          <li key={n.clave} className="flex-tarjeta">
            <span>
              <strong className="camila-auditor-numero">{n.cuantos}</strong> {t.de(total)}
            </span>
            <span>{t.numeros[n.clave]}</span>
            <small className="pista">{t.notas[n.clave]}</small>
            {debajo(n.clave).map(([que, cuantos]) => (
              <small key={que}>
                {que}: {cuantos}
              </small>
            ))}
          </li>
        ))}
      </ul>
      <p className="pista" data-testid="camila-auditor-limites">
        {t.limites}
      </p>
      <p className="pista" data-testid="camila-auditor-sin-asunto">
        {t.sinAsunto(datos.totales.sinAsunto)}
      </p>
      <div className="flex-tarjeta" data-testid="camila-auditor-comprobable">
        <p>
          <strong>{t.comprobable(datos.totales.comprobables, datos.totales.asuntos)}</strong>
        </p>
        <p className="pista">{t.queSi}</p>
        <p className="pista">{t.queNo}</p>
        <p className="pista" data-testid="camila-auditor-historia">
          {t.historia} {historia.join(' · ')}
        </p>
        <p className="pista">{t.palabras}</p>
        <p className="pista">{t.causa}</p>
      </div>
      <div className="camila-auditor-estados">
        {datos.estados.map((e) => (
          <button
            key={e.clave}
            type="button"
            className={estado === e.clave ? 'camila-fila activa' : 'camila-fila'}
            aria-pressed={estado === e.clave}
            aria-label={t.ver(t.estados[e.clave], e.cuantos)}
            data-testid={`camila-auditor-${e.clave}`}
            onClick={() => setEstado(estado === e.clave ? null : e.clave)}
          >
            <strong className="camila-auditor-numero">{e.cuantos}</strong>
            <Insignia tono={TONO[e.clave]}>{t.estados[e.clave]}</Insignia>
          </button>
        ))}
      </div>
      {estado ? (
        <Asuntos
          key={`${estado}-${datos.calculadoEn}`}
          t={t}
          idioma={idioma}
          estado={estado}
          cuantos={datos.estados.find((e) => e.clave === estado)?.cuantos ?? 0}
          hasta={datos.calculadoEn}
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
        {leidoHasta ? t.leido(hora(leidoHasta, idioma)) : t.sinLeer}
        {faltan ? ` ${t.faltan(cuantosFaltan, hora(faltanDesde, idioma))}` : ''}
      </p>
      {errores ? (
        <p className="error" role="alert">
          {t.errores(errores)}
        </p>
      ) : null}
      {bases.some((b) => b.detenido) ? (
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
  hasta,
  abrir,
}: {
  t: Textos;
  idioma: Idioma;
  estado: Estado;
  cuantos: number;
  /** La hora del número que se tocó: la lista mira esa misma semana. */
  hasta: string;
  abrir: (persona: string) => void;
}) {
  const [lista, setLista] = useState<Asunto[] | null>(null);
  const [sigue, setSigue] = useState<Pagina['siguiente']>(null);
  const [error, setError] = useState('');
  const pedirPagina = useCallback(
    (desdeAqui: string | null) => {
      const q = new URLSearchParams({ estado, hasta });
      if (desdeAqui) q.set('sigue', desdeAqui);
      return pedir<Pagina>('GET', `/datos/admin/camila/auditor/asuntos?${q.toString()}`);
    },
    [estado, hasta],
  );
  useEffect(() => {
    let vivo = true;
    pedirPagina(null)
      .then((p) => {
        if (!vivo) return;
        setLista(enOrden(p.asuntos));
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
      setLista((l) => enOrden([...(l ?? []), ...p.asuntos]));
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
                  {a.depende ? ` ${t.dependen[a.depende]}.` : ''}
                </span>
                {a.evidencia.map((e) => (
                  <small
                    className="pista"
                    key={`${e.tema}-${e.uso}-${e.clase}-${e.tipo ?? ''}-${e.en}`}
                  >
                    {palabra(t.clases, e.clase)}
                    {e.tipo ? `: ${palabra(t.papeles, e.tipo)}` : ''} · {hora(e.en, idioma)} ·{' '}
                    {palabra(t.usos, e.uso)}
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

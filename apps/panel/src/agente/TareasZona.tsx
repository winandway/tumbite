import { useCallback, useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { type Idioma, almacenNavegador, enIdioma, useBorrador } from '@tumbite/compartido';
import { FranjaAutomatica } from './Soporte';
import { pedir } from './zonaPanel';

/**
 * C-AVISOS-ZONA-LOCALES (12 dic 2026, Richard: «deberían ya descentralizarse en cada punto») — todos los
 * países. Lo que la zona necesita, en el panel de quien puede resolverlo ahí: la tarea al Gerente de
 * Operaciones (o al Gerente de Zona si no tiene), con su botón; el reporte al Gerente de Zona. El
 * contacto de pánico se pone con el número PROPIO y una casilla de consentimiento: nadie pone el de otro.
 */
// C-SIN-AVISO-PANICO-SIN-RESPONSABLE (15 dic 2026, orden de Richard): ya no existe la tarea «falta el
// contacto de pánico»; una tarea de un tipo que este panel no conoce no se muestra.
type Tipo =
  | 'panico_copiado'
  | 'verificacion_por_completar'
  | 'comercio_por_aprobar'
  | 'grupo_sin_cargar'
  | 'grupo_clientes_sin_cargar'
  | 'grupo_comercios_sin_cargar';
type QueFalta = 'identidad' | 'foto_pedida' | 'vehiculo';

export type TareasDeZona = {
  zona: { id: string; nombre: string } | null;
  plazoHoras: number;
  tareas: {
    tipo: Tipo;
    horas: number;
    plazoHoras?: number;
    cuantos?: number;
    conductores?: {
      id: string;
      nombre: string;
      que: QueFalta;
      horas: number;
      telefono?: string | null;
      inactivo?: number | null;
    }[];
    /** C-PENDIENTE-UNA-FUENTE: los comercios por aprobar de la zona, el que más espera primero. */
    comercios?: { id: string; nombre: string; telefono: string; faltan: string[]; horas: number }[];
  }[];
  reporte:
    { tipo: Tipo; horas: number; plazoHoras?: number; aCargo: string[]; cuantos?: number }[] | null;
  contactoPanico: { nombre: string; esMio: boolean } | null;
  miNumeroFinal: string;
};

/** «A, B y C»: lo que le falta se lee como una frase. */
const lista = (xs: string[], y: string) =>
  xs.length > 1 ? `${xs.slice(0, -1).join(', ')} ${y} ${xs.at(-1)}` : xs.join('');

export const TEXTOS_TAREAS_ZONA = {
  es: {
    titulo: (zona: string) => `Tareas de ${zona}`,
    // C-SOPORTE-GERENTE (13 dic 2026): la franja de lo automático, arriba de la verificación.
    kycAutomatico:
      'La revisión de documentos es automática. Aquí te quedan solo los casos que el sistema no pudo aprobar solo.',
    que: {
      panico_copiado: (zona: string) =>
        `El contacto de pánico de ${zona} es el de otra ciudad. Pon a alguien de aquí.`,
      verificacion_por_completar: () =>
        'Conductores nuevos de tu zona con la verificación sin completar. Complétala en persona: el equipo de Divoox la revisa después.',
      comercio_por_aprobar: () =>
        'Negocios nuevos de tu zona esperando su aprobación. Llámalos y ayúdalos a completar lo que les falta: el equipo de Divoox los aprueba.',
      grupo_sin_cargar: (zona: string) =>
        `${zona} no tiene su grupo de WhatsApp. Los conductores nuevos no tienen dónde entrar. Pega aquí el enlace de invitación del grupo.`,
      // C-GRUPOS-POR-PUBLICO: los otros dos grupos de la zona, cada uno con su enlace aparte.
      grupo_clientes_sin_cargar: (zona: string) =>
        `Carga el grupo de clientes de ${zona}. Solo lo ven los clientes, en la app Divoox y en la web: ahí respondes sus preguntas. Pega aquí el enlace de invitación de ese grupo.`,
      grupo_comercios_sin_cargar: (zona: string) =>
        `Carga el grupo de comercios de ${zona}. Solo lo ven los comercios, en Divoox Merchant y en su panel. Pega aquí el enlace de invitación de ese grupo.`,
    } satisfies Record<Tipo, (zona: string) => string>,
    corto: {
      panico_copiado: 'El contacto de pánico es de otra ciudad',
      verificacion_por_completar: 'Conductores nuevos sin completar su verificación',
      comercio_por_aprobar: 'Negocios nuevos esperando su aprobación',
      grupo_sin_cargar: 'Falta el grupo de WhatsApp de la zona',
      grupo_clientes_sin_cargar: 'Carga el grupo de clientes',
      grupo_comercios_sin_cargar: 'Carga el grupo de comercios',
    } satisfies Record<Tipo, string>,
    cuantos: (n: number) =>
      n === 1
        ? 'Un conductor nuevo sin completar su verificación'
        : `${n} conductores nuevos sin completar su verificación`,
    comerciosCuantos: (n: number) =>
      n === 1
        ? 'Un negocio nuevo esperando su aprobación'
        : `${n} negocios nuevos esperando su aprobación`,
    leFalta: (cosas: string[]) => `Le falta ${lista(cosas, 'y')}`,
    completo: 'Tiene todo: espera que el equipo de Divoox lo apruebe',
    piezas: {
      nombre: 'el nombre',
      telefono: 'un teléfono',
      direccion: 'la dirección',
      punto: 'el punto en el mapa',
      foto: 'la foto de portada',
      horario: 'el horario',
      documento: 'las fotos de verificación',
    } as Record<string, string>,
    llamar: 'Llamar',
    masComercios: (n: number) => `Y ${n} más.`,
    falta: {
      identidad: 'Falta su documento o su cara',
      foto_pedida: 'El equipo pidió una foto de nuevo',
      vehiculo: 'Falta su vehículo',
    } satisfies Record<QueFalta, string>,
    espera: (h: number) =>
      h < 1
        ? 'Espera desde hace menos de una hora'
        : `Espera desde hace ${h} ${h === 1 ? 'hora' : 'horas'}`,
    completar: 'Completar',
    masConductores: (n: number) => `Y ${n} más en «En vivo».`,
    enlace: 'Enlace del grupo',
    enlaceEjemplo: 'https://chat.whatsapp.com/…',
    guardarGrupo: 'Guardar el grupo',
    sinACargo: 'Lo tiene: el equipo de Divoox (nadie de la zona tiene el permiso de verificar)',
    plazo: (horas: number, plazo: number) =>
      horas >= plazo
        ? `Lleva ${horas} horas: ya le llegó al equipo central.`
        : `Abierta ${horas < 1 ? 'hace menos de una hora' : `hace ${horas} ${horas === 1 ? 'hora' : 'horas'}`}. Si en ${plazo} horas nadie la resuelve, le llega al equipo central.`,
    acepto: (final: string) =>
      `Acepto recibir en mi celular${final ? ` (termina en ${final})` : ''} los avisos de pánico de mi zona, por SMS y llamada, y atenderlos.`,
    serYo: 'Ser yo el contacto de pánico',
    sinNumero: 'Tu perfil no tiene un celular válido. Ponlo en tu perfil para poder aceptar.',
    marcaPrimero: 'Marca la casilla para aceptar.',
    reporte: 'Reporte de tu zona',
    aCargo: (nombres: string[]) => `Lo tiene: ${nombres.join(', ')}`,
    contacto: (nombre: string) => `Contacto de pánico: ${nombre}.`,
    contactoTu: 'Eres el contacto de pánico de tu zona.',
    dejar: 'Dejar de ser el contacto',
    error: 'No se pudo guardar. Inténtalo de nuevo.',
  },
  en: {
    titulo: (zona: string) => `${zona} tasks`,
    kycAutomatico:
      'Document review is automatic. Here you only get the cases the system could not approve on its own.',
    que: {
      panico_copiado: (zona: string) =>
        `${zona}’s panic contact is from another city. Set someone from here.`,
      verificacion_por_completar: () =>
        'New drivers in your zone with an unfinished verification. Complete it in person: the Divoox team reviews it afterwards.',
      comercio_por_aprobar: () =>
        'New businesses in your zone waiting for approval. Call them and help them finish what’s missing: the Divoox team approves them.',
      grupo_sin_cargar: (zona: string) =>
        `${zona} has no WhatsApp group. New drivers have nowhere to join. Paste the group’s invite link here.`,
      grupo_clientes_sin_cargar: (zona: string) =>
        `Add the customer group for ${zona}. Only customers see it, in the Divoox app and on the web: that is where you answer their questions. Paste that group’s invite link here.`,
      grupo_comercios_sin_cargar: (zona: string) =>
        `Add the Merchants group for ${zona}. Only merchants see it, in Divoox Merchant and in their panel. Paste that group’s invite link here.`,
    } satisfies Record<Tipo, (zona: string) => string>,
    corto: {
      panico_copiado: 'Panic contact is from another city',
      verificacion_por_completar: 'New drivers with an unfinished verification',
      comercio_por_aprobar: 'New businesses waiting for approval',
      grupo_sin_cargar: 'The zone’s WhatsApp group is missing',
      grupo_clientes_sin_cargar: 'Add the customer group',
      grupo_comercios_sin_cargar: 'Add the Merchants group',
    } satisfies Record<Tipo, string>,
    cuantos: (n: number) =>
      n === 1
        ? 'One new driver with an unfinished verification'
        : `${n} new drivers with an unfinished verification`,
    comerciosCuantos: (n: number) =>
      n === 1
        ? 'One new business waiting for approval'
        : `${n} new businesses waiting for approval`,
    leFalta: (cosas: string[]) => `Missing ${lista(cosas, 'and')}`,
    completo: 'All set: waiting for the Divoox team to approve it',
    piezas: {
      nombre: 'the name',
      telefono: 'a phone number',
      direccion: 'the address',
      punto: 'the map location',
      foto: 'the cover photo',
      horario: 'the opening hours',
      documento: 'the verification photos',
    } as Record<string, string>,
    llamar: 'Call',
    masComercios: (n: number) => `And ${n} more.`,
    falta: {
      identidad: 'Their ID or face photo is missing',
      foto_pedida: 'The team asked for a new photo',
      vehiculo: 'Their vehicle is missing',
    } satisfies Record<QueFalta, string>,
    espera: (h: number) =>
      h < 1 ? 'Waiting for less than an hour' : `Waiting for ${h} ${h === 1 ? 'hour' : 'hours'}`,
    completar: 'Complete',
    masConductores: (n: number) => `And ${n} more in “Live”.`,
    enlace: 'Group link',
    enlaceEjemplo: 'https://chat.whatsapp.com/…',
    guardarGrupo: 'Save the group',
    sinACargo: 'Assigned to: the Divoox team (no one in the zone has verification permission)',
    plazo: (horas: number, plazo: number) =>
      horas >= plazo
        ? `Open for ${horas} hours: the central team has been alerted.`
        : `Opened ${horas < 1 ? 'less than an hour ago' : `${horas} ${horas === 1 ? 'hour' : 'hours'} ago`}. If no one solves it within ${plazo} hours, it goes to the central team.`,
    acepto: (final: string) =>
      `I agree to receive my zone’s panic alerts on my phone${final ? ` (ending in ${final})` : ''}, by text and call, and to respond to them.`,
    serYo: 'Make me the panic contact',
    sinNumero: 'Your profile has no valid phone number. Add it to your profile to accept.',
    marcaPrimero: 'Check the box to accept.',
    reporte: 'Your zone report',
    aCargo: (nombres: string[]) => `Assigned to: ${nombres.join(', ')}`,
    contacto: (nombre: string) => `Panic contact: ${nombre}.`,
    contactoTu: 'You are your zone’s panic contact.',
    dejar: 'Stop being the contact',
    error: 'Couldn’t save. Please try again.',
  },
};

export function TareasZona({
  idioma,
  alVerificar,
}: {
  idioma: Idioma;
  /** Abre la verificación de un conductor (la misma pantalla de «En vivo»). */
  alVerificar?: (id: string) => void;
}) {
  const t = enIdioma(TEXTOS_TAREAS_ZONA, idioma);
  const [d, setD] = useState<TareasDeZona | null>(null);
  const [acepto, setAcepto] = useState(false);
  // Reglas de formularios: el enlace pegado no se pierde si se cierra la pestaña antes de guardar.
  const b = useBorrador({
    formulario: 'gerente-grupo-zona',
    cuenta: 'gerente',
    inicial: { grupo: '', grupo_clientes: '', grupo_comercios: '' },
    almacen: almacenNavegador,
  });
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const leer = useCallback(
    () =>
      pedir<TareasDeZona>('GET', '/datos/agent/zone-tasks')
        .then(setD)
        // Sin red no se inventa nada: la tarjeta simplemente no sale.
        .catch((x: unknown) => console.warn('gerente: no se pudieron leer las tareas', x)),
    [],
  );
  useEffect(() => {
    void leer();
  }, [leer]);
  // Una respuesta sin la forma esperada (otra versión del servidor) no rompe el inicio.
  if (!d?.zona || !Array.isArray(d.tareas)) return null;
  const zona = d.zona.nombre;
  // C-SIN-AVISO-PANICO-SIN-RESPONSABLE: solo los tipos que este panel conoce (un servidor viejo que
  // todavía mande «panico_sin_responsable» no lo vuelve a mostrar).
  const conocido = (x: { tipo: string }) => Object.hasOwn(t.que, x.tipo);
  const tareas = d.tareas.filter(conocido);
  const reporte = (Array.isArray(d.reporte) ? d.reporte : []).filter(conocido);
  const mandar = async (
    metodo: 'POST' | 'DELETE',
    ruta: string,
    cuerpo?: unknown,
    /** Solo se vacía la casilla que se guardó: los otros enlaces pegados se quedan. */
    campo?: 'grupo' | 'grupo_clientes' | 'grupo_comercios',
  ) => {
    setEnviando(true);
    setError('');
    try {
      setD(await pedir<TareasDeZona>(metodo, ruta, cuerpo));
      setAcepto(false);
      if (campo) b.cambiar(campo, '');
      else if (!ruta.endsWith('/follow-up')) await b.limpiar();
    } catch (x) {
      setError(x instanceof Error && x.message ? x.message : t.error);
    } finally {
      setEnviando(false);
    }
  };
  const enviar = (metodo: 'POST' | 'DELETE') => {
    if (metodo === 'POST' && !acepto) return setError(t.marcaPrimero);
    return mandar(
      metodo,
      '/datos/agent/zone-tasks/panic-contact',
      metodo === 'POST' ? { acepto: true } : undefined,
    );
  };
  const hayAlgo = tareas.length > 0 || reporte.length > 0 || d.contactoPanico?.esMio;
  if (!hayAlgo) return null;
  const plazoDe = (x: { plazoHoras?: number }) => x.plazoHoras ?? d.plazoHoras;
  const panico = (x: TareasDeZona['tareas'][number]) =>
    d.miNumeroFinal ? (
      <>
        <label className="casilla">
          <input
            type="checkbox"
            checked={acepto}
            data-testid="tarea-zona-acepto"
            onChange={(e) => setAcepto(e.target.checked)}
          />
          <span>{t.acepto(d.miNumeroFinal)}</span>
        </label>
        <button
          type="button"
          className="boton"
          data-testid="tarea-zona-ser-yo"
          disabled={enviando}
          onClick={() => void enviar('POST')}
        >
          {t.serYo}
        </button>
      </>
    ) : (
      <p className="pista" key={x.tipo}>
        {t.sinNumero}
      </p>
    );
  const verificacion = (x: TareasDeZona['tareas'][number]) => {
    const lista = Array.isArray(x.conductores) ? x.conductores : [];
    const resto = (x.cuantos ?? lista.length) - lista.length;
    const en = idioma === 'en';
    const mensajes = en
      ? {
          identidad: 'Please upload your ID and face photo.',
          vehiculo: 'Please add your vehicle.',
          foto_pedida: 'Please update the requested photo.',
        }
      : {
          identidad: 'Revisa tu documento y la foto de tu rostro.',
          vehiculo: 'Agrega tu vehículo.',
          foto_pedida: 'Actualiza la foto que te solicitamos.',
        };

    return (
      <details className="pendientes-registro">
        <summary>{t.cuantos(x.cuantos ?? lista.length)}</summary>
        <p className="pista">{t.plazo(x.horas, plazoDe(x))}</p>
        <FranjaAutomatica texto={t.kycAutomatico} />
        <ul className="conductores-tarea">
          {lista.map((c) => (
            <li key={c.id} data-testid="tarea-zona-conductor">
              <div>
                <strong>{c.nombre}</strong>
                <span>{t.falta[c.que]}</span>
                <span className="pista">{t.espera(c.horas)}</span>
                <span className="pista">
                  {c.inactivo == null
                    ? en
                      ? 'No activity recorded'
                      : 'Sin actividad registrada'
                    : (en ? 'Last activity (hours ago)' : 'Horas desde la última actividad') +
                      ' · ' +
                      c.inactivo}
                </span>
                {(c.inactivo ?? c.horas) >= 48 && (
                  <strong>{en ? 'Needs follow-up' : 'Requiere seguimiento'}</strong>
                )}
                <div className="acciones-registro">
                  {c.telefono ? (
                    <>
                      <a className="boton secundario" href={'tel:' + c.telefono}>
                        {t.llamar}
                      </a>
                      <a
                        className="boton secundario"
                        target="_blank"
                        rel="noopener noreferrer"
                        href={
                          'https://wa.me/' +
                          c.telefono.replace(/\D/g, '') +
                          '?text=' +
                          encodeURIComponent(
                            (en
                              ? 'Hello! This is Divoox. To finish signing up in Divoox Driver, open the app. '
                              : '¡Hola! Te escribimos de Divoox para ayudarte a completar tu registro en Divoox Driver. ') +
                              mensajes[c.que],
                          )
                        }
                      >
                        WhatsApp
                      </a>
                    </>
                  ) : (
                    <span>{en ? 'No phone on file' : 'Sin teléfono registrado'}</span>
                  )}
                  {alVerificar ? (
                    <button
                      type="button"
                      className="boton secundario"
                      data-testid="tarea-zona-completar"
                      onClick={() => alVerificar(c.id)}
                    >
                      {t.completar}
                    </button>
                  ) : null}
                </div>
                <form
                  className="registro-gestion"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    void mandar('POST', '/datos/agent/zone-tasks/follow-up', {
                      id: c.id,
                      dias: Number(f.get('dias')),
                      motivo: f.get('motivo'),
                    });
                  }}
                >
                  <select name="dias" aria-label={en ? 'Follow-up' : 'Seguimiento'}>
                    <option value="1">{en ? 'Review in 24 hours' : 'Revisar en 24 horas'}</option>
                    <option value="3">{en ? 'Review in 3 days' : 'Revisar en 3 días'}</option>
                    <option value="7">{en ? 'Review in 7 days' : 'Revisar en 7 días'}</option>
                    <option value="0">{en ? 'Mark as handled' : 'Marcar como gestionado'}</option>
                  </select>
                  <select
                    name="motivo"
                    aria-label={en ? 'Reason' : 'Motivo'}
                    required
                    defaultValue=""
                  >
                    <option value="" disabled>
                      {en ? 'Choose a reason' : 'Selecciona el motivo'}
                    </option>
                    <option value="sin_respuesta">{en ? 'No reply' : 'Sin respuesta'}</option>
                    <option value="contactado">{en ? 'Contacted' : 'Contactado'}</option>
                    <option value="desiste">{en ? 'Declined' : 'Desistió'}</option>
                    <option value="otro">{en ? 'Other' : 'Otro'}</option>
                  </select>
                  <button type="submit" className="boton" disabled={enviando}>
                    {en ? 'Save follow-up' : 'Guardar gestión'}
                  </button>
                </form>
                <small>
                  {en
                    ? 'This only hides the task until activity resumes. It does not approve the account.'
                    : 'La tarea vuelve si retoma el registro. Guardar no aprueba la cuenta.'}
                </small>
              </div>
            </li>
          ))}
        </ul>
        {resto > 0 ? <p className="pista">{t.masConductores(resto)}</p> : null}
      </details>
    );
  };
  const comercios = (x: TareasDeZona['tareas'][number]) => {
    const negocios = Array.isArray(x.comercios) ? x.comercios : [];
    const resto = (x.cuantos ?? negocios.length) - negocios.length;
    const pieza = (k: string) => new Map(Object.entries(t.piezas)).get(k) ?? k;
    return (
      <>
        <ul className="conductores-tarea">
          {negocios.map((c) => (
            <li key={c.id} data-testid="tarea-zona-comercio">
              <div>
                <strong>{c.nombre}</strong>
                <span>{c.faltan.length ? t.leFalta(c.faltan.map(pieza)) : t.completo}</span>
                <span className="pista">{t.espera(c.horas)}</span>
              </div>
              {c.telefono ? (
                <a
                  className="boton secundario"
                  href={`tel:${c.telefono}`}
                  data-testid="tarea-zona-llamar"
                >
                  {t.llamar}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
        {resto > 0 ? <p className="pista">{t.masComercios(resto)}</p> : null}
      </>
    );
  };
  // C-GRUPOS-POR-PUBLICO: un formulario por grupo (conductores, clientes, comercios), cada uno aparte.
  const grupoForm = (publico: 'conductores' | 'clientes' | 'comercios') => {
    const campo =
      publico === 'conductores'
        ? 'grupo'
        : publico === 'clientes'
          ? 'grupo_clientes'
          : 'grupo_comercios';
    const grupo =
      campo === 'grupo'
        ? b.valores.grupo
        : campo === 'grupo_clientes'
          ? b.valores.grupo_clientes
          : b.valores.grupo_comercios;
    const sufijo = publico === 'conductores' ? '' : `-${publico}`;
    return (
      <form
        className="grupo-tarea"
        onSubmit={(e) => {
          e.preventDefault();
          void mandar(
            'POST',
            '/datos/agent/zone-tasks/group',
            { url: grupo.trim(), publico },
            campo,
          );
        }}
      >
        <label>
          <span>{t.enlace}</span>
          <input
            type="url"
            inputMode="url"
            autoComplete="off"
            value={grupo}
            placeholder={t.enlaceEjemplo}
            data-testid={`tarea-zona-grupo${sufijo}`}
            onChange={(e) => b.cambiar(campo, e.target.value)}
          />
        </label>
        <button
          type="submit"
          className="boton"
          data-testid={`tarea-zona-guardar-grupo${sufijo}`}
          disabled={enviando || !grupo.trim()}
        >
          {t.guardarGrupo}
        </button>
      </form>
    );
  };
  return (
    <section className="agente-aviso tareas-zona" data-testid="tareas-zona" aria-live="polite">
      <h2>
        <ShieldAlert size={20} aria-hidden="true" />
        {t.titulo(zona)}
      </h2>
      {tareas.map((x) => (
        <div key={x.tipo} className="tarea-zona" data-testid={`tarea-zona-${x.tipo}`}>
          {x.tipo !== 'verificacion_por_completar' && (
            <>
              {' '}
              <p>
                <strong>{t.que[x.tipo](zona)}</strong>
              </p>
              <p className="pista">{t.plazo(x.horas, plazoDe(x))}</p>
            </>
          )}{' '}
          {x.tipo === 'verificacion_por_completar'
            ? verificacion(x)
            : x.tipo === 'comercio_por_aprobar'
              ? comercios(x)
              : x.tipo === 'grupo_sin_cargar'
                ? grupoForm('conductores')
                : x.tipo === 'grupo_clientes_sin_cargar'
                  ? grupoForm('clientes')
                  : x.tipo === 'grupo_comercios_sin_cargar'
                    ? grupoForm('comercios')
                    : panico(x)}
        </div>
      ))}
      {reporte.length ? (
        <div className="reporte-zona" data-testid="reporte-zona">
          <p className="pista">{t.reporte}</p>
          {reporte.map((x) => (
            <div key={x.tipo} className="tarea-zona">
              <p>
                <strong>
                  {!x.cuantos
                    ? t.corto[x.tipo]
                    : x.tipo === 'comercio_por_aprobar'
                      ? t.comerciosCuantos(x.cuantos)
                      : t.cuantos(x.cuantos)}
                </strong>
              </p>
              <p>{x.aCargo.length ? t.aCargo(x.aCargo) : t.sinACargo}</p>
              <p className="pista">{t.plazo(x.horas, plazoDe(x))}</p>
            </div>
          ))}
        </div>
      ) : null}
      {d.contactoPanico?.esMio ? (
        <div className="tarea-zona" data-testid="contacto-zona-mio">
          <p>{t.contactoTu}</p>
          <button
            type="button"
            className="boton secundario"
            disabled={enviando}
            onClick={() => void enviar('DELETE')}
          >
            {t.dejar}
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="error-campo" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

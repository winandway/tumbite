import { useEffect, useState } from 'react';
import {
  ESTADOS_POSTULACION_GERENTE,
  TEXTO_AREA,
  TEXTO_ESTADO_POSTULACION,
  TEXTO_HORARIO,
  TEXTO_INVERSION,
  type EstadoPostulacionGerente,
  type Idioma,
  almacenNavegador,
  enIdioma,
  textoDe,
  textoPerfil,
  textosPerfilCandidato,
  useBorrador,
} from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { AyudaAqui } from './AyudaAqui';
import { Insignia } from './diseno/Insignia';
import type { Tono } from './diseno/estados';
import { pedir } from './api';

/**
 * C-POSTULACION-GERENTE (30 nov 2026): la lista de candidatos a Gerente de Zona en el superadmin, la
 * ficha completa y «Marcar como prueba». Aprobar NO nombra a nadie: el cargo se da desde la ficha de la
 * persona («Hacer Gerente de Zona»).
 *
 * C-CANDIDATO-GERENTE (15 dic 2026): «Candidatos a Gerente de Zona». Llegan de la web y del registro en
 * una ciudad sin servicio o sin Gerente. Camino: nuevo → llamado → entrevista → aprobado o descartado.
 * Filtro por país y ciudad, y la pestaña «Demanda por zona» (dónde se registra gente sin Gerente).
 */
type Postulacion = {
  id: string;
  nombre: string;
  documento: string;
  celular: string;
  correo: string;
  pais: string;
  zona: string;
  tieneLocal: boolean;
  localDireccion: string;
  dedicacion: string;
  experiencia: string;
  horas: string;
  comoConsigue: string;
  conoceLineas: boolean;
  lineasDetalle: string;
  redes: string;
  porque: string;
  idioma: string;
  estado: EstadoPostulacionGerente;
  esPrueba: boolean;
  nota: string;
  creadoEn: string;
  origen?: 'web' | 'registro';
  areas?: string[];
  inversion?: string;
  horarioLlamada?: string;
  // C-CANDIDATO-CAPITAL: el perfil de emprendedor y los correos automáticos que le llegaron.
  capital?: string;
  origenCapital?: string;
  inicio?: string;
  perfil?: Record<string, string> | null;
  correos?: {
    tipo: 'recibida' | 'entrevista' | 'descartada';
    para: string;
    resultado: string;
    enviadoEn: string;
  }[];
};

type Demanda = {
  motivo: 'sin_servicio' | 'sin_gerente';
  pais: string;
  estado: string | null;
  ciudad: string;
  personas: number;
  clientes: number;
  conductores: number;
  negocios: number;
  candidatos: number;
};

const T = {
  es: {
    titulo: 'Candidatos a Gerente de Zona',
    texto:
      'Las personas que quieren ser Gerente de Zona: las que se postularon en divoox.com y las que se registraron en una ciudad sin servicio o sin Gerente. Aprobar no nombra a nadie: el cargo se da desde su ficha en Verificaciones, en Repartidores o en Clientes, con «Hacer Gerente de Zona».',
    todas: 'Todos',
    vacio: 'No hay candidatos aquí.',
    prueba: 'Prueba',
    volver: '← Candidatos a Gerente de Zona',
    vistaCandidatos: 'Candidatos',
    vistaDemanda: 'Demanda por zona',
    filtroPais: 'País',
    filtroZona: 'Ciudad o zona',
    filtrar: 'Filtrar',
    limpiar: 'Limpiar',
    desdeRegistro: 'Desde el registro',
    desdeWeb: 'Desde la web',
    demandaTexto:
      'Cuántas personas se registraron en cada ciudad sin servicio o sin Gerente de Zona, y cuántos candidatos hay ahí. Arriba, donde más conviene buscar Gerente primero. Sin cuentas de prueba.',
    demandaVacia: 'Todavía nadie se registró en una ciudad sin servicio o sin Gerente.',
    colCiudad: 'Ciudad',
    colMotivo: 'Situación',
    colPersonas: 'Personas',
    colClientes: 'Clientes',
    colConductores: 'Conductores',
    colNegocios: 'Negocios',
    colCandidatos: 'Candidatos',
    sinServicio: 'Sin servicio todavía',
    sinGerente: 'Con servicio, sin Gerente',
    verCandidatos: 'Ver candidatos',
    noExiste: 'Esa postulación no existe.',
    campos: {
      documento: 'Cédula o RIF',
      celular: 'Celular',
      correo: 'Correo',
      zona: 'Ciudad o zona',
      local: '¿Local u oficina propia?',
      dedicacion: 'A qué se dedica hoy',
      experiencia: 'Experiencia dirigiendo gente o un negocio',
      horas: 'Horas al día',
      comoConsigue: 'Cómo conseguiría conductores, negocios y clientes',
      lineas: '¿Conoce conductores o líneas de taxi o moto?',
      redes: 'Redes o página de su negocio',
      porque: 'Por qué quiere el cargo',
      recibida: 'Recibida',
      idioma: 'Idioma de la página',
      origen: 'De dónde llegó',
      areas: 'Experiencia',
      inversion: 'Publicidad local',
      horario: 'Mejor horario para llamarlo',
    },
    ordenEspera: 'Más tiempo esperando',
    ordenNuevo: 'Lo más reciente',
    orden: 'Orden',
    capitalCorto: 'Capital',
    sinPerfil: 'Sin perfil de emprendedor (llegó con el formulario anterior).',
    perfilTitulo: 'Perfil de emprendedor',
    correosTitulo: 'Correos al candidato',
    correosVacio: 'Todavía no se le envió ningún correo.',
    correoTipo: {
      recibida: 'Recibimos tu postulación',
      entrevista: 'Invitación a la entrevista',
      descartada: 'Gracias por tu interés (descartado)',
    } as Record<string, string>,
    correoResultado: {
      enviado: 'enviado',
      sin_correo: 'no dejó correo: llámalo',
      fallo: 'no salió: escríbele a mano',
    } as Record<string, string>,
    confirmarCorreo: (estado: string, correo: string) =>
      `Al pasar a «${estado}» le llega un correo a ${correo}. ¿Seguimos?`,
    horas: {
      '1-2': '1 a 2 horas',
      '3-4': '3 a 4 horas',
      '5-6': '5 a 6 horas',
      completo: 'Tiempo completo',
    } as Record<string, string>,
    si: 'Sí',
    no: 'No',
    nota: 'Nota interna',
    guardarNota: 'Guardar la nota',
    cambiarA: 'Pasar a',
    marcarPrueba: 'Marcar como prueba',
    quitarPrueba: 'Quitar la marca de prueba',
    guardado: 'Guardado.',
    aprobarAviso:
      'Aprobada: ahora conversa con la persona. Para darle el cargo, abre su ficha en Verificaciones, en Repartidores o en Clientes y toca «Hacer Gerente de Zona». Si todavía no tiene cuenta, que se registre primero en Divoox Driver.',
    espanol: 'Español',
    ingles: 'Inglés',
  },
  en: {
    titulo: 'Zone Manager candidates',
    texto:
      'People who want to be a Zone Manager: those who applied on divoox.com and those who signed up in a city without service or without a Zone Manager. Approving doesn’t appoint anyone: the role is given from their file in Verifications, Drivers or Customers, with “Make Zone Manager.”',
    todas: 'All',
    vacio: 'No candidates here.',
    prueba: 'Test',
    volver: '← Zone Manager candidates',
    vistaCandidatos: 'Candidates',
    vistaDemanda: 'Demand by area',
    filtroPais: 'Country',
    filtroZona: 'City or area',
    filtrar: 'Filter',
    limpiar: 'Clear',
    desdeRegistro: 'From sign-up',
    desdeWeb: 'From the website',
    demandaTexto:
      'How many people signed up in each city without service or without a Zone Manager, and how many candidates there are. Top rows are where to look for a Zone Manager first. Test accounts excluded.',
    demandaVacia: 'Nobody has signed up in a city without service or without a Zone Manager yet.',
    colCiudad: 'City',
    colMotivo: 'Status',
    colPersonas: 'People',
    colClientes: 'Customers',
    colConductores: 'Drivers',
    colNegocios: 'Businesses',
    colCandidatos: 'Candidates',
    sinServicio: 'No service yet',
    sinGerente: 'Service, no Zone Manager',
    verCandidatos: 'See candidates',
    noExiste: 'That application doesn’t exist.',
    campos: {
      documento: 'National ID or tax ID',
      celular: 'Mobile',
      correo: 'Email',
      zona: 'City or area',
      local: 'Own shop or office?',
      dedicacion: 'What they do today',
      experiencia: 'Experience leading people or a business',
      horas: 'Hours a day',
      comoConsigue: 'How they would bring in drivers, businesses and customers',
      lineas: 'Knows drivers or taxi or motorcycle groups?',
      redes: 'Social media or website',
      porque: 'Why they want the role',
      recibida: 'Received',
      idioma: 'Page language',
      origen: 'Came from',
      areas: 'Experience',
      inversion: 'Local advertising',
      horario: 'Best time to call',
    },
    ordenEspera: 'Waiting longest',
    ordenNuevo: 'Most recent',
    orden: 'Order',
    capitalCorto: 'Capital',
    sinPerfil: 'No entrepreneur profile (sent with the previous form).',
    perfilTitulo: 'Entrepreneur profile',
    correosTitulo: 'Emails to the candidate',
    correosVacio: 'No email has been sent yet.',
    correoTipo: {
      recibida: 'We received your application',
      entrevista: 'Interview invitation',
      descartada: 'Thank you for your interest (declined)',
    } as Record<string, string>,
    correoResultado: {
      enviado: 'sent',
      sin_correo: 'no email left: call them',
      fallo: 'didn’t go out: write to them by hand',
    } as Record<string, string>,
    confirmarCorreo: (estado: string, correo: string) =>
      `Moving to “${estado}” sends an email to ${correo}. Continue?`,
    horas: {
      '1-2': '1 to 2 hours',
      '3-4': '3 to 4 hours',
      '5-6': '5 to 6 hours',
      completo: 'Full time',
    } as Record<string, string>,
    si: 'Yes',
    no: 'No',
    nota: 'Internal note',
    guardarNota: 'Save note',
    cambiarA: 'Move to',
    marcarPrueba: 'Mark as test',
    quitarPrueba: 'Remove test mark',
    guardado: 'Saved.',
    aprobarAviso:
      'Approved: now talk to the person. To give them the role, open their file in Verifications, Drivers or Customers and tap “Make Zone Manager.” If they don’t have an account yet, they sign up in Divoox Driver first.',
    espanol: 'Spanish',
    ingles: 'English',
  },
};

const fecha = (iso: string, idioma: Idioma) =>
  new Date(`${iso.replace(' ', 'T')}Z`).toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

export function SuperPostulacionesGerente({
  base,
  idioma,
  id,
}: {
  base: string;
  idioma: Idioma;
  id: string | null;
}) {
  return id ? (
    <FichaPostulacion base={base} idioma={idioma} id={id} />
  ) : (
    <ListaPostulaciones base={base} idioma={idioma} />
  );
}

/** C-PANEL-DISENO: nueva y en revisión esperan al equipo (ámbar); aprobada verde; rechazada roja. */
const TONO: Record<EstadoPostulacionGerente, Tono> = {
  nueva: 'pendiente',
  en_revision: 'pendiente',
  entrevista: 'pendiente',
  aprobada: 'hecho',
  rechazada: 'problema',
};
const tonoDe = (e: EstadoPostulacionGerente) => new Map(Object.entries(TONO)).get(e) ?? 'apagado';

/** El nombre de un estado o de unas horas, sin leer claves sueltas de un objeto. */
const nombreDe = (tabla: Record<string, string>, clave: string) =>
  new Map(Object.entries(tabla)).get(clave) ?? clave;

/** El nombre de un estado en el idioma del panel (Nuevo, Llamado, Entrevista, Aprobado, Descartado). */
const estadoDe = (e: string, idioma: Idioma) => textoDe(TEXTO_ESTADO_POSTULACION, e, idioma);

function ListaPostulaciones({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const busqueda = new URLSearchParams(window.location.search);
  const [vista, setVista] = useState(
    busqueda.get('vista') === 'demanda' ? 'demanda' : 'candidatos',
  );
  const [estado, setEstado] = useState(busqueda.get('estado') ?? 'nueva');
  const [pais, setPais] = useState(busqueda.get('pais') ?? '');
  const [zona, setZona] = useState(busqueda.get('zona') ?? '');
  const [filtro, setFiltro] = useState({ pais, zona });
  // C-CANDIDATO-CAPITAL: por defecto arriba va quien lleva más tiempo esperando.
  const [orden, setOrden] = useState(busqueda.get('orden') === 'nuevo' ? 'nuevo' : 'espera');
  const [lista, setLista] = useState<Postulacion[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (vista !== 'candidatos') return;
    let vivo = true;
    const q = new URLSearchParams();
    if (estado) q.set('estado', estado);
    if (filtro.pais) q.set('pais', filtro.pais);
    if (filtro.zona) q.set('zona', filtro.zona);
    if (orden === 'nuevo') q.set('orden', 'nuevo');
    const cola = q.toString();
    pedir<{ postulaciones: Postulacion[] }>(
      'GET',
      `/datos/admin/postulaciones-gerente${cola ? `?${cola}` : ''}`,
    )
      .then((r) => vivo && setLista(r.postulaciones))
      .catch((e: unknown) => vivo && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      vivo = false;
    };
  }, [estado, filtro, vista, orden]);
  return (
    <section className="super">
      <h1>
        {t.titulo}
        <AyudaAqui guia="zone-manager-applications" idioma={idioma} />
      </h1>
      <p>{t.texto}</p>
      <div className="super-filtros" role="tablist">
        {(['candidatos', 'demanda'] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={vista === v}
            className={vista === v ? 'activa' : undefined}
            onClick={() => setVista(v)}
          >
            {v === 'candidatos' ? t.vistaCandidatos : t.vistaDemanda}
          </button>
        ))}
      </div>
      {vista === 'demanda' ? (
        <DemandaPorZona
          idioma={idioma}
          verCiudad={(c, p) => {
            setPais(p);
            setZona(c);
            setFiltro({ pais: p, zona: c });
            setEstado('');
            setLista(null);
            setVista('candidatos');
          }}
        />
      ) : (
        <>
          <form
            className="fila-botones"
            onSubmit={(e) => {
              e.preventDefault();
              setLista(null);
              setFiltro({ pais: pais.trim(), zona: zona.trim() });
            }}
          >
            <label>
              {t.filtroPais}{' '}
              <input value={pais} onChange={(e) => setPais(e.target.value)} maxLength={80} />
            </label>
            <label>
              {t.filtroZona}{' '}
              <input value={zona} onChange={(e) => setZona(e.target.value)} maxLength={120} />
            </label>
            <button type="submit" className="boton">
              {t.filtrar}
            </button>
            <label>
              {t.orden}{' '}
              <select
                value={orden}
                data-testid="orden-candidatos"
                onChange={(e) => {
                  setLista(null);
                  setOrden(e.target.value);
                }}
              >
                <option value="espera">{t.ordenEspera}</option>
                <option value="nuevo">{t.ordenNuevo}</option>
              </select>
            </label>
            {filtro.pais || filtro.zona ? (
              <button
                type="button"
                className="boton secundario"
                onClick={() => {
                  setPais('');
                  setZona('');
                  setLista(null);
                  setFiltro({ pais: '', zona: '' });
                }}
              >
                {t.limpiar}
              </button>
            ) : null}
          </form>
          <div className="super-filtros" role="tablist">
            {[...ESTADOS_POSTULACION_GERENTE, ''].map((v) => (
              <button
                key={v || 'todas'}
                type="button"
                role="tab"
                aria-selected={estado === v}
                className={estado === v ? 'activa' : undefined}
                onClick={() => {
                  setLista(null);
                  setEstado(v);
                }}
              >
                {v ? estadoDe(v, idioma) : t.todas}
              </button>
            ))}
          </div>
          {error ? (
            <p className="error-general" role="alert">
              {error}
            </p>
          ) : lista === null ? (
            <p role="status">…</p>
          ) : lista.length === 0 ? (
            <p>{t.vacio}</p>
          ) : (
            <ul className="super-bandeja" data-testid="postulaciones-gerente">
              {lista.map((p) => (
                <li key={p.id}>
                  <Enlace a={`${base}/zone-manager-applications/${p.id}`}>
                    <Insignia tono={tonoDe(p.estado)}>{estadoDe(p.estado, idioma)}</Insignia>{' '}
                    {p.esPrueba ? <span className="insignia">{t.prueba}</span> : null}{' '}
                    <strong>{p.nombre}</strong> · {p.zona}, {p.pais}
                    {p.capital ? (
                      <span className="candidato-etiquetas" data-testid="candidato-etiquetas">
                        <span className="insignia">
                          {t.capitalCorto}: {textoPerfil('capital', p.capital, idioma)}
                        </span>{' '}
                        <span className="insignia">
                          {textoPerfil('origenCapital', p.origenCapital ?? '', idioma)}
                        </span>{' '}
                        <span className="insignia">
                          {textoPerfil('inicio', p.inicio ?? '', idioma)}
                        </span>
                      </span>
                    ) : null}
                    <small>
                      {fecha(p.creadoEn, idioma)} ·{' '}
                      {p.origen === 'registro' ? t.desdeRegistro : t.desdeWeb}
                      {p.dedicacion ? ` · ${p.dedicacion.slice(0, 100)}` : ''}
                    </small>
                  </Enlace>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/** C-CANDIDATO-GERENTE: dónde se registra gente sin servicio o sin Gerente, de más a menos. */
function DemandaPorZona({
  idioma,
  verCiudad,
}: {
  idioma: Idioma;
  verCiudad: (ciudad: string, pais: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const [zonas, setZonas] = useState<Demanda[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<{ zonas: Demanda[] }>('GET', '/datos/admin/postulaciones-gerente/demanda')
      .then((r) => vivo && setZonas(r.zonas))
      .catch((e: unknown) => vivo && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      vivo = false;
    };
  }, []);
  if (error)
    return (
      <p className="error-general" role="alert">
        {error}
      </p>
    );
  if (!zonas) return <p role="status">…</p>;
  return (
    <>
      <p>{t.demandaTexto}</p>
      {zonas.length === 0 ? (
        <p>{t.demandaVacia}</p>
      ) : (
        <table className="tabla" data-testid="demanda-por-zona">
          <thead>
            <tr>
              <th>{t.colCiudad}</th>
              <th>{t.colMotivo}</th>
              <th>{t.colPersonas}</th>
              <th>{t.colClientes}</th>
              <th>{t.colConductores}</th>
              <th>{t.colNegocios}</th>
              <th>{t.colCandidatos}</th>
            </tr>
          </thead>
          <tbody>
            {zonas.map((z) => (
              <tr key={`${z.motivo}-${z.pais}-${z.estado ?? ''}-${z.ciudad}`}>
                <td>
                  <strong>{z.ciudad}</strong>
                  <small style={{ display: 'block' }}>
                    {[z.estado, z.pais].filter(Boolean).join(', ')}
                  </small>
                </td>
                <td>
                  <Insignia tono={z.motivo === 'sin_servicio' ? 'apagado' : 'pendiente'}>
                    {z.motivo === 'sin_servicio' ? t.sinServicio : t.sinGerente}
                  </Insignia>
                </td>
                <td>{z.personas}</td>
                <td>{z.clientes}</td>
                <td>{z.conductores}</td>
                <td>{z.negocios}</td>
                <td>
                  {z.candidatos > 0 ? (
                    <button
                      type="button"
                      className="boton secundario"
                      onClick={() => verCiudad(z.ciudad, z.pais)}
                    >
                      {z.candidatos} · {t.verCandidatos}
                    </button>
                  ) : (
                    0
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function FichaPostulacion({ base, idioma, id }: { base: string; idioma: Idioma; id: string }) {
  const t = enIdioma(T, idioma);
  const [p, setP] = useState<Postulacion | null>(null);
  const [error, setError] = useState('');
  // C-BORRADOR-TODOS: la nota interna a medio escribir no se pierde al salir de la ficha.
  const b = useBorrador({
    formulario: `super-postulacion-gerente-nota-${id}`,
    inicial: { nota: '' },
    almacen: almacenNavegador,
  });
  const nota = b.valores.nota;
  const { cargar: cargarNota, cargarBase: baseNota } = b;
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    pedir<{ postulacion: Postulacion }>('GET', `/datos/admin/postulaciones-gerente/${id}`)
      .then((r) => {
        setP(r.postulacion);
        baseNota({ nota: r.postulacion.nota });
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [id, baseNota]);

  async function guardar(cambio: Partial<{ estado: string; esPrueba: boolean; nota: string }>) {
    // C-CANDIDATO-CAPITAL: «Entrevista» y «Descartado» le mandan un correo a la persona (una sola
    // vez). Se confirma antes, para que un toque sin querer no le escriba.
    const ya = new Set((p?.correos ?? []).map((x) => x.tipo));
    const tipo =
      cambio.estado === 'entrevista'
        ? 'entrevista'
        : cambio.estado === 'rechazada'
          ? 'descartada'
          : null;
    if (
      tipo &&
      !ya.has(tipo) &&
      p?.correo &&
      !window.confirm(t.confirmarCorreo(estadoDe(cambio.estado ?? '', idioma), p.correo))
    )
      return;
    setOcupado(true);
    setAviso('');
    setError('');
    try {
      const r = await pedir<{ postulacion: Postulacion }>(
        'PUT',
        `/datos/admin/postulaciones-gerente/${id}`,
        cambio,
      );
      setP(r.postulacion);
      // La nota quedó guardada en el servidor: el borrador se borra.
      if (cambio.nota !== undefined) cargarNota({ nota: r.postulacion.nota });
      setAviso(cambio.estado === 'aprobada' ? t.aprobarAviso : t.guardado);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  const volver = (
    <Enlace a={`${base}/zone-manager-applications`} className="docs-volver">
      {t.volver}
    </Enlace>
  );
  if (error && !p)
    return (
      <section className="super">
        {volver}
        <p className="error-general" role="alert">
          {error}
        </p>
      </section>
    );
  if (!p)
    return (
      <section className="super">
        <p role="status">…</p>
      </section>
    );
  const c = t.campos;
  const deRegistro = p.origen === 'registro';
  const filas: [string, string][] = [
    [c.origen, deRegistro ? t.desdeRegistro : t.desdeWeb],
    ...(deRegistro ? [] : ([[c.documento, p.documento]] as [string, string][])),
    [c.celular, p.celular || '—'],
    [c.correo, p.correo || '—'],
    [c.zona, `${p.zona}, ${p.pais}`],
    ...(deRegistro
      ? ([
          [c.areas, (p.areas ?? []).map((a) => textoDe(TEXTO_AREA, a, idioma)).join(', ')],
          [c.inversion, textoDe(TEXTO_INVERSION, p.inversion ?? '', idioma)],
          [c.horario, textoDe(TEXTO_HORARIO, p.horarioLlamada ?? '', idioma)],
        ] as [string, string][])
      : ([
          [c.local, p.tieneLocal ? `${t.si} · ${p.localDireccion}` : t.no],
          [c.dedicacion, p.dedicacion],
        ] as [string, string][])),
    [c.horas, nombreDe(t.horas, p.horas)],
    [c.lineas, p.conoceLineas ? `${t.si}${p.lineasDetalle ? ` · ${p.lineasDetalle}` : ''}` : t.no],
    ...(deRegistro ? [] : ([[c.redes, p.redes || '—']] as [string, string][])),
    [c.idioma, p.idioma === 'en' ? t.ingles : t.espanol],
    [c.recibida, fecha(p.creadoEn, idioma)],
  ];
  const pt = textosPerfilCandidato(idioma);
  const pf = p.perfil ?? null;
  const siNo = (x: string | undefined) => (x === 'si' ? t.si : t.no);
  const perfilFilas: [string, string][] = pf
    ? [
        [pt.capital, textoPerfil('capital', p.capital ?? '', idioma)],
        [pt.origenCapital, textoPerfil('origenCapital', p.origenCapital ?? '', idioma)],
        [pt.inicio, textoPerfil('inicio', p.inicio ?? '', idioma)],
        [pt.residencia, textoPerfil('residencia', pf.residencia ?? '', idioma)],
        [pt.ocupacion, textoPerfil('ocupacion', pf.ocupacion ?? '', idioma)],
        [pt.equipo, textoPerfil('equipo', pf.equipo ?? '', idioma)],
        [pt.negocio, `${siNo(pf.negocio)}${pf.negocioCual ? ` · ${pf.negocioCual}` : ''}`],
        [pt.comercios, textoPerfil('comercios', pf.comercios ?? '', idioma)],
        [pt.punto, siNo(pf.punto)],
        [pt.vehiculo, siNo(pf.vehiculo)],
      ]
    : [];
  const largos: [string, string][] = (
    [
      [c.experiencia, deRegistro ? '' : p.experiencia],
      [c.comoConsigue, p.comoConsigue],
      [c.porque, p.porque],
    ] as [string, string][]
  ).filter(([, v]) => v);
  return (
    <section className="super ficha-postulacion" data-testid="ficha-postulacion">
      {volver}
      <h1>
        {p.nombre} <Insignia tono={tonoDe(p.estado)}>{estadoDe(p.estado, idioma)}</Insignia>{' '}
        {p.esPrueba ? <span className="insignia">{t.prueba}</span> : null}
        <AyudaAqui guia="zone-manager-applications" idioma={idioma} />
      </h1>
      <dl className="ficha-datos">
        {filas.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h2>{t.perfilTitulo}</h2>
      {pf ? (
        <dl className="ficha-datos" data-testid="ficha-perfil">
          {perfilFilas.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>{t.sinPerfil}</p>
      )}
      {largos.map(([k, v]) => (
        <div key={k} className="ficha-postulacion-texto">
          <h2>{k}</h2>
          <p>{v}</p>
        </div>
      ))}
      <h2>{t.correosTitulo}</h2>
      {(p.correos ?? []).length ? (
        <ul className="ficha-correos" data-testid="ficha-correos">
          {(p.correos ?? []).map((x) => (
            <li key={x.tipo}>
              <strong>{nombreDe(t.correoTipo, x.tipo)}</strong> ·{' '}
              {nombreDe(t.correoResultado, x.resultado)} · {fecha(x.enviadoEn, idioma)}
            </li>
          ))}
        </ul>
      ) : (
        <p>{t.correosVacio}</p>
      )}
      <div className="fila-botones">
        <span>{t.cambiarA}:</span>
        {ESTADOS_POSTULACION_GERENTE.filter((e) => e !== p.estado).map((e) => (
          <button
            key={e}
            type="button"
            className={e === 'rechazada' ? 'boton secundario' : 'boton'}
            disabled={ocupado}
            onClick={() => void guardar({ estado: e })}
          >
            {estadoDe(e, idioma)}
          </button>
        ))}
      </div>
      <div className="campo">
        <label htmlFor="nota-postulacion">{t.nota}</label>
        <textarea
          id="nota-postulacion"
          rows={3}
          value={nota}
          onChange={(e) => b.setValores({ nota: e.target.value })}
        />
      </div>
      <div className="fila-botones">
        <button
          type="button"
          className="boton secundario"
          disabled={ocupado || nota === p.nota}
          onClick={() => void guardar({ nota })}
        >
          {t.guardarNota}
        </button>
        <button
          type="button"
          className="boton secundario"
          disabled={ocupado}
          onClick={() => void guardar({ esPrueba: !p.esPrueba })}
        >
          {p.esPrueba ? t.quitarPrueba : t.marcarPrueba}
        </button>
      </div>
      {aviso ? (
        <p className="ok" role="status">
          {aviso}
        </p>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

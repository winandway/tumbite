import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BOTONES_AVISO_GENERAL,
  type BotonAvisoGeneral,
  ErrorApi,
  type Idioma,
  LARGO_AVISO_GENERAL,
  TOPE_AVISOS_GENERALES_DIA,
  UMBRAL_CONFIRMAR_AVISO,
  almacenNavegador,
  enIdioma,
  fechaHoraLocal,
  resumenParaCelular,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { MenuTresPuntos } from './MenuTresPuntos';
import { Dialogo } from './SuperRezagados';
import { BotonCamara } from './camara';
import { mensajeDeFoto, reducirFoto } from './SubirFoto';
import { api, pedir as pedirSuper } from './api';
import { pedir as pedirGerente, subirFotoAgente } from '../agente/zonaPanel';
import './avisosConductores.css';

/**
 * C-AVISOS-GENERALES (13 dic 2026, Richard por Gerencia: «programar las notificaciones generales para
 * todos los conductores de todo lo que se haga») — todos los países. «Avisos a conductores»: se escribe
 * el aviso en español y en inglés, se elige a quién, se ve como llega, se guarda como borrador y se
 * manda ahora o programado a la hora de la ciudad, confirmando el número de conductores. Debajo, los
 * borradores (los del tren dicen de dónde salieron), lo programado y el historial con sus cifras.
 * La misma pantalla sirve al Gerente de Zona (`modo="gerente"`), solo para su ciudad.
 */
export type ModoAvisos = 'super' | 'gerente';

type Zona = { id: string; nombre: string; pais: string; zonaHoraria: string };
type Cifras = {
  destinatarios: number;
  enviados: number;
  llegaron: number;
  abrieron: number;
  fallidos: number;
  soloBandeja: number;
  pendientes: number;
};
type Aviso = {
  id: string;
  estado: 'borrador' | 'programado' | 'enviando' | 'enviado' | 'cancelado';
  origen: 'panel' | 'gerente' | 'tren';
  desde: string | null;
  tituloEs: string;
  cuerpoEs: string;
  tituloEn: string;
  cuerpoEn: string;
  imagen: string;
  boton: string;
  urgente: boolean;
  pais: string;
  zonaId: string;
  versionOp: '' | 'menor' | 'desde';
  version: string;
  programadoLocal: string | null;
  zonaHoraria: string;
  creadoEn: string;
  enviadoEn: string | null;
  cifras: Cifras | null;
};
type Datos = { avisos: Aviso[]; zonas: Zona[]; paises: string[]; soloSuCiudad: boolean };
type Alcance = { conductores: number; conCelular: number; celulares: number };
type Formulario = {
  editando: string;
  tituloEs: string;
  cuerpoEs: string;
  tituloEn: string;
  cuerpoEn: string;
  imagen: string;
  boton: string;
  urgente: boolean;
  pais: string;
  zonaId: string;
  versionOp: '' | 'menor' | 'desde';
  version: string;
};

const VACIO: Formulario = {
  editando: '',
  tituloEs: '',
  cuerpoEs: '',
  tituloEn: '',
  cuerpoEn: '',
  imagen: '',
  boton: '',
  urgente: false,
  pais: '',
  zonaId: '',
  versionOp: '',
  version: '',
};

const PAISES: Record<string, { es: string; en: string }> = {
  VE: { es: 'Venezuela', en: 'Venezuela' },
  US: { es: 'Estados Unidos', en: 'United States' },
  CO: { es: 'Colombia', en: 'Colombia' },
  PE: { es: 'Perú', en: 'Peru' },
};

const T = {
  es: {
    titulo: 'Avisos a conductores',
    ayuda: `Escribe una novedad para los conductores. Les llega al celular y queda guardada en «Avisos» de Divoox Driver. Para no molestar, cada conductor recibe como mucho ${TOPE_AVISOS_GENERALES_DIA} avisos al celular en 24 horas; el que pase de ahí lo ve igual en «Avisos».`,
    ayudaGerente:
      'Escribe un aviso para los conductores de tu ciudad. Les llega al celular y queda guardado en «Avisos» de Divoox Driver.',
    escribir: 'Escribir un aviso',
    editando: 'Editando el borrador',
    nuevo: 'Escribir uno nuevo',
    tituloEs: 'Título en español',
    cuerpoEs: 'Mensaje en español',
    tituloEn: 'Title in English',
    cuerpoEn: 'Message in English',
    limite: (usados: number, max: number) => `${usados} de ${max}`,
    aQuien: 'A quién le llega',
    pais: 'País',
    todosPaises: 'Todos los países',
    ciudad: 'Ciudad',
    todasCiudades: 'Todas las ciudades',
    soloTuCiudad: (c: string) => `Solo los conductores de ${c}.`,
    version: 'Versión de Divoox Driver',
    cualquiera: 'Cualquier versión',
    menor: 'Más vieja que',
    desde: 'Esta o más nueva',
    numeroVersion: 'Número de versión',
    imagen: 'Imagen (opcional)',
    agregarImagen: 'Agregar imagen',
    quitarImagen: 'Quitar imagen',
    subiendo: 'Subiendo…',
    boton: 'Botón (opcional)',
    sinBoton: 'Sin botón',
    urgente: 'Urgente',
    urgenteAyuda:
      'Sale al celular aunque el conductor ya haya recibido dos avisos hoy. Úsalo solo para algo que no puede esperar.',
    alcance: (a: Alcance) =>
      `${a.conductores} ${a.conductores === 1 ? 'conductor' : 'conductores'} · ${a.conCelular} con avisos activos en el celular`,
    contando: 'Contando…',
    previo: 'Así le llega',
    enCelular: 'En el celular',
    enAvisos: 'En «Avisos» de Divoox Driver',
    ahora: 'ahora',
    guardar: 'Guardar borrador',
    guardarYEnviar: 'Guardar y enviar…',
    guardado: 'Borrador guardado. Todavía no salió: mándalo cuando quieras.',
    borradores: 'Borradores',
    sinBorradores: 'No hay borradores.',
    delTren: (d: string) => `Novedad del tren · ${d}`,
    programados: 'Programados',
    historial: 'Enviados',
    sinHistorial: 'Todavía no se mandó ningún aviso.',
    opciones: 'Opciones',
    editar: 'Editar',
    descartar: 'Descartar',
    enviar: 'Enviar…',
    cancelar: 'Cancelar el envío',
    cancelado: 'Se canceló el envío. Quedó como borrador.',
    programadoPara: (f: string) => `Sale el ${f} (hora de la ciudad)`,
    saliendo: 'Saliendo por tandas…',
    cifra: {
      destinatarios: 'Conductores',
      enviados: 'Salieron al celular',
      llegaron: 'Llegaron',
      abrieron: 'Lo abrieron',
      fallidos: 'Fallidos',
      soloBandeja: 'Solo en «Avisos»',
      pendientes: 'Por salir',
    },
    llegaronAyuda: 'La entrega se confirma unos 15 minutos después de salir.',
    dialogoTitulo: 'Enviar el aviso',
    cuando: 'Cuándo',
    ya: 'Ahora',
    programar: 'Programar',
    fechaHora: 'Fecha y hora',
    horaDe: 'En la hora de',
    horaCiudad: (c: string) => `Hora de ${c}.`,
    confirmarMuchos: (n: number) =>
      `Le va a llegar a ${n.toLocaleString('es-US')} conductores. Para confirmar, escribe el número ${n.toLocaleString('es-US')}.`,
    confirmarPocos: (n: number) =>
      `Le va a llegar a ${n} ${n === 1 ? 'conductor' : 'conductores'}. ¿Lo mandamos?`,
    numero: 'Número de conductores',
    siEnviar: 'Sí, enviarlo',
    siProgramar: 'Sí, programarlo',
    volver: 'Volver',
    enviado: (n: number) => `Listo: el aviso está saliendo a ${n} conductores.`,
    programado: 'Listo: el aviso quedó programado.',
    aTodos: 'Todos los conductores',
    deVersion: (op: string, v: string) =>
      op === 'menor' ? `con versión anterior a ${v}` : `con versión ${v} o más nueva`,
    urgenteMarca: 'Urgente',
  },
  en: {
    titulo: 'Driver notices',
    ayuda: `Write an update for drivers. It reaches their phone and stays in “Inbox” in Divoox Driver. To avoid bothering them, each driver gets at most ${TOPE_AVISOS_GENERALES_DIA} notices on the phone in 24 hours; anything past that still shows in “Inbox”.`,
    ayudaGerente:
      'Write a notice for the drivers in your city. It reaches their phone and stays in “Inbox” in Divoox Driver.',
    escribir: 'Write a notice',
    editando: 'Editing the draft',
    nuevo: 'Write a new one',
    tituloEs: 'Título en español',
    cuerpoEs: 'Mensaje en español',
    tituloEn: 'Title in English',
    cuerpoEn: 'Message in English',
    limite: (usados: number, max: number) => `${usados} of ${max}`,
    aQuien: 'Who gets it',
    pais: 'Country',
    todosPaises: 'All countries',
    ciudad: 'City',
    todasCiudades: 'All cities',
    soloTuCiudad: (c: string) => `Only drivers in ${c}.`,
    version: 'Divoox Driver version',
    cualquiera: 'Any version',
    menor: 'Older than',
    desde: 'This one or newer',
    numeroVersion: 'Version number',
    imagen: 'Image (optional)',
    agregarImagen: 'Add image',
    quitarImagen: 'Remove image',
    subiendo: 'Uploading…',
    boton: 'Button (optional)',
    sinBoton: 'No button',
    urgente: 'Urgent',
    urgenteAyuda:
      'Goes to the phone even if the driver already got two notices today. Use it only for something that cannot wait.',
    alcance: (a: Alcance) =>
      `${a.conductores} ${a.conductores === 1 ? 'driver' : 'drivers'} · ${a.conCelular} with notifications on`,
    contando: 'Counting…',
    previo: 'How it looks',
    enCelular: 'On the phone',
    enAvisos: 'In “Inbox” in Divoox Driver',
    ahora: 'now',
    guardar: 'Save draft',
    guardarYEnviar: 'Save and send…',
    guardado: 'Draft saved. It has not gone out yet: send it whenever you want.',
    borradores: 'Drafts',
    sinBorradores: 'No drafts.',
    delTren: (d: string) => `Release update · ${d}`,
    programados: 'Scheduled',
    historial: 'Sent',
    sinHistorial: 'No notice has been sent yet.',
    opciones: 'Options',
    editar: 'Edit',
    descartar: 'Discard',
    enviar: 'Send…',
    cancelar: 'Cancel sending',
    cancelado: 'Sending was canceled. It is a draft again.',
    programadoPara: (f: string) => `Goes out on ${f} (city time)`,
    saliendo: 'Going out in batches…',
    cifra: {
      destinatarios: 'Drivers',
      enviados: 'Sent to phone',
      llegaron: 'Delivered',
      abrieron: 'Opened',
      fallidos: 'Failed',
      soloBandeja: 'Only in “Inbox”',
      pendientes: 'To go',
    },
    llegaronAyuda: 'Delivery is confirmed about 15 minutes after sending.',
    dialogoTitulo: 'Send the notice',
    cuando: 'When',
    ya: 'Now',
    programar: 'Schedule',
    fechaHora: 'Date and time',
    horaDe: 'In the time of',
    horaCiudad: (c: string) => `${c} time.`,
    confirmarMuchos: (n: number) =>
      `It will reach ${n.toLocaleString('en-US')} drivers. To confirm, type the number ${n.toLocaleString('en-US')}.`,
    confirmarPocos: (n: number) => `It will reach ${n} ${n === 1 ? 'driver' : 'drivers'}. Send it?`,
    numero: 'Number of drivers',
    siEnviar: 'Yes, send it',
    siProgramar: 'Yes, schedule it',
    volver: 'Back',
    enviado: (n: number) => `Done: the notice is going out to ${n} drivers.`,
    programado: 'Done: the notice is scheduled.',
    aTodos: 'All drivers',
    deVersion: (op: string, v: string) =>
      op === 'menor' ? `on a version older than ${v}` : `on version ${v} or newer`,
    urgenteMarca: 'Urgent',
  },
};

type Textos = (typeof T)['es'];

export function AvisosConductores({
  idioma,
  modo = 'super',
}: {
  idioma: Idioma;
  modo?: ModoAvisos;
}) {
  const t = enIdioma(T, idioma);
  const raiz =
    modo === 'gerente' ? '/datos/agent/driver-notices' : '/datos/admin/avisos-conductores';
  const pedir = modo === 'gerente' ? pedirGerente : pedirSuper;
  const ruta = useCallback(
    (sufijo: string, gerente: string) => `${raiz}${modo === 'gerente' ? gerente : sufijo}`,
    [raiz, modo],
  );
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [alcance, setAlcance] = useState<Alcance | null>(null);
  const [vistaIdioma, setVistaIdioma] = useState<Idioma>(idioma);
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [porEnviar, setPorEnviar] = useState<Aviso | null>(null);

  const b = useBorrador<Formulario>({
    formulario: `avisos-conductores-${modo}`,
    cuenta: modo === 'gerente' ? 'gerente' : 'superadmin',
    inicial: VACIO,
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const cambiar = <K extends keyof Formulario>(campo: K, valor: Formulario[K]) => {
    setOk('');
    setError('');
    b.cambiar(campo, valor);
  };

  const cargar = useCallback(() => {
    pedir<Datos>('GET', raiz)
      .then(setDatos)
      .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)));
  }, [pedir, raiz]);
  useEffect(cargar, [cargar]);

  // Cuántos conductores alcanza lo elegido (se vuelve a contar al cambiar el filtro).
  useEffect(() => {
    let vivo = true;
    const q = new URLSearchParams({
      pais: v.pais,
      zona: v.zonaId,
      versionOp: v.versionOp,
      version: v.version,
    });
    const reloj = setTimeout(() => {
      setAlcance(null);
      pedir<Alcance>('GET', `${ruta('/alcance', '/reach')}?${q}`)
        .then((a) => vivo && setAlcance(a))
        .catch(() => undefined);
    }, 300);
    return () => {
      vivo = false;
      clearTimeout(reloj);
    };
  }, [pedir, ruta, v.pais, v.zonaId, v.versionOp, v.version]);

  const zonasDelPais = useMemo(
    () => (datos?.zonas ?? []).filter((z) => !v.pais || z.pais === v.pais),
    [datos, v.pais],
  );
  const nombreZona = (id: string) => datos?.zonas.find((z) => z.id === id)?.nombre ?? '';
  const suCiudad = datos?.soloSuCiudad ? (datos.zonas[0]?.nombre ?? '') : '';

  function cuerpo() {
    return {
      tituloEs: v.tituloEs,
      cuerpoEs: v.cuerpoEs,
      tituloEn: v.tituloEn,
      cuerpoEn: v.cuerpoEn,
      imagen: v.imagen,
      boton: v.boton,
      urgente: modo === 'gerente' ? false : v.urgente,
      pais: v.pais,
      zonaId: v.zonaId,
      versionOp: v.versionOp,
      version: v.versionOp ? v.version.trim() : '',
    };
  }

  async function guardar(yEnviar: boolean) {
    setError('');
    setOk('');
    setGuardando(true);
    try {
      const r = v.editando
        ? await pedir<{ id: string }>('PUT', `${raiz}/${v.editando}`, cuerpo())
        : await pedir<{ id: string }>('POST', raiz, cuerpo());
      await b.limpiar();
      b.setValores(VACIO);
      const nuevos = await pedir<Datos>('GET', raiz);
      setDatos(nuevos);
      const guardado = nuevos.avisos.find((a) => a.id === r.id) ?? null;
      if (yEnviar && guardado) setPorEnviar(guardado);
      else setOk(t.guardado);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setGuardando(false);
    }
  }

  function editar(a: Aviso) {
    setOk('');
    setError('');
    b.setValores({
      editando: a.id,
      tituloEs: a.tituloEs,
      cuerpoEs: a.cuerpoEs,
      tituloEn: a.tituloEn,
      cuerpoEn: a.cuerpoEn,
      imagen: a.imagen,
      boton: a.boton,
      urgente: a.urgente,
      pais: a.pais,
      zonaId: a.zonaId,
      versionOp: a.versionOp,
      version: a.version,
    });
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  }

  async function accion(a: Aviso, sufijo: string, gerente: string, mensaje = '') {
    setError('');
    setOk('');
    try {
      await pedir('POST', `${raiz}/${a.id}${modo === 'gerente' ? gerente : sufijo}`, {});
      if (mensaje) setOk(mensaje);
      cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  async function recibir(archivo: File) {
    setError('');
    setSubiendo(true);
    try {
      const reducida = await reducirFoto(archivo);
      const destino = ruta('/imagen', '/image');
      const { url } =
        modo === 'gerente'
          ? await subirFotoAgente<{ url: string }>(reducida, destino)
          : await api.subirFoto(reducida, destino);
      cambiar('imagen', url);
    } catch (x) {
      setError(mensajeDeFoto(x, idioma));
    } finally {
      setSubiendo(false);
    }
  }

  const avisos = datos?.avisos ?? [];
  const borradores = avisos.filter((a) => a.estado === 'borrador');
  const programados = avisos.filter((a) => a.estado === 'programado');
  const salidos = avisos.filter((a) => a.estado === 'enviando' || a.estado === 'enviado');
  const aQuien = (a: Pick<Aviso, 'pais' | 'zonaId' | 'versionOp' | 'version'>) =>
    [
      // eslint-disable-next-line security/detect-object-injection -- llave de una lista cerrada de este archivo
      a.zonaId ? nombreZona(a.zonaId) : a.pais ? (PAISES[a.pais]?.[idioma] ?? a.pais) : t.aTodos,
      a.versionOp && a.version ? t.deVersion(a.versionOp, a.version) : '',
    ]
      .filter(Boolean)
      .join(' · ');

  const texto =
    vistaIdioma === 'en'
      ? { titulo: v.tituloEn, cuerpo: v.cuerpoEn }
      : { titulo: v.tituloEs, cuerpo: v.cuerpoEs };
  // eslint-disable-next-line security/detect-object-injection -- llave de una lista cerrada de este archivo
  const boton = v.boton ? BOTONES_AVISO_GENERAL[v.boton as BotonAvisoGeneral]?.[vistaIdioma] : '';

  return (
    <section className="super avisos-conductores" data-testid="avisos-conductores">
      <div className="avc-cabecera">
        <h1>{t.titulo}</h1>
        {modo === 'super' ? <AyudaAqui guia="driver-notices" idioma={idioma} /> : null}
      </div>
      <p className="pista">{modo === 'gerente' ? t.ayudaGerente : t.ayuda}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}

      <div className="avc-rejilla">
        <form
          className="formulario tarjeta-form avc-formulario"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar(false);
          }}
          noValidate
        >
          <h2>{v.editando ? t.editando : t.escribir}</h2>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <Campo
            etiqueta={t.tituloEs}
            valor={v.tituloEs}
            max={LARGO_AVISO_GENERAL.titulo}
            t={t}
            alCambiar={(x) => cambiar('tituloEs', x)}
          />
          <Campo
            etiqueta={t.cuerpoEs}
            valor={v.cuerpoEs}
            max={LARGO_AVISO_GENERAL.cuerpo}
            t={t}
            largo
            alCambiar={(x) => cambiar('cuerpoEs', x)}
          />
          <Campo
            etiqueta={t.tituloEn}
            valor={v.tituloEn}
            max={LARGO_AVISO_GENERAL.titulo}
            t={t}
            alCambiar={(x) => cambiar('tituloEn', x)}
          />
          <Campo
            etiqueta={t.cuerpoEn}
            valor={v.cuerpoEn}
            max={LARGO_AVISO_GENERAL.cuerpo}
            t={t}
            largo
            alCambiar={(x) => cambiar('cuerpoEn', x)}
          />

          <h3>{t.aQuien}</h3>
          {modo === 'gerente' ? (
            <p className="pista">{t.soloTuCiudad(suCiudad)}</p>
          ) : (
            <div className="fila-campos">
              <label className="campo">
                <span>{t.pais}</span>
                <select
                  value={v.pais}
                  onChange={(e) => {
                    cambiar('pais', e.target.value);
                    cambiar('zonaId', '');
                  }}
                >
                  <option value="">{t.todosPaises}</option>
                  {(datos?.paises ?? []).map((p) => (
                    <option key={p} value={p}>
                      {/* eslint-disable-next-line security/detect-object-injection -- llave de una lista cerrada */}
                      {PAISES[p]?.[idioma] ?? p}
                    </option>
                  ))}
                </select>
              </label>
              <label className="campo">
                <span>{t.ciudad}</span>
                <select value={v.zonaId} onChange={(e) => cambiar('zonaId', e.target.value)}>
                  <option value="">{t.todasCiudades}</option>
                  {zonasDelPais.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.nombre}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div className="fila-campos">
            <label className="campo">
              <span>{t.version}</span>
              <select
                value={v.versionOp}
                onChange={(e) => cambiar('versionOp', e.target.value as Formulario['versionOp'])}
              >
                <option value="">{t.cualquiera}</option>
                <option value="menor">{t.menor}</option>
                <option value="desde">{t.desde}</option>
              </select>
            </label>
            {v.versionOp ? (
              <label className="campo">
                <span>{t.numeroVersion}</span>
                <input
                  value={v.version}
                  inputMode="decimal"
                  placeholder="0.1.100"
                  maxLength={14}
                  onChange={(e) => cambiar('version', e.target.value)}
                />
              </label>
            ) : null}
          </div>
          <p className="avc-alcance" aria-live="polite" data-testid="avc-alcance">
            {alcance ? t.alcance(alcance) : t.contando}
          </p>

          <div className="fila-campos">
            <div className="campo">
              <span>{t.imagen}</span>
              {v.imagen ? (
                <div className="avc-imagen">
                  <img loading="lazy" decoding="async" src={v.imagen} alt="" />
                  <button
                    type="button"
                    className="boton secundario"
                    onClick={() => cambiar('imagen', '')}
                  >
                    {t.quitarImagen}
                  </button>
                </div>
              ) : (
                <div className="avc-subir-botones">
                  <label className="boton secundario avc-subir">
                    {subiendo ? t.subiendo : t.agregarImagen}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      disabled={subiendo}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) void recibir(f);
                      }}
                    />
                  </label>
                  <BotonCamara
                    idioma={idioma}
                    deshabilitado={subiendo}
                    alTomar={(f) => void recibir(f)}
                    alFallar={setError}
                  />
                </div>
              )}
            </div>
            <label className="campo">
              <span>{t.boton}</span>
              <select value={v.boton} onChange={(e) => cambiar('boton', e.target.value)}>
                <option value="">{t.sinBoton}</option>
                {(Object.keys(BOTONES_AVISO_GENERAL) as BotonAvisoGeneral[]).map((k) => (
                  <option key={k} value={k}>
                    {/* eslint-disable-next-line security/detect-object-injection -- llave de una lista cerrada */}
                    {BOTONES_AVISO_GENERAL[k][idioma]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {modo === 'super' ? (
            <label className="avc-casilla">
              <input
                type="checkbox"
                checked={v.urgente}
                onChange={(e) => cambiar('urgente', e.target.checked)}
              />
              <span>
                <strong>{t.urgente}</strong>
                <small>{t.urgenteAyuda}</small>
              </span>
            </label>
          ) : null}
          <div className="fila-botones">
            {v.editando ? (
              <button
                type="button"
                className="boton secundario"
                onClick={() => {
                  void b.limpiar();
                  b.setValores(VACIO);
                }}
              >
                {t.nuevo}
              </button>
            ) : null}
            <button type="submit" className="boton secundario" disabled={guardando}>
              {t.guardar}
            </button>
            <button
              type="button"
              className="boton"
              disabled={guardando}
              onClick={() => void guardar(true)}
            >
              {t.guardarYEnviar}
            </button>
          </div>
        </form>

        <aside className="avc-previo" aria-label={t.previo}>
          <div className="avc-previo-cabecera">
            <h2>{t.previo}</h2>
            <div className="fila-botones" role="group" aria-label={t.previo}>
              {(['es', 'en'] as const).map((i) => (
                <button
                  key={i}
                  type="button"
                  className={vistaIdioma === i ? 'boton' : 'boton secundario'}
                  aria-pressed={vistaIdioma === i}
                  onClick={() => setVistaIdioma(i)}
                >
                  {i === 'es' ? 'Español' : 'English'}
                </button>
              ))}
            </div>
          </div>
          <h3>{t.enCelular}</h3>
          <div className="previo-aviso" data-testid="avc-previo-celular">
            <div className="previo-aviso-cabecera">
              <span>Divoox Driver</span>
              <span>{t.ahora}</span>
            </div>
            <strong>{texto.titulo || '—'}</strong>
            <p>{texto.cuerpo ? resumenParaCelular(texto.cuerpo) : '—'}</p>
          </div>
          <h3>{t.enAvisos}</h3>
          <div className="avc-tarjeta-app" data-testid="avc-previo-app">
            {v.imagen ? <img loading="lazy" decoding="async" src={v.imagen} alt="" /> : null}
            <strong>{texto.titulo || '—'}</strong>
            <p>{texto.cuerpo || '—'}</p>
            {boton ? <span className="avc-boton-app">{boton}</span> : null}
          </div>
        </aside>
      </div>

      <h2>{t.borradores}</h2>
      {borradores.length === 0 ? <p className="pista">{t.sinBorradores}</p> : null}
      <ul className="lista avc-lista">
        {borradores.map((a) => (
          <li key={a.id} data-testid="avc-borrador">
            <div className="lista-texto">
              {a.origen === 'tren' && a.desde ? (
                <em className="avc-marca">{t.delTren(a.desde)}</em>
              ) : null}
              <strong>{idioma === 'en' ? a.tituloEn : a.tituloEs}</strong>
              <span>{aQuien(a)}</span>
            </div>
            <div className="fila-botones">
              <button type="button" className="boton" onClick={() => setPorEnviar(a)}>
                {t.enviar}
              </button>
              <MenuTresPuntos
                etiqueta={t.opciones}
                opciones={[
                  { texto: t.editar, alTocar: () => editar(a) },
                  {
                    texto: t.descartar,
                    peligro: true,
                    alTocar: () => void accion(a, '/descartar', '/discard'),
                  },
                ]}
              />
            </div>
          </li>
        ))}
      </ul>

      {programados.length ? (
        <>
          <h2>{t.programados}</h2>
          <ul className="lista avc-lista">
            {programados.map((a) => (
              <li key={a.id}>
                <div className="lista-texto">
                  <strong>{idioma === 'en' ? a.tituloEn : a.tituloEs}</strong>
                  <span>{aQuien(a)}</span>
                  <span>{t.programadoPara((a.programadoLocal ?? '').replace('T', ' '))}</span>
                </div>
                <button
                  type="button"
                  className="boton secundario"
                  onClick={() => void accion(a, '/cancelar', '/cancel', t.cancelado)}
                >
                  {t.cancelar}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h2>{t.historial}</h2>
      {salidos.length === 0 ? <p className="pista">{t.sinHistorial}</p> : null}
      <ul className="lista avc-lista avc-historial">
        {salidos.map((a) => (
          <li key={a.id} data-testid="avc-enviado">
            <div className="lista-texto">
              <strong>
                {idioma === 'en' ? a.tituloEn : a.tituloEs}
                {a.urgente ? <em className="avc-marca urgente">{t.urgenteMarca}</em> : null}
              </strong>
              <span>
                {a.enviadoEn ? fechaHoraLocal(a.enviadoEn, idioma) : ''} · {aQuien(a)}
                {a.estado === 'enviando' ? ` · ${t.saliendo}` : ''}
              </span>
              {a.cifras ? <CifrasAviso c={a.cifras} t={t} idioma={idioma} /> : null}
            </div>
          </li>
        ))}
      </ul>

      {porEnviar ? (
        <DialogoEnviar
          aviso={porEnviar}
          t={t}
          idioma={idioma}
          modo={modo}
          zonas={datos?.zonas ?? []}
          ruta={`${raiz}/${porEnviar.id}${modo === 'gerente' ? '/send' : '/enviar'}`}
          rutaAlcance={ruta('/alcance', '/reach')}
          pedir={pedir}
          alCerrar={() => setPorEnviar(null)}
          alListo={(mensaje) => {
            setPorEnviar(null);
            setOk(mensaje);
            cargar();
          }}
        />
      ) : null}
    </section>
  );
}

function Campo({
  etiqueta,
  valor,
  max,
  largo,
  t,
  alCambiar,
}: {
  etiqueta: string;
  valor: string;
  max: number;
  largo?: boolean;
  t: Textos;
  alCambiar: (v: string) => void;
}) {
  return (
    <label className="campo">
      <span>{etiqueta}</span>
      {largo ? (
        <textarea
          value={valor}
          rows={4}
          maxLength={max}
          onChange={(e) => alCambiar(e.target.value)}
        />
      ) : (
        <input value={valor} maxLength={max} onChange={(e) => alCambiar(e.target.value)} />
      )}
      <small>{t.limite(valor.length, max)}</small>
    </label>
  );
}

function CifrasAviso({ c, t, idioma }: { c: Cifras; t: Textos; idioma: Idioma }) {
  const filas: [keyof Cifras, number][] = [
    ['destinatarios', c.destinatarios],
    ['enviados', c.enviados],
    ['llegaron', c.llegaron],
    ['abrieron', c.abrieron],
    ['fallidos', c.fallidos],
    ['soloBandeja', c.soloBandeja],
    ...(c.pendientes ? ([['pendientes', c.pendientes]] as [keyof Cifras, number][]) : []),
  ];
  return (
    <dl className="avc-cifras" title={t.llegaronAyuda}>
      {filas.map(([k, n]) => (
        <div key={k} className={k === 'fallidos' && n > 0 ? 'mal' : undefined}>
          {/* eslint-disable-next-line security/detect-object-injection -- llave de una lista cerrada */}
          <dt>{t.cifra[k]}</dt>
          <dd>{n.toLocaleString(idioma === 'en' ? 'en-US' : 'es-US')}</dd>
        </div>
      ))}
    </dl>
  );
}

function DialogoEnviar({
  aviso,
  t,
  idioma,
  modo,
  zonas,
  ruta,
  rutaAlcance,
  pedir,
  alCerrar,
  alListo,
}: {
  aviso: Aviso;
  t: Textos;
  idioma: Idioma;
  modo: ModoAvisos;
  zonas: Zona[];
  ruta: string;
  rutaAlcance: string;
  pedir: typeof pedirSuper;
  alCerrar: () => void;
  alListo: (mensaje: string) => void;
}) {
  const [cuantos, setCuantos] = useState<number | null>(null);
  const [cuando, setCuando] = useState<'ya' | 'programar'>('ya');
  const [fecha, setFecha] = useState('');
  const zonaFija = modo === 'gerente' ? zonas[0] : zonas.find((z) => z.id === aviso.zonaId);
  const horarios = useMemo(
    () => [...new Map(zonas.map((z) => [z.zonaHoraria, z])).values()],
    [zonas],
  );
  const [zonaHoraria, setZonaHoraria] = useState(
    zonaFija?.zonaHoraria ?? horarios[0]?.zonaHoraria ?? '',
  );
  const [escrito, setEscrito] = useState('');
  const [error, setError] = useState('');
  const [mandando, setMandando] = useState(false);
  const cerrar = useCallback(() => alCerrar(), [alCerrar]);

  const contar = useCallback(() => {
    const q = new URLSearchParams({
      pais: aviso.pais,
      zona: aviso.zonaId,
      versionOp: aviso.versionOp,
      version: aviso.version,
    });
    pedir<Alcance>('GET', `${rutaAlcance}?${q}`)
      .then((a) => setCuantos(a.conductores))
      .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)));
  }, [aviso, pedir, rutaAlcance]);
  useEffect(contar, [contar]);

  const muchos = (cuantos ?? 0) >= UMBRAL_CONFIRMAR_AVISO;
  const listo =
    cuantos !== null &&
    cuantos > 0 &&
    (!muchos || escrito.replace(/[^\d]/g, '') === String(cuantos)) &&
    (cuando === 'ya' || Boolean(fecha));

  async function mandar() {
    if (!listo || cuantos === null) return;
    setError('');
    setMandando(true);
    try {
      const r = await pedir<{ estado: string; conductores: number }>('POST', ruta, {
        confirmados: cuantos,
        ...(cuando === 'programar' ? { cuando: fecha, zonaHoraria } : {}),
      });
      alListo(r.estado === 'programado' ? t.programado : t.enviado(r.conductores));
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
      contar();
    } finally {
      setMandando(false);
    }
  }

  return (
    <Dialogo titulo={t.dialogoTitulo} alCerrar={cerrar} testId="avc-dialogo">
      <p>
        <strong>{idioma === 'en' ? aviso.tituloEn : aviso.tituloEs}</strong>
      </p>
      <fieldset className="avc-cuando">
        <legend>{t.cuando}</legend>
        <label>
          <input type="radio" checked={cuando === 'ya'} onChange={() => setCuando('ya')} />
          {t.ya}
        </label>
        <label>
          <input
            type="radio"
            checked={cuando === 'programar'}
            onChange={() => setCuando('programar')}
          />
          {t.programar}
        </label>
      </fieldset>
      {cuando === 'programar' ? (
        <div className="fila-campos">
          <label className="campo">
            <span>{t.fechaHora}</span>
            <input type="datetime-local" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </label>
          {zonaFija ? (
            <p className="pista">{t.horaCiudad(zonaFija.nombre)}</p>
          ) : (
            <label className="campo">
              <span>{t.horaDe}</span>
              <select value={zonaHoraria} onChange={(e) => setZonaHoraria(e.target.value)}>
                {horarios.map((z) => (
                  <option key={z.zonaHoraria} value={z.zonaHoraria}>
                    {z.nombre}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      ) : null}
      {cuantos === null ? (
        <p className="pista">{t.contando}</p>
      ) : muchos ? (
        <label className="campo">
          <span>{t.confirmarMuchos(cuantos)}</span>
          <input
            value={escrito}
            inputMode="numeric"
            aria-label={t.numero}
            onChange={(e) => setEscrito(e.target.value)}
          />
        </label>
      ) : (
        <p>{t.confirmarPocos(cuantos)}</p>
      )}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <div className="fila-botones">
        <button type="button" className="boton secundario" onClick={cerrar}>
          {t.volver}
        </button>
        <button
          type="button"
          className="boton"
          disabled={!listo || mandando}
          onClick={() => void mandar()}
        >
          {cuando === 'programar' ? t.siProgramar : t.siEnviar}
        </button>
      </div>
    </Dialogo>
  );
}

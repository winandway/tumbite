import { useContext, useEffect, useId, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { AvisoBorrador } from './AvisoBorrador';
import { SesionArmazon } from './armazon/Armazon';
import {
  AFECTADOS,
  type AfectadoCaso,
  type BorradorCaso,
  type Caso,
  type CasoDeEquipo,
  type EstadoCaso,
  PALABRAS_CASO,
  type PersonaCasos,
  TIPOS,
  type TipoCaso,
  numeroCaso,
} from './casosTipos';
import './casos.css';

/**
 * C-CASOS-SOPORTE: los tres formularios del equipo (abrir, anotar un paso y cerrar). En los tres, lo
 * que sale hacia quien lo pidió va junto y la nota interna va aparte, con otro fondo y su aviso «no se
 * envía» (C-CASOS-SOPORTE-DOS-CAPAS). Lo escrito no se pierde: cada uno guarda su borrador.
 */
const T = {
  es: {
    reemplazar: 'Ya tienes algo escrito en «Anotar un paso». ¿Cambiarlo por la respuesta de la IA?',
    publico: 'Esto sí lo ve quien lo pidió',
    publicoAyuda: 'Sale en su correo y en su panel. Deja vacío lo que no aplique.',
    entendimos: 'Lo que entendimos',
    hicimos: 'Lo que hicimos',
    falta: 'Lo que falta',
    teToca: 'Lo que le toca hacer',
    interna: 'Nota interna',
    internaTitulo: 'Solo para el equipo: no se envía',
    lleva: 'Quién lo lleva',
    loLlevoYo: 'Lo llevo yo',
    guardando: 'Guardando…',
    cancelar: 'Cancelar',
    // Anotar un paso
    paso: 'Anotar un paso',
    estado: 'Estado del caso',
    mismo: (e: string) => `Dejarlo como está (${e})`,
    guardarPaso: (n: string) => `Guardar el paso en el caso de ${n}`,
    // Cerrar
    cerrar: (n: string) => `Cerrar el caso de ${n}`,
    cerrarBoton: (n: string) => `Cerrar el caso y avisarle a ${n}`,
    aprendido: 'Lo aprendido',
    aprendidoAyuda:
      'Sirve para el próximo caso igual. Escríbelo sin nombres, celulares ni cédulas.',
    problema: 'Cuál era el problema',
    causa: 'Cuál fue la causa',
    solucion: 'Cómo se resolvió',
    tema: 'Tema, en pocas palabras',
    temaEj: 'Por ejemplo: recarga con monto distinto',
    frases: 'Cómo lo suelen decir (opcional)',
    aviso: 'Aviso para el afectado (opcional)',
    avisoAyuda: (a: string) =>
      a
        ? `Le llega a ${a} por su app y por su correo confirmado. Vacío: no se le avisa.`
        : 'Este caso no tiene una cuenta enlazada: no se le puede avisar a nadie más.',
    // Abrir
    abrir: 'Abrir un caso',
    persona: 'Quién lo pide',
    elige: 'Elige a la persona',
    cargos: {
      gerente_zona: 'Gerente de Zona',
      gerente_operaciones: 'Gerente de Operaciones',
      fleet_partner: 'Fleet Partner',
    },
    sinCorreo: (n: string) =>
      `${n} está sin correo para sus casos: verá el caso en su panel, pero no le llegará ningún correo.`,
    correo: 'Correo para sus casos',
    ponerCorreo: (n: string) => `Guardar el correo de ${n}`,
    correoListo: 'Correo guardado.',
    resumen: 'Resumen en una línea',
    tipo: 'Tipo',
    urgencia: 'Urgencia',
    normal: 'Normal',
    alta: 'Alta',
    afectado: 'A quién le pasa',
    ninguno: 'A quien lo pide',
    buscar: 'Nombre, celular o últimos números de la cédula',
    abrirBoton: 'Abrir el caso',
    abrirBotonDe: (n: string) => `Abrir el caso de ${n}`,
    faltaPersona: 'Elige quién lo pide.',
    faltaResumen: 'Escribe el resumen en una línea de al menos ocho letras.',
    faltaCierre:
      'Para cerrar hacen falta: lo que hicimos, el problema, la causa, cómo se resolvió y el tema.',
    faltaAfectado: 'Escribe el nombre, el celular o los últimos números de la cédula.',
  },
  en: {
    reemplazar: 'You already wrote something in “Add an update.” Replace it with the AI reply?',
    publico: 'The person who asked sees this',
    publicoAyuda: 'It goes to their email and their panel. Leave blank what doesn’t apply.',
    entendimos: 'What we understood',
    hicimos: 'What we did',
    falta: 'What’s left',
    teToca: 'What they need to do',
    interna: 'Internal note',
    internaTitulo: 'Team only: it’s never sent',
    lleva: 'Who’s handling it',
    loLlevoYo: 'I’m handling it',
    guardando: 'Saving…',
    cancelar: 'Cancel',
    paso: 'Add an update',
    estado: 'Case status',
    mismo: (e: string) => `Leave it as is (${e})`,
    guardarPaso: (n: string) => `Save the update to ${n}’s case`,
    cerrar: (n: string) => `Close ${n}’s case`,
    cerrarBoton: (n: string) => `Close the case and let ${n} know`,
    aprendido: 'What we learned',
    aprendidoAyuda: 'It helps with the next similar case. Leave out names, phone and ID numbers.',
    problema: 'What the problem was',
    causa: 'What caused it',
    solucion: 'How it was solved',
    tema: 'Topic, in a few words',
    temaEj: 'For example: top-up with a different amount',
    frases: 'How people usually say it (optional)',
    aviso: 'Message to the affected person (optional)',
    avisoAyuda: (a: string) =>
      a
        ? `${a} gets it in their app and at their confirmed email. Blank: they aren’t notified.`
        : 'This case has no linked account, so no one else can be notified.',
    abrir: 'Open a case',
    persona: 'Who’s asking',
    elige: 'Choose the person',
    cargos: {
      gerente_zona: 'Zone Manager',
      gerente_operaciones: 'Operations Manager',
      fleet_partner: 'Fleet Partner',
    },
    sinCorreo: (n: string) =>
      `${n} has no email for cases: they’ll see the case in their panel, but won’t get any email.`,
    correo: 'Email for their cases',
    ponerCorreo: (n: string) => `Save ${n}’s email`,
    correoListo: 'Email saved.',
    resumen: 'One-line summary',
    tipo: 'Type',
    urgencia: 'Urgency',
    normal: 'Normal',
    alta: 'High',
    afectado: 'Who it’s about',
    ninguno: 'The person asking',
    buscar: 'Name, cell phone or last digits of the ID',
    abrirBoton: 'Open the case',
    abrirBotonDe: (n: string) => `Open ${n}’s case`,
    faltaPersona: 'Choose who’s asking.',
    faltaResumen: 'Write a one-line summary of at least eight letters.',
    faltaCierre:
      'To close it we need: what we did, the problem, the cause, how it was solved and the topic.',
    faltaAfectado: 'Enter the name, cell phone or last digits of the ID.',
  },
};

export const errorEnPalabras = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

/** Una casilla de varias líneas con su etiqueta. */
export function Area({
  etiqueta,
  valor,
  alCambiar,
  max,
  filas = 3,
  ayuda,
}: {
  etiqueta: string;
  valor: string;
  alCambiar: (v: string) => void;
  max: number;
  filas?: number;
  ayuda?: string;
}) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <textarea
        id={id}
        rows={filas}
        maxLength={max}
        value={valor}
        aria-describedby={ayuda ? `${id}-ayuda` : undefined}
        onChange={(e) => alCambiar(e.target.value)}
      />
      {ayuda ? <small id={`${id}-ayuda`}>{ayuda}</small> : null}
    </div>
  );
}

function Linea({
  etiqueta,
  valor,
  alCambiar,
  max,
  tipo = 'text',
  ejemplo,
}: {
  etiqueta: string;
  valor: string;
  alCambiar: (v: string) => void;
  max: number;
  tipo?: 'text' | 'email';
  ejemplo?: string;
}) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <input
        id={id}
        type={tipo}
        maxLength={max}
        value={valor}
        placeholder={ejemplo}
        onChange={(e) => alCambiar(e.target.value)}
      />
    </div>
  );
}

function Eleccion({
  etiqueta,
  valor,
  alCambiar,
  opciones,
}: {
  etiqueta: string;
  valor: string;
  alCambiar: (v: string) => void;
  opciones: [string, string][];
}) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <select id={id} value={valor} onChange={(e) => alCambiar(e.target.value)}>
        {opciones.map(([v, texto]) => (
          <option key={v} value={v}>
            {texto}
          </option>
        ))}
      </select>
    </div>
  );
}

type Publico = 'entendimos' | 'hicimos' | 'falta' | 'teToca';
/** Los campos que SÍ salen hacia quien lo pidió, siempre juntos y con su rótulo. */
function CamposPublicos<K extends Publico>({
  idioma,
  claves,
  valores,
  cambiar,
}: {
  idioma: Idioma;
  claves: readonly K[];
  valores: Record<K, string>;
  cambiar: (campo: K, valor: string) => void;
}) {
  const t = enIdioma(T, idioma);
  return (
    <>
      <p>
        <strong>{t.publico}.</strong> <span className="casos-suave">{t.publicoAyuda}</span>
      </p>
      {claves.map((k) => {
        // eslint-disable-next-line security/detect-object-injection -- k sale de una lista cerrada
        const [etiqueta, valor] = [t[k], valores[k]];
        return (
          <Area
            key={k}
            etiqueta={etiqueta}
            valor={valor}
            alCambiar={(x) => cambiar(k, x)}
            max={1500}
            filas={2}
          />
        );
      })}
    </>
  );
}

function BloqueInterno({
  idioma,
  valor,
  alCambiar,
}: {
  idioma: Idioma;
  valor: string;
  alCambiar: (v: string) => void;
}) {
  const t = enIdioma(T, idioma);
  return (
    <div className="casos-bloque-interno" data-testid="caso-bloque-interno">
      <p className="casos-rotulo">
        <Lock size={16} aria-hidden="true" />
        <strong>{t.internaTitulo}</strong>
      </p>
      <Area etiqueta={t.interna} valor={valor} alCambiar={alCambiar} max={4000} />
    </div>
  );
}

function QuienLleva({
  idioma,
  valor,
  alCambiar,
}: {
  idioma: Idioma;
  valor: string;
  alCambiar: (v: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const yo = useContext(SesionArmazon).usuario?.nombre;
  return (
    <>
      <Linea etiqueta={t.lleva} valor={valor} alCambiar={alCambiar} max={60} />
      {yo ? (
        <p>
          <button type="button" className="enlace" onClick={() => alCambiar(yo.slice(0, 60))}>
            {t.loLlevoYo}
          </button>
        </p>
      ) : null}
    </>
  );
}

/** Solo lo que tiene algo escrito: el servidor recibe los campos con contenido. */
const conTexto = (campos: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(campos)
      .map(([k, v]) => [k, v.trim()] as const)
      .filter(([, v]) => v),
  );

const PASO_VACIO = {
  estado: '',
  entendimos: '',
  hicimos: '',
  falta: '',
  teToca: '',
  interna: '',
  lleva: '',
};
export type RespuestaPaso = { caso: Caso; correo: string };

export function AnotarPaso({
  caso,
  propuesta,
  corrige = false,
  alTomar,
  nombre,
  idioma,
  alGuardar,
}: {
  caso: CasoDeEquipo;
  /** La respuesta que preparó la IA, para corregirla aquí antes de enviarla. */
  propuesta?: BorradorCaso | null;
  /** Lo que se guarde corrige la última respuesta, que salió sola. */
  corrige?: boolean;
  /** Se usa una sola vez: `false` si la persona prefirió quedarse con lo que ya tenía escrito. */
  alTomar?: (tomada: boolean) => void;
  nombre: string;
  idioma: Idioma;
  alGuardar: (r: RespuestaPaso) => void;
}) {
  const t = enIdioma(T, idioma);
  const p = enIdioma(PALABRAS_CASO, idioma);
  const cuenta = useContext(SesionArmazon).usuario?.id;
  const b = useBorrador({
    formulario: `caso-paso-${caso.numero}`,
    cuenta,
    inicial: PASO_VACIO,
    almacen: almacenNavegador,
    noBastan: ['estado'],
  });
  const v = b.valores;
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError('');
    try {
      const r = await pedir<RespuestaPaso>(
        'POST',
        `/datos/admin/casos-soporte/${numeroCaso(caso.numero)}/paso`,
        { ...conTexto(v), ...(corrige ? { corrige: true } : {}) },
      );
      await b.limpiar();
      alGuardar(r);
    } catch (x) {
      setError(errorEnPalabras(x));
    } finally {
      setEnviando(false);
    }
  }
  const formulario = useRef<HTMLFormElement>(null);
  // Una propuesta se pasa al formulario UNA vez, al tocar «Corregirla»: si quedara puesta, volver a este
  // formulario borraría lo ya corregido. Y nunca pisa lo escrito sin preguntar.
  useEffect(() => {
    if (!propuesta) return;
    const escrito = [v.entendimos, v.hicimos, v.falta, v.teToca].some((x) => x.trim());
    const tomada = !escrito || window.confirm(t.reemplazar);
    if (tomada) {
      b.cambiar('entendimos', propuesta.entendimos);
      b.cambiar('hicimos', propuesta.hicimos);
      b.cambiar('falta', propuesta.falta);
      b.cambiar('teToca', propuesta.te_toca);
      b.cambiar('estado', propuesta.te_toca ? 'esperando_gerente' : 'en_proceso');
    }
    formulario.current?.scrollIntoView?.({ block: 'start' });
    alTomar?.(tomada);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando llega una propuesta nueva
  }, [propuesta]);
  const estados: EstadoCaso[] = ['recibido', 'en_proceso', 'esperando_gerente'];
  return (
    <form
      ref={formulario}
      className="casos-panel"
      onSubmit={(e) => void guardar(e)}
      data-testid="caso-anotar"
    >
      <h3>{t.paso}</h3>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <Eleccion
        etiqueta={t.estado}
        valor={v.estado}
        alCambiar={(x) => b.cambiar('estado', x)}
        opciones={[
          ['', t.mismo(p.estados[caso.estado])],
          ...estados
            .filter((e) => e !== caso.estado)
            // eslint-disable-next-line security/detect-object-injection -- lista cerrada
            .map((e): [string, string] => [e, p.estados[e]]),
        ]}
      />
      <CamposPublicos
        idioma={idioma}
        claves={['entendimos', 'hicimos', 'falta', 'teToca']}
        valores={v}
        cambiar={b.cambiar}
      />
      <BloqueInterno idioma={idioma} valor={v.interna} alCambiar={(x) => b.cambiar('interna', x)} />
      <QuienLleva idioma={idioma} valor={v.lleva} alCambiar={(x) => b.cambiar('lleva', x)} />
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="boton" disabled={enviando}>
        {enviando ? t.guardando : t.guardarPaso(nombre)}
      </button>
    </form>
  );
}

const CIERRE_VACIO = {
  hicimos: '',
  falta: '',
  teToca: '',
  problema: '',
  causa: '',
  solucion: '',
  tema: '',
  frases: '',
  avisoAlAfectado: '',
  interna: '',
};
export type RespuestaCierre = RespuestaPaso & {
  afectado: 'avisado' | 'sin_aviso';
  veces: number;
  subioALaFila: boolean;
};

export function CerrarCaso({
  caso,
  nombre,
  idioma,
  alCerrar,
  alCancelar,
}: {
  caso: CasoDeEquipo;
  nombre: string;
  idioma: Idioma;
  alCerrar: (r: RespuestaCierre) => void;
  alCancelar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const cuenta = useContext(SesionArmazon).usuario?.id;
  const b = useBorrador({
    formulario: `caso-cerrar-${caso.numero}`,
    cuenta,
    inicial: CIERRE_VACIO,
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  async function cerrar(e: React.FormEvent) {
    e.preventDefault();
    if ([v.hicimos, v.problema, v.causa, v.solucion, v.tema].some((x) => !x.trim()))
      return setError(t.faltaCierre);
    setEnviando(true);
    setError('');
    try {
      const r = await pedir<RespuestaCierre>(
        'POST',
        `/datos/admin/casos-soporte/${numeroCaso(caso.numero)}/cerrar`,
        conTexto(v),
      );
      await b.limpiar();
      alCerrar(r);
    } catch (x) {
      setError(errorEnPalabras(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <form className="casos-panel" onSubmit={(e) => void cerrar(e)} data-testid="caso-cerrar">
      <h3>{t.cerrar(nombre)}</h3>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <CamposPublicos
        idioma={idioma}
        claves={['hicimos', 'falta', 'teToca']}
        valores={v}
        cambiar={b.cambiar}
      />
      {caso.afectado_tipo ? (
        caso.afectado_id ? (
          <Area
            etiqueta={t.aviso}
            valor={v.avisoAlAfectado}
            alCambiar={(x) => b.cambiar('avisoAlAfectado', x)}
            max={300}
            filas={2}
            ayuda={t.avisoAyuda(caso.afectado_nombre || caso.afectado_tipo)}
          />
        ) : (
          <p className="casos-suave">{t.avisoAyuda('')}</p>
        )
      ) : null}
      <h3>{t.aprendido}</h3>
      <p className="casos-suave">{t.aprendidoAyuda}</p>
      <Linea
        etiqueta={t.tema}
        valor={v.tema}
        alCambiar={(x) => b.cambiar('tema', x)}
        max={60}
        ejemplo={t.temaEj}
      />
      <Area
        etiqueta={t.problema}
        valor={v.problema}
        alCambiar={(x) => b.cambiar('problema', x)}
        max={400}
        filas={2}
      />
      <Area
        etiqueta={t.causa}
        valor={v.causa}
        alCambiar={(x) => b.cambiar('causa', x)}
        max={600}
        filas={2}
      />
      <Area
        etiqueta={t.solucion}
        valor={v.solucion}
        alCambiar={(x) => b.cambiar('solucion', x)}
        max={900}
      />
      <Area
        etiqueta={t.frases}
        valor={v.frases}
        alCambiar={(x) => b.cambiar('frases', x)}
        max={400}
        filas={2}
      />
      <BloqueInterno idioma={idioma} valor={v.interna} alCambiar={(x) => b.cambiar('interna', x)} />
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <div className="fila-botones">
        <button type="submit" className="boton" disabled={enviando}>
          {enviando ? t.guardando : t.cerrarBoton(nombre)}
        </button>
        <button type="button" className="boton secundario" onClick={alCancelar}>
          {t.cancelar}
        </button>
      </div>
    </form>
  );
}

/** Quien está sin correo para sus casos: se dice y se pone aquí mismo. */
function PonerCorreo({
  persona,
  idioma,
  alPoner,
}: {
  persona: PersonaCasos;
  idioma: Idioma;
  alPoner: () => void;
}) {
  const t = enIdioma(T, idioma);
  const cuenta = useContext(SesionArmazon).usuario?.id;
  const b = useBorrador({
    formulario: `caso-correo-${persona.codigo}`,
    cuenta,
    inicial: { correo: '' },
    almacen: almacenNavegador,
  });
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const nombre = persona.nombre || persona.codigo;
  async function guardar() {
    setEnviando(true);
    setError('');
    try {
      await pedir(
        'PUT',
        `/datos/admin/casos-soporte/personas/${encodeURIComponent(persona.codigo)}/correo`,
        { correo: b.valores.correo.trim() },
      );
      await b.limpiar();
      alPoner();
    } catch (x) {
      setError(errorEnPalabras(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div className="casos-aviso" data-testid="caso-sin-correo">
      <p>{t.sinCorreo(nombre)}</p>
      <Linea
        etiqueta={t.correo}
        valor={b.valores.correo}
        alCambiar={(x) => b.cambiar('correo', x)}
        max={160}
        tipo="email"
      />
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        className="boton secundario chico"
        disabled={enviando || !b.valores.correo.includes('@')}
        onClick={() => void guardar()}
      >
        {enviando ? t.guardando : t.ponerCorreo(nombre)}
      </button>
    </div>
  );
}

const NUEVO = {
  persona: '',
  resumen: '',
  tipo: 'otro',
  urgencia: 'normal',
  afectadoTipo: '',
  buscar: '',
  entendimos: '',
  hicimos: '',
  falta: '',
  teToca: '',
  interna: '',
  lleva: '',
};
export type RespuestaAbrir = RespuestaPaso & { cuentaEncontrada: boolean };

export function AbrirCaso({
  personas,
  idioma,
  alAbrir,
  alCancelar,
  alCambiarPersonas,
}: {
  personas: PersonaCasos[];
  idioma: Idioma;
  alAbrir: (r: RespuestaAbrir) => void;
  alCancelar: () => void;
  alCambiarPersonas: () => void;
}) {
  const t = enIdioma(T, idioma);
  const p = enIdioma(PALABRAS_CASO, idioma);
  const cuenta = useContext(SesionArmazon).usuario?.id;
  const b = useBorrador({
    formulario: 'caso-abrir',
    cuenta,
    inicial: NUEVO,
    almacen: almacenNavegador,
    noBastan: ['persona', 'tipo', 'urgencia', 'afectadoTipo'],
  });
  const v = b.valores;
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [correoListo, setCorreoListo] = useState(false);
  const persona = personas.find((x) => x.codigo === v.persona);
  async function abrir(e: React.FormEvent) {
    e.preventDefault();
    if (!persona) return setError(t.faltaPersona);
    if (v.resumen.trim().length < 8) return setError(t.faltaResumen);
    if (v.afectadoTipo && !v.buscar.trim()) return setError(t.faltaAfectado);
    setEnviando(true);
    setError('');
    try {
      const { entendimos, hicimos, falta, teToca, interna, lleva } = v;
      const r = await pedir<RespuestaAbrir>('POST', '/datos/admin/casos-soporte', {
        persona: persona.codigo,
        resumen: v.resumen.trim(),
        tipo: v.tipo as TipoCaso,
        urgencia: v.urgencia,
        ...(v.afectadoTipo
          ? { afectado: { tipo: v.afectadoTipo as AfectadoCaso, buscar: v.buscar.trim() } }
          : {}),
        ...conTexto({ entendimos, hicimos, falta, teToca, interna, lleva }),
      });
      await b.limpiar();
      alAbrir(r);
    } catch (x) {
      setError(errorEnPalabras(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <form className="casos-panel" onSubmit={(e) => void abrir(e)} data-testid="caso-abrir">
      <h2>{t.abrir}</h2>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <Eleccion
        etiqueta={t.persona}
        valor={persona ? v.persona : ''}
        alCambiar={(x) => {
          setCorreoListo(false);
          b.cambiar('persona', x);
        }}
        opciones={[
          ['', t.elige],
          ...personas.map((x): [string, string] => [
            x.codigo,
            [x.codigo, x.nombre, t.cargos[x.cargo], x.ciudad].filter(Boolean).join(' · '),
          ]),
        ]}
      />
      {persona && !persona.tieneCorreo ? (
        <PonerCorreo
          key={persona.codigo}
          persona={persona}
          idioma={idioma}
          alPoner={() => {
            setCorreoListo(true);
            alCambiarPersonas();
          }}
        />
      ) : correoListo ? (
        <p className="exito-general" role="status">
          {t.correoListo}
        </p>
      ) : null}
      <Linea
        etiqueta={t.resumen}
        valor={v.resumen}
        alCambiar={(x) => b.cambiar('resumen', x)}
        max={140}
      />
      <div className="casos-dos">
        <Eleccion
          etiqueta={t.tipo}
          valor={v.tipo}
          alCambiar={(x) => b.cambiar('tipo', x)}
          // eslint-disable-next-line security/detect-object-injection -- lista cerrada
          opciones={TIPOS.map((x) => [x, p.tipos[x]])}
        />
        <Eleccion
          etiqueta={t.urgencia}
          valor={v.urgencia}
          alCambiar={(x) => b.cambiar('urgencia', x)}
          opciones={[
            ['normal', t.normal],
            ['alta', t.alta],
          ]}
        />
        <Eleccion
          etiqueta={t.afectado}
          valor={v.afectadoTipo}
          alCambiar={(x) => b.cambiar('afectadoTipo', x)}
          opciones={[
            ['', t.ninguno],
            // eslint-disable-next-line security/detect-object-injection -- lista cerrada
            ...AFECTADOS.map((x): [string, string] => [x, p.afectados[x]]),
          ]}
        />
        {v.afectadoTipo ? (
          <Linea
            etiqueta={t.buscar}
            valor={v.buscar}
            alCambiar={(x) => b.cambiar('buscar', x)}
            max={80}
          />
        ) : null}
      </div>
      <CamposPublicos
        idioma={idioma}
        claves={['entendimos', 'hicimos', 'falta', 'teToca']}
        valores={v}
        cambiar={b.cambiar}
      />
      <BloqueInterno idioma={idioma} valor={v.interna} alCambiar={(x) => b.cambiar('interna', x)} />
      <QuienLleva idioma={idioma} valor={v.lleva} alCambiar={(x) => b.cambiar('lleva', x)} />
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <div className="fila-botones">
        <button type="submit" className="boton" disabled={enviando}>
          {enviando
            ? t.guardando
            : persona
              ? t.abrirBotonDe(persona.nombre || persona.codigo)
              : t.abrirBoton}
        </button>
        <button type="button" className="boton secundario" onClick={alCancelar}>
          {t.cancelar}
        </button>
      </div>
    </form>
  );
}
